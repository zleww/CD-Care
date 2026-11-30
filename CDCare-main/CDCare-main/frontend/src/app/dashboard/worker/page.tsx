'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from '@/lib/auth-client';
import { ArrowRight, Bell, ChevronDown, LogOut, X } from 'lucide-react';
import {
  WORKER_PROFILE_SETUP,
  WORKER_UPLOAD_CREDENTIALS,
  HOME,
} from '@/lib/routes';
import {
  BentoGrid,
  BentoTile,
  Button,
  CardHeader,
  DataTable,
  Progress,
  Stat,
  StatusPill,
  type Column,
  type Tone,
} from '@/components/ui';
import { WorkerHeader } from './WorkerHeader';

type RelocationCountry = 'germany' | 'uk' | 'australia' | 'usa' | 'japan' | 'middle_east';

interface DocRequirement {
  id: string;
  name: string;
  code: string;
  description: string;
}

interface DocumentStatusItem extends DocRequirement {
  status: 'Verified' | 'Under Review' | 'Missing' | 'Rejected';
  updatedAt: string;
  opsComment?: string;
}

interface NotificationItem {
  id: string;
  title: string;
  description: string;
  time: string;
  unread: boolean;
  type: 'alert' | 'review' | 'success';
}

// Country Requirements Mapping Matched to Upload Vault Specs
const COUNTRY_REQUIREMENTS: Record<RelocationCountry, DocRequirement[]> = {
  germany: [
    { id: 'passport', name: 'Valid International Passport', code: 'PASSPORT-BIO', description: 'Scan must capture full data page layout clarity.' },
    { id: 'prcLicense', name: 'PRC License / Nursing Board Certificate', code: 'PRC-LICENSE', description: 'Copy must show valid, non-expired registration dates.' },
    { id: 'b2Certificate', name: 'German Language Certificate (B1/B2 Goethe/TELC)', code: 'LANG-GERMAN', description: 'Official language proficiency test result.' },
    { id: 'diploma', name: 'College / University Diploma', code: 'UNI-DIPLOMA', description: 'Official graduation scroll copy scan.' },
    { id: 'tor', name: 'Transcript of Records (TOR)', code: 'TOR-MODULES', description: 'Must contain all university module hour breakdowns.' },
  ],
  uk: [
    { id: 'passport', name: 'Valid International Passport', code: 'PASSPORT-BIO', description: 'Scan must capture full data page layout clarity.' },
    { id: 'nmcDecision', name: 'NMC Decision Letter / Registration', code: 'UK-NMC-LETTER', description: 'Copy of official UK NMC eligibility document.' },
    { id: 'ieltsOet', name: 'IELTS Academic (7.0) or OET (Grade B)', code: 'LANG-ENG-UK', description: 'English proficiency test result.' },
    { id: 'prcLicense', name: 'Professional Practice License (PRC)', code: 'PRC-LICENSE', description: 'Active professional board license.' },
    { id: 'employmentCertificates', name: 'Certificates of Employment (COE Stack)', code: 'COE-STACK', description: 'Minimum 1 year clinical practice evidence.' },
  ],
  australia: [
    { id: 'passport', name: 'Valid International Passport', code: 'PASSPORT-BIO', description: 'Scan must capture full data page layout clarity.' },
    { id: 'ahpraOutcome', name: 'AHPRA Outcome Letter', code: 'AUS-AHPRA', description: 'Self-check or assessment outcome confirmation.' },
    { id: 'pteIelts', name: 'PTE Academic or IELTS Results', code: 'LANG-ENG-AUS', description: 'English language test certification.' },
    { id: 'diploma', name: 'University Diploma & TOR', code: 'UNI-DEGREE-TOR', description: 'Degree scroll and course syllabus breakdown.' },
  ],
  usa: [
    { id: 'passport', name: 'Valid International Passport', code: 'PASSPORT-BIO', description: 'Scan must capture full data page layout clarity.' },
    { id: 'nclexPass', name: 'NCLEX-RN Official Passing Result', code: 'USA-NCLEX-PASS', description: 'State board licensure result letter.' },
    { id: 'cgfnsCert', name: 'CGFNS VisaScreen Certificate', code: 'CGFNS-VISASCREEN', description: 'Credential evaluation report.' },
    { id: 'ieltsOet', name: 'IELTS / OET Scoresheet', code: 'LANG-ENG-USA', description: 'Language verification for visa clearance.' },
  ],
  japan: [
    { id: 'passport', name: 'Valid International Passport', code: 'PASSPORT-BIO', description: 'Scan must capture full data page layout clarity.' },
    { id: 'jlptCert', name: 'JLPT N4/N3 Certificate', code: 'LANG-JLPT', description: 'Japanese Language Proficiency Test certification.' },
    { id: 'caregiverCert', name: 'Caregiver / NCII Certificate', code: 'TESDA-CAREGIVER', description: 'TESDA or accredited caregiving certification.' },
    { id: 'diploma', name: 'College Diploma / High School Certificate', code: 'EDUC-SCROLL', description: 'Verified education scroll.' },
  ],
  middle_east: [
    { id: 'passport', name: 'Valid International Passport', code: 'PASSPORT-BIO', description: 'Scan must capture full data page layout clarity.' },
    { id: 'prometricPass', name: 'Prometric Exam Result (DHA / MOH / HAAD)', code: 'PROMETRIC-PASS', description: 'Official exam result confirmation.' },
    { id: 'dataflowReport', name: 'DataFlow Primary Source Verification Report', code: 'DATAFLOW-PSV', description: 'Background verification document.' },
    { id: 'prcLicense', name: 'PRC License & Good Standing', code: 'PRC-GOOD-STANDING', description: 'Board license and Certificate of Good Standing.' },
  ],
};

