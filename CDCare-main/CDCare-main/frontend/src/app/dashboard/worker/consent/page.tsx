'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ExternalLink, ShieldCheck } from 'lucide-react';
import {
  BentoGrid,
  BentoTile,
  Button,
  CardHeader,
  Skeleton,
  StatusPill,
  cn,
} from '@/components/ui';
import { DashboardShell } from '@/components/DashboardShell';
import type { ConsentStatus } from '@/lib/contracts/consent';
import {
  CONSENT_INTRO,
  CONSENT_STATEMENTS,
  CONSENT_SUMMARY,
} from '@/lib/legal/consent';
import type { LegalKind } from '@/lib/legal/versions';
import {
  DASHBOARD_WORKER,
  PRIVACY,
  TERMS,
  WORKER_PROFILE_SETUP,
  safeNextPath,
} from '@/lib/routes';
import { workerApi } from '@/lib/worker-client';
import { WorkerFlowLayout } from '../WorkerFlowLayout';
import { formatDate } from '../worker-data';
import { WORKER_NAV } from '../worker-nav';

const DOC_LABEL: Record<LegalKind, string> = {
  privacy_notice: 'Privacy notice',
  terms: 'Terms of use',
  processing_consent: 'Consent to process sensitive information',
};

const DOC_LINK: Record<LegalKind, string> = {
  privacy_notice: PRIVACY,
  terms: TERMS,
  processing_consent: PRIVACY,
};

const ORDER: LegalKind[] = ['privacy_notice', 'terms', 'processing_consent'];

function DraftNote() {
  return (
    <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-ink">
      <span className="font-semibold">Draft.</span> This wording is still
      being reviewed by an adviser and may change. If it does, we will ask
      you to accept it again.
    </p>
  );
}

function DocLink({ kind, short = false }: {
  kind: LegalKind;
  short?: boolean;
}) {
  const label = kind === 'terms' ? 'the Terms' : 'the privacy notice';
  return (
    <Link
      href={DOC_LINK[kind]}
      target="_blank"
      rel="noopener"
      className="inline-flex items-center gap-1 font-medium whitespace-nowrap text-accent underline-offset-4 hover:underline"
    >
      Read{short ? <span className="sr-only">{` ${label}`}</span>
        : ` ${label}`}
      <ExternalLink aria-hidden className="size-3.5" />
      <span className="sr-only">(opens in a new tab)</span>
    </Link>
  );
}

