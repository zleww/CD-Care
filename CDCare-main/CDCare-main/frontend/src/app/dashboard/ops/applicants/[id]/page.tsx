'use client';

import React, {
  use, useCallback, useEffect, useRef, useState,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, ShieldCheck, FileText, Calendar, Globe, Eye, Lock,
} from 'lucide-react';
import type { ApiResult } from '@/lib/auth-client';
import type {
  ApplicationSummary,
  IntakeView,
} from '@/lib/contracts/intake';
import type { OpsSessionView, ReviewerOption } from '@/lib/contracts/ops';
import {
  REJECT_REASON_CODES,
  type CredentialDecision,
  type CredentialReviewView,
  type ReconsiderationView,
  type RejectReasonCode,
  type ReviewItem,
} from '@/lib/contracts/review';
import { opsApi } from '@/lib/ops-client';
import {
  destinationLabel,
  outcomeLabel,
  outcomeTone,
  professionLabel,
  scanLabel,
  stageLabel,
  statusLabel,
  statusTone,
  type Tone,
} from '../../ops-labels';

// Ops audit workspace for one application. Everything shown and every
// button comes from the server's case view and allowedActions; the
// server re-checks each call. Internal notes stay on this ops-only
// screen and are never part of a worker response.

const card = `p-6 rounded-3xl bg-slate-900/80 border border-white/10
  space-y-4 backdrop-blur-md`;
const heading = 'text-xs font-bold text-white uppercase tracking-wider';
const label = `text-[10px] font-bold text-slate-400 uppercase
  tracking-wider block`;
const field = `w-full bg-white/5 border border-white/10 rounded-2xl p-3
  text-xs text-white focus:outline-none focus:border-purple-500`;
const btnBad = `py-3 rounded-xl bg-rose-600/20 hover:bg-rose-600
  text-rose-300 hover:text-white border border-rose-500/30 text-xs
  font-bold transition-all cursor-pointer disabled:opacity-50`;
const btnMid = `py-3 rounded-xl bg-cyan-600/20 hover:bg-cyan-600
  text-cyan-300 hover:text-white border border-cyan-500/30 text-xs
  font-bold transition-all cursor-pointer disabled:opacity-50`;
const btnGood = `py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500
  text-white text-xs font-bold shadow-lg shadow-emerald-600/30
  transition-all cursor-pointer disabled:opacity-50`;
const btnPlain = `py-3 rounded-xl bg-purple-600/20 hover:bg-purple-600
  text-purple-300 hover:text-white border border-purple-500/30 text-xs
  font-bold transition-all cursor-pointer disabled:opacity-50`;

function pill(tone: Tone): string {
  const base = 'px-2.5 py-0.5 rounded-full text-[10px] font-bold border';
  if (tone === 'good') {
    return `${base} bg-emerald-500/10 text-emerald-400 border-emerald-500/30`;
  }
  if (tone === 'bad') {
    return `${base} bg-rose-500/10 text-rose-400 border-rose-500/30`;
  }
  return `${base} bg-cyan-500/10 text-cyan-300 border-cyan-500/30`;
}

const REASON_CODE_LABELS: Record<RejectReasonCode, string> = {
  forgery_confirmed: 'Confirmed forgery',
  eligibility_not_met: 'Eligibility criterion not met',
};

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString() : '-';

type CaseData =
  | { error: string }
  | {
    me: OpsSessionView;
    app: ApplicationSummary;
    review: CredentialReviewView | null;
    intake: IntakeView | null;
    recon: ReconsiderationView | null;
  };

// One case load: the summary decides which review view to read.
async function fetchCase(id: string): Promise<CaseData> {
  const [who, summary] = await Promise.all([
    opsApi.me(), opsApi.application(id),
  ]);
  if (!who.ok) return { error: who.message };
  if (!summary.ok) {
    return {
      error: summary.status === 404
        ? 'Application not found, or not assigned to you.'
        : summary.message,
    };
  }
  const app = summary.data;
  let review: CredentialReviewView | null = null;
  let intake: IntakeView | null = null;
  if (app.stage === 'credentials') {
    const r = await opsApi.review(id);
    if (!r.ok) return { error: r.message };
    review = r.data;
  } else {
    const r = await opsApi.intake(id);
    if (!r.ok) return { error: r.message };
    intake = r.data;
  }
  let recon: ReconsiderationView | null = null;
  if (who.data.isAdmin && app.status === 'rejected'
      && app.stage === 'credentials') {
    const r = await opsApi.reconsideration(id);
    if (r.ok) recon = r.data;
  }
  return { me: who.data, app, review, intake, recon };
}

