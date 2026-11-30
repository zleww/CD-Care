'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { WORKER_PROFILE_SETUP, DASHBOARD_WORKER } from '@/lib/routes';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  Button,
  Progress,
  Stat,
  StatusPill,
  cn,
  type Tone,
} from '@/components/ui';
import { WorkerFlowLayout } from '../WorkerFlowLayout';
import { PhoneStepNav, usePhoneSteps } from '../PhoneSteps';

type TargetCountry = 'germany' | 'uk' | 'usa' | 'australia' | 'japan' | 'middle_east';

interface DocRequirement {
  id: string;
  name: string;
  description: string;
  category: 'ph_baseline' | 'country_specific' | 'optional_booster';
  requiredFor: TargetCountry[];
  isMandatory: boolean;
  trainingRecos?: { title: string; provider: string; link: string }[];
}

interface VaultDocumentState {
  uploadedFile: { name: string; size: string } | null;
  status: 'Missing' | 'Uploaded' | 'Under Review' | 'Verified' | 'Rejected' | 'Expired';
  opsComment?: string;
  sizeError?: boolean;
}


const COUNTRIES: { id: TargetCountry; label: string }[] = [
  { id: 'germany', label: 'Germany' },
  { id: 'uk', label: 'United Kingdom' },
  { id: 'usa', label: 'United States' },
  { id: 'australia', label: 'Australia' },
  { id: 'japan', label: 'Japan' },
  { id: 'middle_east', label: 'Middle East' },
];

const countryNames = (ids: TargetCountry[]) =>
  ids
    .map((id) => COUNTRIES.find((c) => c.id === id)?.label ?? id)
    .join(', ');