const STATUS: Record<
  DocumentStatusItem['status'],
  { tone: Tone; label: string }
> = {
  Verified: { tone: 'ok', label: 'Verified' },
  'Under Review': { tone: 'info', label: 'Under review' },
  Rejected: { tone: 'bad', label: 'Needs a new file' },
  Missing: { tone: 'neutral', label: 'Missing' },
};

const COUNTRY_LABELS: Record<RelocationCountry, string> = {
  germany: 'Germany',
  uk: 'United Kingdom',
  australia: 'Australia',
  usa: 'United States',
  japan: 'Japan',
  middle_east: 'Middle East',
};

// "2026-06-28" -> "28 Jun 2026"; anything else is shown as is.
function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const DOC_COLUMNS: Column<DocumentStatusItem>[] = [
  {
    key: 'name',
    header: 'Document',
    primary: true,
    cell: (d) => (
      <span className="flex flex-col gap-0.5">
        <span className="font-medium text-ink">{d.name}</span>
        <span className="text-sm font-normal text-ink-muted">
          {d.description}
        </span>
      </span>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    cell: (d) => (
      <StatusPill tone={STATUS[d.status].tone} label={STATUS[d.status].label} />
    ),
  },
  {
    key: 'updated',
    header: 'Updated',
    numeric: true,
    cell: (d) => formatDate(d.updatedAt),
  },
];

export default function WorkerDashboardPage() {
  const router = useRouter();

  // Layout Dropdown Visibility & Notification State
  const [showNotifications, setShowNotifications] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Profile metadata matching onboarding flow
  const [workerName] = useState<string>('Jane Marie Doe');
  const [workerRole] = useState<string>('Registered Nurse');
  const [targetCountry, setTargetCountry] = useState<RelocationCountry>('germany');

  // Vault mock processing database mapping dynamic document states
  const [vaultStatuses] = useState<Record<string, { status: DocumentStatusItem['status']; updatedAt: string; opsComment?: string }>>({
    passport: { status: 'Verified', updatedAt: '2026-06-28' },
    prcLicense: { status: 'Rejected', updatedAt: '2026-06-30', opsComment: 'The uploaded license copy is expired. Please upload a clear scan of your renewed PRC registration sheet.' },
    b2Certificate: { status: 'Under Review', updatedAt: '2026-06-30' },
    diploma: { status: 'Under Review', updatedAt: '2026-06-30' },
    tor: { status: 'Under Review', updatedAt: '2026-06-30' },
    employmentCertificates: { status: 'Missing', updatedAt: '—' },
  });

  // Dynamic document compilation for active country
  const currentRequirements = COUNTRY_REQUIREMENTS[targetCountry] || COUNTRY_REQUIREMENTS.germany;
  const documents: DocumentStatusItem[] = currentRequirements.map(req => {
    const itemState = vaultStatuses[req.id] || { status: 'Missing', updatedAt: '—' };
    return {
      ...req,
      status: itemState.status,
      updatedAt: itemState.updatedAt,
      opsComment: itemState.opsComment
    };
  });

  // Stateful Notification Alert Feeds
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'notif-1',
      title: 'PRC License Rejected',
      description: 'Reason: The uploaded license copy is expired. Please re-upload dynamic files immediately.',
      time: '10 minutes ago',
      unread: true,
      type: 'alert'
    },
    {
      id: 'notif-2',
      title: 'Documents Under Review',
      description: 'University Diploma and TOR are currently being checked by the CDCare Verification desk.',
      time: 'Yesterday',
      unread: true,
      type: 'review'
    },
    {
      id: 'notif-3',
      title: 'Passport Verified',
      description: 'Your International Passport has been fully verified and logged successfully.',
      time: '3 days ago',
      unread: false,
      type: 'success'
    }
  ]);

  // Close notification drawer when user clicks outside card borders
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const markAsRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, unread: false } : n));
  };

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, unread: false })));
  };

  // Metric Calculation Properties
  const unreadCount = notifications.filter(n => n.unread).length;
  const verifiedCount = documents.filter(d => d.status === 'Verified').length;
  const reviewCount = documents.filter(d => d.status === 'Under Review').length;
  const missingCount = documents.filter(d => d.status === 'Missing').length;
  const rejectedCount = documents.filter(d => d.status === 'Rejected').length;
  const totalCount = documents.length;

  const firstName = workerName.split(' ')[0];
  const country = COUNTRY_LABELS[targetCountry];
  const toFix = documents.find((d) => d.status === 'Rejected');
  const subtitle =
    rejectedCount > 0
      ? `${rejectedCount} document needs a new file.`
      : missingCount > 0
        ? `${missingCount} document still to upload.`
        : 'Everything is uploaded. We will message you after review.';
  const signOutAndLeave = async () => {
    await signOut();
    router.replace(HOME);
  };

  return (
    <div className="min-h-screen bg-canvas font-ui text-ink">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-4 sm:px-8 lg:pb-14">
        <WorkerHeader
          actions={
            <>
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  aria-label={`Notifications, ${unreadCount} unread`}
                  aria-expanded={showNotifications}
                  onClick={() => setShowNotifications(!showNotifications)}
                  className="relative grid size-11 place-items-center rounded-control text-ink hover:bg-neutral-soft focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Bell aria-hidden className="size-5" strokeWidth={1.75} />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-accent text-[11px] font-semibold text-on-accent tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] origin-top-right rounded-card border border-line bg-surface p-2 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)] motion-safe:animate-[pop_180ms_ease-out]">
                    <div className="flex items-center justify-between px-3 py-2">
                      <p className="font-display text-title">Updates</p>
                      <div className="flex items-center gap-1">
                        {unreadCount > 0 && (
                          <Button
                            variant="link"
                            className="text-sm"
                            onClick={markAllAsRead}
                          >
                            Mark all read
                          </Button>
                        )}
                        <button
                          type="button"
                          aria-label="Close updates"
                          onClick={() => setShowNotifications(false)}
                          className="grid size-11 place-items-center rounded-control text-ink-muted hover:bg-neutral-soft"
                        >
                          <X aria-hidden className="size-4" />
                        </button>
                      </div>
                    </div>
                    <ul className="max-h-80 overflow-y-auto">
                      {notifications.map((n) => (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => markAsRead(n.id)}
                            className="flex w-full flex-col gap-1 rounded-control px-3 py-3 text-left hover:bg-neutral-soft"
                          >
                            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                              {n.unread && (
                                <span
                                  aria-label="Unread"
                                  className="size-2 shrink-0 rounded-full bg-accent"
                                />
                              )}
                              {n.title}
                            </span>
                            <span className="text-sm text-ink-muted">
                              {n.description}
                            </span>
                            <span className="text-xs text-ink-muted">
                              {n.time}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <Button
                variant="secondary"
                aria-label="Sign out"
                onClick={signOutAndLeave}
              >
                <LogOut aria-hidden className="size-4" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </>
          }
        />

        <section className="flex flex-col gap-2">
          <p className="text-eyebrow text-ink-muted uppercase">
            {country} · {workerRole}
          </p>
          <h1 className="font-display text-hero lg:text-[3rem]">
            Hi, {firstName}
          </h1>
          <p className="max-w-xl text-base text-ink-muted">{subtitle}</p>
        </section>

        <BentoGrid>
          <BentoTile cols={2} tone="accent">
            <p className="text-eyebrow uppercase opacity-80">
              Documents for {country}
            </p>
            <div className="mt-6 flex flex-1 flex-col justify-end gap-4">
              <Stat
                value={`${verifiedCount} of ${totalCount}`}
                label={`verified · ${reviewCount} under review · ${missingCount} missing`}
              />
              <Progress
                value={verifiedCount}
                max={totalCount}
                label="Documents verified"
                className="bg-white/20 [&>div]:bg-on-accent"
              />
              <Button
                variant="inverse"
                block
                className="mt-2 self-start"
                onClick={() => router.push(WORKER_UPLOAD_CREDENTIALS)}
              >
                Upload documents
              </Button>
            </div>
          </BentoTile>

          <BentoTile tone={toFix ? 'surface' : 'muted'}>
            <p className="text-eyebrow text-ink-muted uppercase">
              Needs your action
            </p>
            {toFix ? (
              <div className="mt-4 flex flex-1 flex-col gap-3">
                <StatusPill tone="bad" label="Needs a new file" className="self-start" />
                <p className="font-display text-title">{toFix.name}</p>
                {toFix.opsComment && (
                  <p className="text-sm text-ink-muted">{toFix.opsComment}</p>
                )}
                <Button
                  variant="link"
                  className="mt-auto self-start"
                  onClick={() => router.push(WORKER_UPLOAD_CREDENTIALS)}
                >
                  Upload a new file
                  <ArrowRight aria-hidden className="size-4" />
                </Button>
              </div>
            ) : (
              <p className="mt-4 font-display text-title">Nothing to fix</p>
            )}
          </BentoTile>

          <BentoTile>
            <p className="text-eyebrow text-ink-muted uppercase">Profile</p>
            <div className="mt-4 flex flex-1 flex-col gap-4">
              <div>
                <p className="font-display text-title">{workerName}</p>
                <p className="text-sm text-ink-muted">{workerRole}</p>
              </div>
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="target-country"
                  className="text-sm font-medium"
                >
                  Destination
                </label>
                <div className="relative">
                  <select
                    id="target-country"
                    value={targetCountry}
                    onChange={(e) =>
                      setTargetCountry(e.target.value as RelocationCountry)
                    }
                    className="min-h-12 w-full appearance-none rounded-control border border-line-strong bg-surface pr-10 pl-4 text-base text-ink focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    {(
                      Object.keys(COUNTRY_LABELS) as RelocationCountry[]
                    ).map((c) => (
                      <option key={c} value={c}>
                        {COUNTRY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
                  />
                </div>
              </div>
              <Button
                variant="link"
                className="mt-auto self-start"
                onClick={() => router.push(WORKER_PROFILE_SETUP)}
              >
                Edit profile
                <ArrowRight aria-hidden className="size-4" />
              </Button>
            </div>
          </BentoTile>

          <BentoTile cols={4}>
            <CardHeader
              eyebrow="Checklist"
              title={`Documents for ${country}`}
              description="Reviews take up to 48 working hours after you upload."
            />
            <DataTable
              caption={`Documents for ${country}`}
              columns={DOC_COLUMNS}
              rows={documents}
              rowKey={(d) => d.id}
            />
          </BentoTile>
        </BentoGrid>
      </div>
    </div>
  );
}