export default function CandidateProfilePage(
  { params }: { params: Promise<{ id: string }> },
) {
  const router = useRouter();
  const { id } = use(params);

  const [me, setMe] = useState<OpsSessionView | null>(null);
  const [app, setApp] = useState<ApplicationSummary | null>(null);
  const [review, setReview] = useState<CredentialReviewView | null>(null);
  const [intake, setIntake] = useState<IntakeView | null>(null);
  const [recon, setRecon] = useState<ReconsiderationView | null>(null);
  const [reviewers, setReviewers] = useState<ReviewerOption[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showToast, setShowToast] = useState<string | null>(null);

  const [activeDoc, setActiveDoc] = useState<string | null>(null);
  const [workerReason, setWorkerReason] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [issuedOn, setIssuedOn] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [assignee, setAssignee] = useState('');
  const [accessReason, setAccessReason] = useState('');
  const [rejectCode, setRejectCode] =
    useState<RejectReasonCode>('eligibility_not_met');
  const [rejectReason, setRejectReason] = useState('');
  const [rejectNote, setRejectNote] = useState('');
  const [reconReason, setReconReason] = useState('');

  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const triggerToast = (msg: string) => {
    clearTimeout(toastTimer.current);
    setShowToast(msg);
    toastTimer.current = setTimeout(() => setShowToast(null), 3500);
  };

  const apply = useCallback((c: CaseData) => {
    if ('error' in c) return setLoadError(c.error);
    setMe(c.me);
    setApp(c.app);
    setReview(c.review);
    setIntake(c.intake);
    setRecon(c.recon);
    setActiveDoc((cur) => cur
      ?? c.review?.items[0]?.requirementId
      ?? c.intake?.checklist[0]?.id ?? null);
    setLoadError(null);
  }, []);

  const load = useCallback(
    async () => apply(await fetchCase(id)), [apply, id]);

  useEffect(() => {
    let live = true;
    fetchCase(id).then((c) => { if (live) apply(c); });
    return () => { live = false; };
  }, [apply, id]);

  // Reviewer names for assignment (ops admins only).
  const isAdmin = !!me?.isAdmin;
  useEffect(() => {
    if (!isAdmin) return;
    let live = true;
    opsApi.reviewers().then((r) => {
      if (live && r.ok) setReviewers(r.data);
    });
    return () => { live = false; };
  }, [isAdmin]);

  // Runs one server action, reports the outcome and reloads the case.
  // A version conflict means someone else acted first.
  async function act<T>(
    run: () => Promise<ApiResult<T>>, done: string,
  ): Promise<boolean> {
    setBusy(true);
    const r = await run();
    setBusy(false);
    if (r.ok) {
      triggerToast(done);
    } else if (r.code === 'version_mismatch') {
      triggerToast('Someone else changed this case. Showing the latest.');
    } else {
      triggerToast(r.message);
    }
    await load();
    return r.ok;
  }

  const clearDecision = () => {
    setWorkerReason('');
    setInternalNote('');
    setIssuedOn('');
    setExpiresOn('');
  };

  const items = review?.items ?? [];
  const item: ReviewItem | undefined =
    items.find((i) => i.requirementId === activeDoc);
  const checklistItem = intake?.checklist.find((c) => c.id === activeDoc);
  const stage = app?.stage ?? 'credentials';
  const actions: string[] =
    review?.allowedActions ?? intake?.allowedActions ?? [];
  const caseInfo = review?.case;
  const worker = review?.worker ?? intake?.worker ?? null;

  async function decideCredential(decision: CredentialDecision) {
    if (!item?.currentFile || item.credentialVersion === null) return;
    const ok = await act(() => opsApi.decideCredential(
      id, item.requirementId, {
        expectedVersion: item.credentialVersion!,
        fileId: item.currentFile!.id,
        decision,
        workerReason: decision === 'verify' ? null : workerReason,
        internalNote: internalNote || null,
        ...(decision === 'verify' ? {
          documentIssuedOn: issuedOn || null,
          documentExpiresOn: expiresOn || null,
        } : {}),
      },
    ), `${item.label}: ${decision.replace('_', ' ')} recorded.`);
    if (ok) clearDecision();
  }

  async function decideIntake(decision: 'approve' | 'reject' |
    'request_info') {
    if (!app) return;
    const ok = await act(() => opsApi.decideIntake(id, {
      expectedVersion: app.version,
      decision,
      workerReason: decision === 'approve' ? null : workerReason,
      internalNote: internalNote || null,
    }), `Intake decision recorded: ${decision.replace('_', ' ')}.`);
    if (ok) clearDecision();
  }

  async function openFile() {
    if (!item?.currentFile) return;
    setBusy(true);
    const r = await opsApi.fileUrl(item.currentFile.id);
    setBusy(false);
    if (!r.ok) return triggerToast(r.message);
    // Short-lived attachment link; the open is already audited.
    window.open(r.data.url, '_blank', 'noopener,noreferrer');
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#060b19] text-white p-8">
        <button
          type="button"
          onClick={() => router.push('/dashboard/ops')}
          className="text-slate-400 hover:text-white text-xs font-semibold
            flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-cyan-400" />
          Back to Triage Queue
        </button>
        <p className="pt-8 text-sm text-slate-300">{loadError}</p>
      </div>
    );
  }

  const canDecideItem = stage === 'credentials'
    ? !!item?.canDecide
    : actions.includes('decide');
  const docName = stage === 'credentials'
    ? item?.label : checklistItem?.label;

  return (
    <div className="min-h-screen bg-[#060b19] text-white font-sans p-6 md:p-8 relative overflow-hidden">

      {/* High-Contrast Toast Notification */}
      {showToast && (
        <div role="status" className="fixed top-6 right-6 z-50 bg-purple-950 border border-purple-500 text-purple-200 px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-2 text-xs font-semibold animate-fade-in">
          <ShieldCheck className="w-4 h-4 text-purple-400 shrink-0" />
          <span>{showToast}</span>
        </div>
      )}

      {/* TOP NAVIGATION */}
      <div className="max-w-7xl mx-auto flex justify-between items-center pb-6 border-b border-white/10">
        <button
          type="button"
          onClick={() => router.push('/dashboard/ops')}
          className="text-slate-400 hover:text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer group"
        >
          <ArrowLeft className="w-4 h-4 text-cyan-400 group-hover:-translate-x-1 transition-transform" />
          Back to Triage Queue
        </button>

        <span className="text-xs font-bold uppercase tracking-wider text-purple-400 bg-purple-500/10 px-3 py-1 rounded-full border border-purple-500/20 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" /> Candidate ID: {app?.publicRef ?? '...'}
        </span>
      </div>

      {/* 66/33 SPLIT-PANE AUDIT WORKSPACE */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6">

        {/* LEFT PANE (66% WIDTH): DOCUMENT PREVIEWER */}
        <div className="lg:col-span-8 bg-slate-900/80 border border-white/10 rounded-3xl p-6 space-y-4 backdrop-blur-md flex flex-col justify-between min-h-[500px]">
          <div className="space-y-2 border-b border-white/10 pb-4 flex justify-between items-center">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 bg-cyan-500/10 px-2.5 py-0.5 rounded-full border border-cyan-500/20">
                Document Inspection
              </span>
              <h2 className="text-lg font-bold text-white pt-1">{docName ?? 'Select a document'}</h2>
            </div>
            <span className="text-xs font-mono text-slate-400">
              {item?.currentFile
                ? `${scanLabel(item.currentFile.scanState)} • v${item.currentFile.versionNo}`
                : stageLabel(stage)}
            </span>
          </div>

          {/* FILE ACCESS */}
          <div className="flex-1 bg-[#0b1329] border border-white/10 rounded-2xl p-8 flex flex-col items-center justify-center space-y-3 text-center">
            <FileText className="w-16 h-16 text-cyan-400 opacity-80" />
            {stage === 'credentials' && item && (
              <>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">
                    {item.currentFile?.originalName ?? 'No file uploaded'}
                  </p>
                  <p className="text-xs text-slate-400 font-mono">
                    {item.isRequired ? 'Required' : 'Optional'} • Level {item.level}
                    {item.validityMonths ? ` • valid ${item.validityMonths} months from issue` : ''}
                  </p>
                </div>
                <span className={pill(outcomeTone(item.reviewOutcome))}>
                  {outcomeLabel(item.reviewOutcome)}
                  {item.expiresAt ? ` until ${new Date(item.expiresAt).toLocaleDateString()}` : ''}
                </span>
                {item.canOpenFile && (
                  <button type="button" disabled={busy} onClick={openFile}
                    className={`${btnPlain} px-5 flex items-center gap-2`}>
                    <Eye className="w-3.5 h-3.5" /> Download File (60 s link)
                  </button>
                )}
                {!item.canOpenFile && item.currentFile && (
                  <p className="text-xs text-slate-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    {item.currentFile.scanState !== 'clean'
                      ? 'Opens after a clean malware scan.'
                      : 'Ask for case access to open this file.'}
                  </p>
                )}
                {review?.fileAccessUntil && (
                  <p className="text-[11px] text-purple-300">
                    Case access granted until {when(review.fileAccessUntil)}.
                  </p>
                )}
              </>
            )}
            {stage === 'intake' && checklistItem && (
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">{checklistItem.label}</p>
                <p className="text-xs text-slate-400 font-mono">
                  Intake upload: {checklistItem.status.replace('_', ' ')}
                </p>
                {checklistItem.hint && (
                  <p className="text-xs text-slate-500">{checklistItem.hint}</p>
                )}
              </div>
            )}
          </div>

          {/* ESCALATION ACCESS (ops admin, D-09) */}
          {actions.includes('request_file_access') && (
            <div className="space-y-2 border-t border-white/10 pt-4">
              <label htmlFor="access-reason" className={label}>
                Reason for case file access (logged, 60 minutes)
              </label>
              <textarea id="access-reason" rows={2} className={field}
                value={accessReason}
                onChange={(e) => setAccessReason(e.target.value)}
                placeholder="e.g. Escalation: issuer could not confirm the licence." />
              <button type="button" className={`${btnPlain} w-full`}
                disabled={busy || accessReason.trim().length < 10}
                onClick={async () => {
                  if (await act(
                    () => opsApi.requestFileAccess(id, accessReason),
                    'Case file access granted for 60 minutes.',
                  )) setAccessReason('');
                }}>
                Request Case Access
              </button>
            </div>
          )}

          {/* DECISION HISTORY */}
          {item && item.decisions.length > 0 && (
            <div className="space-y-2 border-t border-white/10 pt-4 text-left">
              <h4 className={heading}>Decision History</h4>
              {item.decisions.map((d) => (
                <div key={d.id} className="p-3 rounded-2xl bg-white/5 border border-white/10 text-xs space-y-1">
                  <p className="text-slate-200 font-semibold">
                    {d.decision.replace('_', ' ')} • {when(d.decidedAt)}
                  </p>
                  {d.workerReason && (
                    <p className="text-slate-300">Worker sees: {d.workerReason}</p>
                  )}
                  {d.internalNote && (
                    <p className="text-purple-300">Internal: {d.internalNote}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="text-center text-[11px] text-slate-500">
            Every file open is logged. Links expire after 60 seconds.
          </div>
        </div>

        {/* RIGHT PANE (33% WIDTH): CANDIDATE DOSSIER & AUDIT CONTROLS */}
        <div className="lg:col-span-4 space-y-6">

          {/* Candidate Dossier Header */}
          <div className={card}>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">
                {worker
                  ? [worker.firstName, worker.middleName, worker.lastName]
                    .filter(Boolean).join(' ')
                  : 'Loading...'}
              </h3>
              <p className="text-xs text-purple-300 font-semibold">
                {app ? `${professionLabel(app.profession)} • ${destinationLabel(app.destination)} Path` : ''}
              </p>
            </div>

            {worker && (
              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2 text-xs">
                <p className="text-slate-300 flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> Born {worker.dateOfBirth}
                </p>
                <p className="text-slate-300 flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> {worker.nationality}
                </p>
              </div>
            )}

            <div className="flex justify-between items-center text-xs pt-1 border-t border-white/10">
              <span className="text-slate-400">Current Status:</span>
              {app && (
                <span className={pill(statusTone(app.status))}>
                  {stageLabel(app.stage)} • {statusLabel(app.status)}
                </span>
              )}
            </div>
            {caseInfo && (
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Case:</span>
                <span className="text-slate-300">
                  {caseInfo.status.replaceAll('_', ' ')} •{' '}
                  {!caseInfo.assigneeId ? 'unassigned'
                    : caseInfo.assigneeId === me?.userId ? 'assigned to you'
                      : reviewers.find((r) => r.userId === caseInfo.assigneeId)
                        ?.displayName ?? 'assigned'}
                </span>
              </div>
            )}
          </div>

          {/* Case Controls: assign (ops admin) and start review */}
          {(actions.includes('assign') || actions.includes('start_review')) && (
            <div className={card}>
              <h4 className={heading}>Case Controls</h4>
              {actions.includes('assign') && (
                <div className="space-y-2">
                  <label htmlFor="assignee" className={label}>
                    Assign reviewer
                  </label>
                  <select id="assignee" className={field} value={assignee}
                    onChange={(e) => setAssignee(e.target.value)}>
                    <option value="">Choose a reviewer</option>
                    {reviewers.map((r) => (
                      <option key={r.userId} value={r.userId}>
                        {r.displayName || r.userId}
                      </option>
                    ))}
                  </select>
                  <button type="button" className={`${btnPlain} w-full`}
                    disabled={busy || !assignee}
                    onClick={() => act(
                      () => opsApi.assign(stage, id, assignee),
                      'Reviewer assigned.',
                    )}>
                    Assign
                  </button>
                </div>
              )}
              {actions.includes('start_review') && app && (
                <button type="button" className={`${btnMid} w-full`}
                  disabled={busy}
                  onClick={() => act(
                    () => opsApi.startReview(stage, id, app.version),
                    'Review started.',
                  )}>
                  Start Review
                </button>
              )}
            </div>
          )}

          {/* Document Checklist Selection */}
          <div className={card}>
            <h4 className={heading}>Submitted Credentials Deck</h4>
            <div className="space-y-2">
              {stage === 'credentials' && items.map((doc) => (
                <button
                  key={doc.requirementId}
                  type="button"
                  onClick={() => setActiveDoc(doc.requirementId)}
                  className={`w-full p-3 rounded-2xl border text-left text-xs transition-all cursor-pointer flex items-center justify-between ${
                    activeDoc === doc.requirementId
                      ? 'bg-purple-600/20 border-purple-500 text-purple-200 font-bold'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <span className="truncate max-w-[180px]">
                    {doc.label}
                    <span className="block text-[10px] font-normal text-slate-400">
                      {outcomeLabel(doc.reviewOutcome)}
                    </span>
                  </span>
                  <Eye className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                </button>
              ))}
              {stage === 'intake' && intake?.checklist.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setActiveDoc(doc.id)}
                  className={`w-full p-3 rounded-2xl border text-left text-xs transition-all cursor-pointer flex items-center justify-between ${
                    activeDoc === doc.id
                      ? 'bg-purple-600/20 border-purple-500 text-purple-200 font-bold'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <span className="truncate max-w-[180px]">{doc.label}</span>
                  <Eye className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Audit Decision: worker-facing reason and internal note */}
          <div className={card}>
            <h4 className={heading}>Audit Decision & Comments</h4>

            {!canDecideItem ? (
              <p className="text-xs text-slate-400">
                {actions.includes('start_review')
                  ? 'Start the review to record decisions.'
                  : stage === 'credentials' && item?.reviewOutcome !== 'pending_review'
                    ? 'This item has no pending decision.'
                    : 'Decisions are open to the assigned reviewer during review.'}
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="worker-reason" className={label}>
                    Reason Shown to Worker
                  </label>
                  <textarea id="worker-reason" rows={3} className={field}
                    placeholder="Required unless approving (e.g. Upload the full bio page)."
                    value={workerReason}
                    onChange={(e) => setWorkerReason(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="internal-note" className={label}>
                    Internal Note (ops only)
                  </label>
                  <textarea id="internal-note" rows={2} className={field}
                    placeholder="Never shown to the worker."
                    value={internalNote}
                    onChange={(e) => setInternalNote(e.target.value)} />
                </div>

                {stage === 'credentials' ? (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label htmlFor="issued-on" className={label}>
                          Issued On{item?.validityMonths ? ' *' : ''}
                        </label>
                        <input id="issued-on" type="date" className={field}
                          value={issuedOn}
                          onChange={(e) => setIssuedOn(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="expires-on" className={label}>
                          Printed Expiry
                        </label>
                        <input id="expires-on" type="date" className={field}
                          value={expiresOn}
                          onChange={(e) => setExpiresOn(e.target.value)} />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3 pt-1">
                      <button type="button" className={btnBad}
                        disabled={busy || !workerReason.trim()}
                        onClick={() => decideCredential('reject')}>
                        Reject
                      </button>
                      <button type="button" className={btnMid}
                        disabled={busy || !workerReason.trim()}
                        onClick={() => decideCredential('request_resubmission')}>
                        Resubmit
                      </button>
                      <button type="button" className={btnGood}
                        disabled={busy}
                        onClick={() => decideCredential('verify')}>
                        Verify
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="grid grid-cols-3 gap-3 pt-1">
                    <button type="button" className={btnBad}
                      disabled={busy || !workerReason.trim()}
                      onClick={() => decideIntake('reject')}>
                      Reject
                    </button>
                    <button type="button" className={btnMid}
                      disabled={busy || !workerReason.trim()}
                      onClick={() => decideIntake('request_info')}>
                      Ask Info
                    </button>
                    <button type="button" className={btnGood}
                      disabled={busy}
                      onClick={() => decideIntake('approve')}>
                      Approve
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Whole-application rejection (ops admin, D-06) */}
          {actions.includes('reject_application') && app && (
            <div className={card}>
              <h4 className={heading}>Reject Whole Application</h4>
              <p className="text-[11px] text-slate-400">
                Only for a documented case-level reason. The worker can ask
                for reconsideration within 30 days.
              </p>
              <select className={field} value={rejectCode}
                aria-label="Reason code"
                onChange={(e) =>
                  setRejectCode(e.target.value as RejectReasonCode)}>
                {REJECT_REASON_CODES.map((c) => (
                  <option key={c} value={c}>{REASON_CODE_LABELS[c]}</option>
                ))}
              </select>
              <textarea rows={2} className={field} value={rejectReason}
                aria-label="Reason shown to worker"
                placeholder="Reason shown to the worker."
                onChange={(e) => setRejectReason(e.target.value)} />
              <textarea rows={2} className={field} value={rejectNote}
                aria-label="Internal note"
                placeholder="Internal note (ops only)."
                onChange={(e) => setRejectNote(e.target.value)} />
              <button type="button" className={`${btnBad} w-full`}
                disabled={busy || !rejectReason.trim()}
                onClick={async () => {
                  if (await act(() => opsApi.rejectApplication(id, {
                    expectedVersion: app.version,
                    reasonCode: rejectCode,
                    workerReason: rejectReason,
                    internalNote: rejectNote || null,
                  }), 'Application rejected. The worker was notified.')) {
                    setRejectReason('');
                    setRejectNote('');
                  }
                }}>
                Reject Application
              </button>
            </div>
          )}

          {/* Reconsideration (ops admin, D-06) */}
          {recon?.rejection && (
            <div className={card}>
              <h4 className={heading}>Reconsideration</h4>
              <p className="text-xs text-slate-300">
                Rejected {when(recon.rejection.decidedAt)}:{' '}
                {REASON_CODE_LABELS[recon.rejection.reasonCode]}.
              </p>
              {!recon.request && (
                <p className="text-xs text-slate-400">
                  No request yet. The worker can ask until{' '}
                  {when(recon.rejection.requestBy)}.
                </p>
              )}
              {recon.request && (
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-xs space-y-1">
                  <p className="text-slate-200 font-semibold">
                    {recon.request.status} • {when(recon.request.requestedAt)}
                  </p>
                  <p className="text-slate-300">{recon.request.message}</p>
                  {recon.request.outcomeReason && (
                    <p className="text-slate-400">
                      Answer: {recon.request.outcomeReason}
                    </p>
                  )}
                </div>
              )}
              {recon.request?.status === 'open' && (
                <>
                  <textarea rows={2} className={field} value={reconReason}
                    aria-label="Answer shown to worker"
                    placeholder="Answer shown to the worker."
                    onChange={(e) => setReconReason(e.target.value)} />
                  <div className="grid grid-cols-2 gap-3">
                    {(['upheld', 'reopened'] as const).map((outcome) => (
                      <button key={outcome} type="button"
                        className={outcome === 'upheld' ? btnBad : btnGood}
                        disabled={busy || !reconReason.trim()}
                        onClick={async () => {
                          const req = recon.request!;
                          if (await act(() => opsApi.decideReconsideration(
                            req.id, {
                              expectedVersion: req.version,
                              outcome,
                              reason: reconReason,
                            },
                          ), outcome === 'upheld'
                            ? 'Rejection upheld.'
                            : 'Review reopened.')) setReconReason('');
                        }}>
                        {outcome === 'upheld' ? 'Uphold' : 'Reopen Review'}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