export default function UploadCredentialsPage() {
  const router = useRouter();

  const [agreed, setAgreed] = useState<boolean>(false);
  const [selectedCountries, setSelectedCountries] = useState<TargetCountry[]>(['germany']);
  const [showSuccessModal, setShowSuccessModal] = useState<boolean>(false);

  // Master Document Definitions with Integrated Training Recos for Missing Items
  const documentDefinitions: DocRequirement[] = [
    // --- SECTION 1: Mandatory Philippine Baseline Requirements ---
    {
      id: 'ph_gov_id',
      name: 'Valid Philippine Government Issued ID',
      description: 'PhilID, Driver’s License, UMID, or Passport Bio Page copy.',
      category: 'ph_baseline',
      requiredFor: ['germany', 'uk', 'usa', 'australia', 'japan', 'middle_east'],
      isMandatory: true
    },
    {
      id: 'nbi_clearance',
      name: 'NBI / Police Clearance',
      description: 'Must be valid and issued within the last 6 months.',
      category: 'ph_baseline',
      requiredFor: ['germany', 'uk', 'usa', 'australia', 'japan', 'middle_east'],
      isMandatory: true
    },
    {
      id: 'passport',
      name: 'Valid International Passport (Bio Page)',
      description: 'Scan must capture full data page layout clarity.',
      category: 'ph_baseline',
      requiredFor: ['germany', 'uk', 'usa', 'australia', 'japan', 'middle_east'],
      isMandatory: true
    },
    {
      id: 'prcLicense',
      name: 'PRC License / Nursing Board Certificate',
      description: 'Copy must show valid, non-expired registration dates.',
      category: 'ph_baseline',
      requiredFor: ['germany', 'uk', 'usa', 'australia', 'japan', 'middle_east'],
      isMandatory: true
    },

    // --- SECTION 2: Dynamic Country-Specific Requirements (With Integrated Training Alternatives) ---
    {
      id: 'b2Certificate',
      name: 'German Language Certificate (B1/B2 Goethe/TELC)',
      description: 'Official language proficiency test result for Germany relocation.',
      category: 'country_specific',
      requiredFor: ['germany'],
      isMandatory: true,
      trainingRecos: [
        { title: 'Goethe-Institut PH Intensive B1-B2', provider: 'Goethe Partner Network', link: 'https://www.goethe.de/ins/ph/en/index.html' }
      ]
    },
    {
      id: 'nmcDecision',
      name: 'NMC Decision Letter / Registration',
      description: 'Official UK NMC eligibility decision document.',
      category: 'country_specific',
      requiredFor: ['uk'],
      isMandatory: true,
      trainingRecos: [
        { title: 'UK NMC CBT & OSCE Coaching Cohort', provider: 'CDCare Global Health Hub', link: '#' }
      ]
    },
    {
      id: 'ieltsOet',
      name: 'IELTS Academic (7.0) or OET (Grade B)',
      description: 'English proficiency test result required for UK/USA visa screening.',
      category: 'country_specific',
      requiredFor: ['uk', 'usa'],
      isMandatory: true,
      trainingRecos: [
        { title: 'OET & IELTS Healthcare Mastery Review', provider: 'Global Health Skills Institute', link: '#' }
      ]
    },
    {
      id: 'nclexPass',
      name: 'NCLEX-RN Official Passing Result',
      description: 'State board licensure result confirmation letter.',
      category: 'country_specific',
      requiredFor: ['usa'],
      isMandatory: true,
      trainingRecos: [
        { title: 'NCLEX-RN Review Mastery Program', provider: 'CDCare Academy & Prep', link: '#' }
      ]
    },
    {
      id: 'cgfnsCert',
      name: 'CGFNS VisaScreen Certificate',
      description: 'Credential evaluation report for US healthcare visa issuance.',
      category: 'country_specific',
      requiredFor: ['usa'],
      isMandatory: true
    },
    {
      id: 'ahpraOutcome',
      name: 'AHPRA Assessment Outcome Letter',
      description: 'Self-check or assessment outcome confirmation for Australia.',
      category: 'country_specific',
      requiredFor: ['australia'],
      isMandatory: true
    },
    {
      id: 'jlptCert',
      name: 'JLPT N4/N3 Japanese Language Certificate',
      description: 'Japanese Language Proficiency Test certification.',
      category: 'country_specific',
      requiredFor: ['japan'],
      isMandatory: true,
      trainingRecos: [
        { title: 'JLPT N4-N3 Caregiver Japanese Hub', provider: 'Tokyo Language Partners PH', link: '#' }
      ]
    },
    {
      id: 'prometricPass',
      name: 'Prometric Exam Result (DHA / MOH / HAAD)',
      description: 'Official Gulf healthcare licensing exam result confirmation.',
      category: 'country_specific',
      requiredFor: ['middle_east'],
      isMandatory: true,
      trainingRecos: [
        { title: 'Prometric & DataFlow Prep Course', provider: 'Middle East Healthcare Bridge', link: '#' }
      ]
    },

    // --- SECTION 3: Optional Credential Boosters ---
    {
      id: 'diploma',
      name: 'College / University Diploma',
      description: 'Official graduation scroll copy scan (Optional Booster).',
      category: 'optional_booster',
      requiredFor: [],
      isMandatory: false
    },
    {
      id: 'tor',
      name: 'Transcript of Records (TOR)',
      description: 'Contains university module hour breakdowns (Optional Booster).',
      category: 'optional_booster',
      requiredFor: [],
      isMandatory: false
    },
    {
      id: 'employmentCertificates',
      name: 'Certificates of Employment (COE Stack)',
      description: 'Combined previous institutional clinical references (Optional Booster).',
      category: 'optional_booster',
      requiredFor: [],
      isMandatory: false
    }
  ];

  // Document Vault State tracking upload files and statuses by document ID
  const [vaultState, setVaultState] = useState<Record<string, VaultDocumentState>>({});

  // Toggle Relocation Country Preferences (Multi-select, ensuring at least one country remains selected)
  const toggleCountry = (country: TargetCountry) => {
    setSelectedCountries((prev) => {
      if (prev.includes(country)) {
        if (prev.length === 1) return prev; // Prevent deselecting all countries
        return prev.filter((c) => c !== country);
      }
      return [...prev, country];
    });
  };

  // Grouped Document Filters
  const phBaselineDocs = useMemo(() => {
    return documentDefinitions.filter((doc) => doc.category === 'ph_baseline');
  }, [documentDefinitions]);

  const countrySpecificDocs = useMemo(() => {
    return documentDefinitions.filter((doc) => 
      doc.category === 'country_specific' && doc.requiredFor.some((c) => selectedCountries.includes(c))
    );
  }, [documentDefinitions, selectedCountries]);

  const optionalBoosterDocs = useMemo(() => {
    return documentDefinitions.filter((doc) => doc.category === 'optional_booster');
  }, [documentDefinitions]);

  const activeRequirements = useMemo(() => {
    return [...phBaselineDocs, ...countrySpecificDocs, ...optionalBoosterDocs];
  }, [phBaselineDocs, countrySpecificDocs, optionalBoosterDocs]);

  // Dynamic Progress Calculation (Mandatory Core Documents)
  const progressPercentage = useMemo(() => {
    const mandatoryDocs = activeRequirements.filter((d) => d.isMandatory);
    if (mandatoryDocs.length === 0) return 100;
    const completedCount = mandatoryDocs.filter((d) => {
      const state = vaultState[d.id];
      return state && (state.uploadedFile !== null || state.status === 'Verified' || state.status === 'Uploaded' || state.status === 'Under Review');
    }).length;
    return Math.round((completedCount / mandatoryDocs.length) * 100);
  }, [activeRequirements, vaultState]);

  // File Upload Handler with 5MB validation limit
  const handleFileUpload = (docId: string, file: File | null) => {
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setVaultState((prev) => ({
        ...prev,
        [docId]: { ...(prev[docId] || { uploadedFile: null, status: 'Missing' }), sizeError: true }
      }));
      return;
    }

    const fileSizeStr = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

    setVaultState((prev) => ({
      ...prev,
      [docId]: {
        uploadedFile: { name: file.name, size: fileSizeStr },
        status: 'Uploaded',
        sizeError: false
      }
    }));
  };

  // File Removal Handler
  const handleRemoveFile = (docId: string) => {
    setVaultState((prev) => ({
      ...prev,
      [docId]: {
        uploadedFile: null,
        status: 'Missing',
        sizeError: false
      }
    }));
  };

  // Navigation Handlers
  const navigateToStepTwo = () => router.push(WORKER_PROFILE_SETUP);
  const handleConfirmRedirect = () => {
    setShowSuccessModal(false);
    router.push(DASHBOARD_WORKER);
  };

  const statusOf = (
    state: VaultDocumentState,
  ): { tone: Tone; label: string } => {
    if (state.status === 'Rejected') {
      return { tone: 'bad', label: 'Needs a new file' };
    }
    if (state.uploadedFile || state.status === 'Uploaded') {
      return { tone: 'info', label: 'Ready to submit' };
    }
    if (state.status === 'Verified') return { tone: 'ok', label: 'Verified' };
    return { tone: 'neutral', label: 'Missing' };
  };

  const renderDocumentCard = (doc: DocRequirement) => {
    const state: VaultDocumentState = vaultState[doc.id] ?? {
      uploadedFile: null,
      status: 'Missing',
    };
    const file = state.uploadedFile;
    const isRejected = state.status === 'Rejected';
    const status = statusOf(state);
    const inputId = `file-${doc.id}`;

    return (
      <li key={doc.id} className="flex flex-col gap-3 py-5 first:pt-0 last:pb-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="flex flex-wrap items-center gap-2 font-medium">
              {doc.name}
              <span className="text-sm font-normal text-ink-muted">
                {doc.isMandatory ? 'Required' : 'Optional'}
              </span>
            </p>
            <p className="text-sm text-ink-muted">
              {file ? `${file.name} · ${file.size}` : doc.description}
            </p>
          </div>
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <StatusPill tone={status.tone} label={status.label} />
            {file ? (
              <Button
                variant="secondary"
                onClick={() => handleRemoveFile(doc.id)}
              >
                <Trash2 aria-hidden className="size-4" />
                {isRejected ? 'Replace' : 'Remove'}
              </Button>
            ) : (
              <label
                htmlFor={inputId}
                className={cn(
                  'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-control',
                  // Outlined: the one filled button is "Submit for review".
                  'border border-line-strong bg-surface px-5 text-base',
                  'font-medium text-ink hover:bg-neutral-soft',
                  'has-[:focus-visible]:outline-2',
                  'has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                )}
              >
                <UploadCloud aria-hidden className="size-4" />
                Upload
                <span className="sr-only"> {doc.name}</span>
                <input
                  id={inputId}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) =>
                    handleFileUpload(doc.id, e.target.files?.[0] || null)
                  }
                  className="sr-only"
                />
              </label>
            )}
          </div>
        </div>

        {isRejected && state.opsComment && (
          <p className="flex gap-2 rounded-control bg-bad-soft p-3 text-sm text-bad">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {state.opsComment}
          </p>
        )}
        {state.sizeError && (
          <p
            role="alert"
            className="flex gap-2 rounded-control bg-warn-soft p-3 text-sm text-warn"
          >
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            This file is over 5 MB. Try a smaller scan or a PDF.
          </p>
        )}
        {!file && doc.trainingRecos && doc.trainingRecos.length > 0 && (
          <div className="rounded-control bg-neutral-soft p-4">
            <p className="flex items-center gap-2 text-sm font-medium">
              <GraduationCap aria-hidden className="size-4 text-ink-muted" />
              No certificate yet? Partner courses:
            </p>
            <ul className="mt-2 flex flex-col divide-y divide-line">
              {doc.trainingRecos.map((reco) => (
                <li
                  key={reco.title}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <span className="flex flex-col">
                    <span className="text-sm font-medium">{reco.title}</span>
                    <span className="text-sm text-ink-muted">
                      {reco.provider}
                    </span>
                  </span>
                  <a
                    href={reco.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-accent hover:underline"
                  >
                    View course
                    <ExternalLink aria-hidden className="size-3.5" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </li>
    );
  };

  const section = (
    title: string,
    intro: string,
    docs: DocRequirement[],
    part: number,
  ) =>
    docs.length > 0 && (
      <section {...steps.partProps(part, 'flex flex-col gap-4')}>
        <div>
          <h2 className="font-display text-title">{title}</h2>
          <p className="text-sm text-ink-muted">{intro}</p>
        </div>
        <ul className="flex flex-col divide-y divide-line">
          {docs.map(renderDocumentCard)}
        </ul>
      </section>
    );

  const targets = countryNames(selectedCountries);

  // Phone-only parts: destination, then one part per document group.
  // The last part also holds the confirmation and Submit.
  const groups = [
    { title: 'Philippine documents', show: phBaselineDocs.length > 0 },
    { title: `For ${targets}`, show: countrySpecificDocs.length > 0 },
    { title: 'Optional documents', show: optionalBoosterDocs.length > 0 },
  ];
  const partTitles = ['Where you want to work'];
  const partOf: number[] = [];
  for (const g of groups) {
    partOf.push(g.show ? partTitles.length : -1);
    if (g.show) partTitles.push(g.title);
  }
  const lastPart = partTitles.length - 1;
  const steps = usePhoneSteps(partTitles);

  return (
    <WorkerFlowLayout
      step={3}
      asideFirstOnPhone
      eyebrow="Step 3 of 3"
      title="Upload your documents"
      intro="Pick where you want to work. We show only the documents those countries ask for."
      aside={
        <div className="flex h-full flex-col gap-4">
          <p className="text-eyebrow uppercase opacity-80">Required documents</p>
          <Stat value={`${progressPercentage}%`} label="ready to submit" />
          <Progress
            value={progressPercentage}
            max={100}
            label="Required documents ready"
            className="bg-white/20 [&>div]:bg-on-accent"
          />
          <p className="mt-2 text-sm opacity-80">
            PDF, JPG or PNG, up to 5 MB each. Only the CD Care review team
            can open your files.
          </p>
        </div>
      }
    >
      <div className="flex flex-col gap-10">
        {steps.header}
        <fieldset {...steps.partProps(0)}>
          <legend className="mb-3 text-sm font-medium">
            Where do you want to work?
          </legend>
          <div className="flex flex-wrap gap-2">
            {COUNTRIES.map((c) => {
              const on = selectedCountries.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleCountry(c.id)}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium',
                    'focus-visible:outline-2 focus-visible:outline-accent',
                    on
                      ? 'border-accent bg-info-soft text-accent'
                      : 'border-line-strong hover:bg-neutral-soft',
                  )}
                >
                  {on && <CheckCircle2 aria-hidden className="size-4" />}
                  {c.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        {section(
          'Philippine documents',
          'Required for every destination.',
          phBaselineDocs,
          partOf[0],
        )}
        {section(
          `For ${targets}`,
          'Asked for by the countries you picked.',
          countrySpecificDocs,
          partOf[1],
        )}
        {section(
          'Optional',
          'These can make your profile stronger.',
          optionalBoosterDocs,
          partOf[2],
        )}

        <label
          {...steps.partProps(
            lastPart,
            'flex cursor-pointer items-start gap-3 rounded-control border border-line p-4',
          )}
        >
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]"
          />
          <span className="text-sm">
            I confirm these are true copies of my own documents.
          </span>
        </label>

        <PhoneStepNav
          steps={steps}
          onFirstBack={navigateToStepTwo}
          finish={
            <Button
              block
              disabled={!agreed}
              onClick={() => setShowSuccessModal(true)}
            >
              Submit for review
            </Button>
          }
        />
        <div className="hidden gap-2 sm:flex sm:justify-between">
          <Button block variant="secondary" onClick={navigateToStepTwo}>
            Back
          </Button>
          <Button
            block
            disabled={!agreed}
            onClick={() => setShowSuccessModal(true)}
          >
            Submit for review
          </Button>
        </div>
      </div>

      {showSuccessModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submitted-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
        >
          <div className="w-full max-w-md rounded-card bg-surface p-6 text-ink motion-safe:animate-[pop_180ms_ease-out] sm:p-8">
            <CheckCircle2 aria-hidden className="size-6 text-ok" />
            <h2 id="submitted-title" className="mt-4 font-display text-headline">
              Sent for review
            </h2>
            <p className="mt-2 text-base text-ink-muted">
              Your documents for {targets} are with the review team. We will
              message you within 48 working hours.
            </p>
            <Button
              block
              className="mt-6 w-full sm:w-full"
              onClick={handleConfirmRedirect}
            >
              Go to dashboard
            </Button>
          </div>
        </div>
      )}
    </WorkerFlowLayout>
  );
}
