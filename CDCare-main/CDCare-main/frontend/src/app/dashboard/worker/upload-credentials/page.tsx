'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WORKER_PROFILE_SETUP, DASHBOARD_WORKER } from '@/lib/routes';
import {
  AlertTriangle,
  CheckCircle2,
  UploadCloud,
} from 'lucide-react';
import {
  Button,
  Progress,
  Skeleton,
  Stat,
  StatusPill,
  cn,
} from '@/components/ui';
import type { VaultItem, VaultView } from '@/lib/contracts/credentials';
import type { ApplicationSummary } from '@/lib/contracts/intake';
import {
  currentApplication,
  uploadFile,
  workerApi,
} from '@/lib/worker-client';
import { WorkerFlowLayout } from '../WorkerFlowLayout';
import { useConsentGate } from '../useConsentGate';
import { PhoneStepNav, usePhoneSteps } from '../PhoneSteps';
import {
  DESTINATIONS,
  clearWorkDraft,
  displayStatus,
  destinationLabel,
  professionLabel,
  readChosenProfession,
  readWorkDraft,
} from '../worker-data';

// Checklist, uploads and submit for the worker's live application. The
// list, statuses, allowed types and what can be uploaded or submitted
// all come from the server (GET /credentials); this screen only shows
// them. A file counts as uploaded only when the server says so.

const MB = 1024 * 1024;