export default function ConsentPage() {
  const router = useRouter();
  const [status, setStatus] = useState<ConsentStatus | null>(null);
  const [name, setName] = useState<string>('');
  const [loadError, setLoadError] = useState<string>('');
  const [checked, setChecked] = useState<Record<LegalKind, boolean>>({
    privacy_notice: false,
    terms: false,
    processing_consent: false,
  });
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [confirming, setConfirming] = useState<boolean>(false);
  const [withdrawn, setWithdrawn] = useState<boolean>(false);

  useEffect(() => {
    let live = true;
    Promise.all([workerApi.consent(), workerApi.profile()])
      .then(([c, p]) => {
        if (!live) return;
        if (c.ok) setStatus(c.data);
        else setLoadError(c.message);
        if (p.ok && p.data.profile) {
          setName(`${p.data.profile.firstName} ${p.data.profile.lastName}`);
        }
      });
    return () => {
      live = false;
    };
  }, []);

  const version = (kind: LegalKind) =>
    status?.documents.find((d) => d.kind === kind)?.version ?? '';
  const allChecked = ORDER.every((k) => checked[k]);

  const accept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!status || !allChecked || saving) return;
    setSaving(true);
    setError('');
    const res = await workerApi.acceptConsent({
      privacyNotice: version('privacy_notice'),
      terms: version('terms'),
      processingConsent: version('processing_consent'),
    });
    if (!res.ok) {
      setSaving(false);
      setError(res.message);
      // The text changed while they read it: show the new versions.
      if (res.code === 'consent_outdated') {
        const fresh = await workerApi.consent();
        if (fresh.ok) setStatus(fresh.data);
      }
      return;
    }
    const next = new URLSearchParams(window.location.search).get('next');
    router.push(safeNextPath(next, WORKER_PROFILE_SETUP));
  };

  const withdraw = async () => {
    setSaving(true);
    setError('');
    const res = await workerApi.withdrawConsent();
    setSaving(false);
    setConfirming(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setWithdrawn(true);
    setChecked({
      privacy_notice: false, terms: false, processing_consent: false,
    });
    setStatus(res.data);
  };

  if (status?.complete) {
    return (
      <DashboardShell
        home={DASHBOARD_WORKER}
        badge="Worker"
        groups={WORKER_NAV}
        profile={{ name, role: 'Applicant' }}
        eyebrow="Account"
        title="Privacy and consent"
        intro="What you agreed to, and how to withdraw your consent."
      >
        <BentoGrid>
          <BentoTile cols={2}>
            <CardHeader
              title="What you accepted"
              description={`Last accepted ${formatDate(status.acceptedAt)}.`}
            />
            <ul className="flex flex-col divide-y divide-line">
              {ORDER.map((kind) => {
                const doc = status.documents.find((d) => d.kind === kind);
                if (!doc) return null;
                return (
                  <li
                    key={kind}
                    className="flex flex-col gap-2 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="flex flex-col gap-0.5">
                      <span className="font-medium">{DOC_LABEL[kind]}</span>
                      <span className="text-sm text-ink-muted">
                        Version {doc.version}
                      </span>
                    </span>
                    <span className="flex items-center gap-4">
                      <StatusPill tone="ok" label="Accepted" />
                      <DocLink kind={kind} short />
                    </span>
                  </li>
                );
              })}
            </ul>
          </BentoTile>
          <BentoTile cols={2}>
            <CardHeader
              title="Withdraw consent"
              description="You can withdraw at any time."
            />
            <div className="flex flex-col gap-4 text-sm">
              <p>
                After you withdraw, we stop using your information for new
                checks. You cannot change your details, upload documents or
                submit until you consent again. Checks already done are not
                undone, and records we must keep follow the periods in the
                privacy notice.
              </p>
              {!confirming ? (
                <Button
                  variant="secondary"
                  block
                  className="self-start"
                  onClick={() => setConfirming(true)}
                >
                  Withdraw consent
                </Button>
              ) : (
                <div
                  role="group"
                  aria-label="Confirm withdrawal"
                  className="flex flex-col gap-3 rounded-control border border-line-strong p-4"
                >
                  <p className="font-medium">
                    Withdraw your consent now?
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button
                      variant="danger"
                      block
                      loading={saving}
                      onClick={withdraw}
                    >
                      Yes, withdraw
                    </Button>
                    <Button
                      variant="secondary"
                      block
                      onClick={() => setConfirming(false)}
                    >
                      Keep my consent
                    </Button>
                  </div>
                </div>
              )}
              {error && (
                <p role="alert" className="text-bad">{error}</p>
              )}
            </div>
          </BentoTile>
        </BentoGrid>
      </DashboardShell>
    );
  }

  return (
    <WorkerFlowLayout
      step={2}
      eyebrow="Before your profile"
      title="Your privacy"
      intro={CONSENT_INTRO}
    >
      {!status ? (
        loadError ? (
          <p role="alert" className="text-sm text-bad">{loadError}</p>
        ) : (
          <div className="flex flex-col gap-4" aria-busy>
            <Skeleton className="h-12" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        )
      ) : (
        <form
          onSubmit={accept}
          className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:gap-8"
        >
          {/* Phones: read the summary before ticking. Desktop: beside. */}
          <aside
            aria-label="In short"
            className="flex flex-col gap-4 rounded-control bg-neutral-soft p-5 lg:order-last lg:self-start"
          >
            <p className="flex items-center gap-2 text-eyebrow text-ink-muted uppercase">
              <ShieldCheck aria-hidden className="size-4" />
              In short
            </p>
            <ul className="flex flex-col gap-3 text-sm">
              {CONSENT_SUMMARY.map((line) => (
                <li key={line} className="flex gap-2">
                  <Check
                    aria-hidden
                    className="mt-0.5 size-4 shrink-0 text-accent"
                  />
                  {line}
                </li>
              ))}
            </ul>
          </aside>
          <div className="flex flex-col gap-6 lg:col-span-2">
            {withdrawn && (
              <p
                role="status"
                className="rounded-control bg-neutral-soft px-4 py-3 text-sm"
              >
                Your consent is withdrawn. Give it again below when you want
                to continue.
              </p>
            )}
            <DraftNote />
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 text-sm font-medium">
                Tick each box to continue
              </legend>
              {ORDER.map((kind) => (
                <label
                  key={kind}
                  className={cn(
                    'flex cursor-pointer gap-3 rounded-control border p-4',
                    'focus-within:outline-2 focus-within:outline-accent',
                    checked[kind]
                      ? 'border-accent bg-info-soft'
                      : 'border-line-strong hover:bg-neutral-soft',
                  )}
                >
                  <input
                    type="checkbox"
                    required
                    checked={checked[kind]}
                    onChange={(e) => setChecked((prev) => ({
                      ...prev, [kind]: e.target.checked,
                    }))}
                    className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]"
                  />
                  <span className="flex flex-col gap-2 text-sm">
                    <span className="text-base">
                      {CONSENT_STATEMENTS[kind]}
                    </span>
                    {kind !== 'processing_consent' && <DocLink kind={kind} />}
                  </span>
                </label>
              ))}
            </fieldset>
            {error && (
              <p role="alert" className="text-sm text-bad">{error}</p>
            )}
            <Button
              type="submit"
              block
              loading={saving}
              disabled={!allChecked}
              className="self-start"
            >
              Agree and continue
            </Button>
          </div>
        </form>
      )}
    </WorkerFlowLayout>
  );
}