function sizeLabel(bytes: number) {
  return bytes < MB / 10
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / MB).toFixed(1)} MB`;
}

function mimeLabel(mime: string[]) {
  return mime.map((m) => m.split('/')[1]?.toUpperCase()).join(', ');
}

// Counts toward "ready": a file the server accepted, or a decision.
function hasFile(i: VaultItem) {
  return i.readyToSubmit
    || ['under_review', 'verified', 'checking'].includes(i.status);
}

const NOT_OPEN = 'This destination is not open for applications yet. '
  + 'Pick another one or check back later.';

export default function UploadCredentialsPage() {
  const router = useRouter();
  useConsentGate();

  const [loading, setLoading] = useState<boolean>(true);
  const [application, setApplication] =
    useState<ApplicationSummary | null>(null);
  const [vault, setVault] = useState<VaultView | null>(null);
  const [destination, setDestination] = useState<string>('DE');
  const [agreed, setAgreed] = useState<boolean>(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [itemErrors, setItemErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>('');
  const [showSuccessModal, setShowSuccessModal] = useState<boolean>(false);
  // One key per submit attempt, so a retried click replays.
  const submitKey = useRef<string>('');

  // Intake submit is offered by the intake view; the vault offers the
  // credentials submit.
  const [intakeSubmit, setIntakeSubmit] = useState<boolean>(false);

  const loadVault = useCallback(async (app: ApplicationSummary) => {
    const res = await workerApi.vault(app.id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setVault(res.data);
    setApplication(res.data.application);
    if (res.data.application.stage === 'intake') {
      const intake = await workerApi.intake(app.id);
      setIntakeSubmit(intake.ok
        && intake.data.allowedActions.includes('submit'));
    }
  }, []);

  // While a file is being checked, look again every 10 seconds so
  // Submit opens without a reload.
  const checking = !!vault?.items.some((i) => i.status === 'checking');
  useEffect(() => {
    if (!checking || !application) return;
    const timer = setInterval(() => {
      if (!document.hidden) loadVault(application);
    }, 10_000);
    return () => clearInterval(timer);
  }, [checking, application, loadVault]);

  useEffect(() => {
    let live = true;
    workerApi.applications().then(async (res) => {
      if (!live) return;
      if (!res.ok) {
        setError(res.message);
        return;
      }
      const current = currentApplication(res.data);
      setApplication(current);
      if (current) await loadVault(current);
    }).finally(() => {
      if (live) setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [loadVault]);

  // Creates the application for the chosen destination, then applies
  // the work answers typed on the profile screen.
  const startApplication = async () => {
    if (busy) return;
    setBusy('start');
    setError('');
    const draft = readWorkDraft();
    const profession = draft?.profession ?? readChosenProfession()
      ?? 'nurse';
    const created = await workerApi.createApplication({
      profession, destination, source: 'direct',
    });
    if (!created.ok) {
      setBusy(null);
      setError(created.code === 'no_published_requirements'
        ? NOT_OPEN
        : created.code === 'profile_required'
          ? 'Add your personal details first.'
          : created.message);
      return;
    }
    if (draft && Object.keys(draft.answers).length > 0) {
      const saved = await workerApi.saveIntake(created.data.id,
        created.data.version, draft.answers);
      if (saved.ok) clearWorkDraft();
    }
    await loadVault(created.data);
    setBusy(null);
  };

  const handleFileUpload = async (item: VaultItem, file: File | null) => {
    if (!file || !application || busy) return;
    // Quick checks for a clear message; the server checks again.
    let problem = '';
    if (file.size > item.maxBytes) {
      problem = `This file is over ${sizeLabel(item.maxBytes)}. `
        + 'Try a smaller scan or a PDF.';
    } else if (!item.allowedMime.includes(file.type)) {
      problem = `Use ${mimeLabel(item.allowedMime)}.`;
    }
    setItemErrors((prev) => ({ ...prev, [item.requirementId]: problem }));
    if (problem) return;
    setBusy(item.requirementId);
    const res = await uploadFile(application.id, item, file);
    if (!res.ok) {
      setItemErrors((prev) => ({
        ...prev, [item.requirementId]: res.message,
      }));
    }
    await loadVault(application);
    setBusy(null);
  };

  const handleSubmit = async () => {
    if (!vault || busy) return;
    setBusy('submit');
    setError('');
    submitKey.current ||= crypto.randomUUID();
    const { id, version, stage } = vault.application;
    const res = stage === 'intake'
      ? await workerApi.submitIntake(id, version, submitKey.current)
      : await workerApi.submitCredentials(id, version, submitKey.current);
    if (res.ok) {
      submitKey.current = '';
      await loadVault(vault.application);
      setBusy(null);
      setShowSuccessModal(true);
      return;
    }
    setBusy(null);
    if (res.code === 'version_mismatch') {
      submitKey.current = '';
      await loadVault(vault.application);
      setError('Your documents changed. Check the list and submit again.');
    } else if (res.code === 'missing_required_items') {
      setError('Upload every required document before you submit.');
    } else {
      setError(res.message);
    }
  };

  const navigateToStepTwo = () => router.push(WORKER_PROFILE_SETUP);
  const handleConfirmRedirect = () => {
    setShowSuccessModal(false);
    router.push(DASHBOARD_WORKER);
  };

  const items = vault?.items ?? [];
  const required = items.filter((i) => i.isRequired);
  const optional = items.filter((i) => !i.isRequired);
  const doneCount = required.filter(hasFile).length;
  const progressPercentage = required.length === 0
    ? 0 : Math.round((doneCount / required.length) * 100);
  const intakeStage = vault?.application.stage === 'intake';
  const canSubmit = intakeStage ? intakeSubmit
    : !!vault?.allowedActions.includes('submit');
  const target = application ? destinationLabel(application.destination)
    : destinationLabel(destination);

  // Phone-only parts: without an application, the destination; with
  // one, required documents, then optional ones with Submit.
  const partTitles = !application
    ? ['Where you want to work']
    : optional.length > 0
      ? ['Required documents', 'Optional documents']
      : ['Required documents'];
  const steps = usePhoneSteps(partTitles);
  const lastPart = partTitles.length - 1;

  const renderDocumentCard = (item: VaultItem) => {
    const file = item.currentFile;
    const status = displayStatus(item, application!);
    const inputId = `file-${item.requirementId}`;
    const uploading = busy === item.requirementId;
    const itemError = itemErrors[item.requirementId];
    const showMessage = ['upload_failed', 'file_not_accepted', 'checking',
      'expired'].includes(item.status);

    return (
      <li key={item.requirementId} className="flex flex-col gap-3 py-5 first:pt-0 last:pb-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="flex flex-wrap items-center gap-2 font-medium">
              {item.label}
              <span className="text-sm font-normal text-ink-muted">
                {item.isRequired ? 'Required' : 'Optional'}
              </span>
            </p>
            <p className="text-sm text-ink-muted">
              {file && file.uploadState === 'uploaded'
                ? `${file.originalName} · ${sizeLabel(file.sizeBytes)}`
                : item.hint
                  ?? `${mimeLabel(item.allowedMime)}, up to `
                    + sizeLabel(item.maxBytes)}
            </p>
          </div>
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <StatusPill
              tone={uploading ? 'info' : status.tone}
              label={uploading ? 'Uploading' : status.label}
            />
            {item.canUpload && (
              <label
                htmlFor={inputId}
                aria-disabled={!!busy}
                className={cn(
                  'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-control',
                  // Outlined: the one filled button is "Submit for review".
                  'border border-line-strong bg-surface px-5 text-base',
                  'font-medium text-ink hover:bg-neutral-soft',
                  'has-[:focus-visible]:outline-2',
                  'has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                  busy && 'pointer-events-none opacity-60',
                )}
              >
                <UploadCloud aria-hidden className="size-4" />
                {file ? 'Replace' : 'Upload'}
                <span className="sr-only"> {item.label}</span>
                <input
                  id={inputId}
                  type="file"
                  accept={item.allowedMime.join(',')}
                  disabled={!!busy}
                  onChange={(e) => {
                    handleFileUpload(item, e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>
            )}
          </div>
        </div>

        {item.workerReason && (
          <p className="flex gap-2 rounded-control bg-bad-soft p-3 text-sm text-bad">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {item.workerReason}
          </p>
        )}
        {item.status === 'needs_correction' && !item.canUpload && (
          <p className="text-sm text-ink-muted">
            You can upload a new file once the review of your other
            documents is finished.
          </p>
        )}
        {showMessage && !uploading && (
          <p className="text-sm text-ink-muted">{item.statusMessage}</p>
        )}
        {itemError && (
          <p
            role="alert"
            className="flex gap-2 rounded-control bg-warn-soft p-3 text-sm text-warn"
          >
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {itemError}
          </p>
        )}
      </li>
    );
  };

  const section = (
    title: string,
    intro: string,
    docs: VaultItem[],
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

  const submitButton = (
    <Button
      block
      disabled={!agreed || !canSubmit}
      loading={busy === 'submit'}
      onClick={handleSubmit}
    >
      Submit for review
    </Button>
  );
  const startButton = (
    <Button block loading={busy === 'start'} onClick={startApplication}>
      Continue
    </Button>
  );

  const intro = !application
    ? 'Pick where you want to work. We show only the documents that '
      + 'country asks for.'
    : intakeStage
      ? 'First we check your ID. After that you upload the rest of '
        + 'your documents.'
      : `Documents for ${target}.`;

  return (
    <WorkerFlowLayout
      step={3}
      asideFirstOnPhone
      eyebrow="Step 3 of 3"
      title="Upload your documents"
      intro={intro}
      aside={
        <div className="flex h-full flex-col gap-4">
          <p className="text-eyebrow uppercase opacity-80">Required documents</p>
          <Stat value={`${progressPercentage}%`} label="uploaded" />
          <Progress
            value={progressPercentage}
            max={100}
            label="Required documents uploaded"
            className="bg-white/20 [&>div]:bg-on-accent"
          />
          <p className="mt-2 text-sm opacity-80">
            {application
              ? `${professionLabel(application.profession)} · ${target}`
              : 'PDF, JPG or PNG. The size limit shows on each document.'}
          </p>
        </div>
      }
    >
      <div className="flex flex-col gap-10">
        {steps.header}
        {loading && (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        )}

        {!loading && !application && (
          <fieldset {...steps.partProps(0)}>
            <legend className="mb-3 text-sm font-medium">
              Where do you want to work?
            </legend>
            <div className="flex flex-wrap gap-2" role="radiogroup">
              {DESTINATIONS.map((c) => {
                const on = destination === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setDestination(c.code)}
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
            <p className="mt-3 text-sm text-ink-muted">
              One destination per application.
            </p>
          </fieldset>
        )}

        {!loading && vault && (
          <>
            {section(
              intakeStage ? 'Your ID' : 'Required documents',
              intakeStage
                ? 'We check this before you upload anything else.'
                : `Asked for by ${target}.`,
              required,
              0,
            )}
            {section(
              'Optional',
              'These can make your profile stronger.',
              optional,
              Math.min(1, lastPart),
            )}

            {canSubmit ? (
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
            ) : (
              <p
                {...steps.partProps(lastPart,
                  'rounded-control bg-neutral-soft p-4 text-sm')}
              >
                {['submitted', 'in_review'].includes(
                  vault.application.status)
                  ? 'Sent. The review team will tell you if anything '
                    + 'needs a new file.'
                  : vault.application.status === 'verified'
                    ? 'Your documents are verified.'
                    : checking
                      ? 'We are checking your files. You can submit '
                        + 'when the check is done.'
                      : items.some((i) => i.canUpload
                        && i.status === 'needs_correction')
                        ? 'Upload a new file where the review team '
                          + 'asked for one, then submit.'
                        : 'Upload every required document to submit.'}
              </p>
            )}
          </>
        )}

        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}

        {!loading && (
          <>
            <PhoneStepNav
              steps={steps}
              onFirstBack={navigateToStepTwo}
              finish={application ? submitButton : startButton}
            />
            <div className="hidden gap-2 sm:flex sm:justify-between">
              <Button block variant="secondary" onClick={navigateToStepTwo}>
                Back
              </Button>
              {application ? submitButton : startButton}
            </div>
          </>
        )}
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
              {intakeStage
                ? 'Your ID is with the review team. You can upload the '
                  + 'rest of your documents once it is checked.'
                : `Your documents for ${target} are with the review `
                  + 'team. You will see updates on your dashboard.'}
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
