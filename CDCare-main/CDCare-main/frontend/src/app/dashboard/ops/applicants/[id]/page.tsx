'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { 
  ArrowLeft, ShieldCheck, CheckCircle2, AlertTriangle, 
  FileText, Mail, Phone, Lock, Eye
} from 'lucide-react';

interface DocumentItem {
  id: string;
  name: string;
  status: 'Uploaded' | 'Verified' | 'Rejected';
  fileName: string;
}

export default function CandidateProfilePage({ params }: { params: { id: string } }) {
  const router = useRouter();

  // Extract parameter ID safely
  const candidateId = params?.id || 'CD-94021';

  // Candidate Profile State
  const [candidateStatus, setCandidateStatus] = useState<'Under Review' | 'Verified' | 'Flagged'>('Under Review');
  const [activeDoc, setActiveDoc] = useState<string>('Valid Philippine Government Issued ID');
  const [adminComment, setAdminComment] = useState<string>('');
  const [showToast, setShowToast] = useState<string | null>(null);

  // Required Credentials Deck
  const [documents] = useState<DocumentItem[]>([
    { id: '1', name: 'Valid Philippine Government Issued ID', status: 'Uploaded', fileName: 'gov_id_ph.pdf' },
    { id: '2', name: 'NBI / Police Clearance', status: 'Uploaded', fileName: 'nbi_clearance_2026.pdf' },
    { id: '3', name: 'Valid International Passport (Bio Page)', status: 'Uploaded', fileName: 'passport_bio.pdf' },
    { id: '4', name: 'PRC License / Nursing Board Certificate', status: 'Uploaded', fileName: 'prc_license.pdf' },
    { id: '5', name: 'Certificate of Employment (COE Stack)', status: 'Uploaded', fileName: 'coe_stack_hospital.pdf' },
  ]);

  const triggerToast = (msg: string) => {
    setShowToast(msg);
    setTimeout(() => setShowToast(null), 3500);
  };

  const handleAuditAction = (decision: 'Verified' | 'Flagged') => {
    setCandidateStatus(decision);

    if (decision === 'Flagged' && adminComment) {
      triggerToast(`Candidate flagged. Audit comment logged: "${adminComment}"`);
    } else {
      triggerToast(`Candidate clearance updated to ${decision}.`);
    }

    setAdminComment('');
  };

  return (
    <div className="min-h-screen bg-[#060b19] text-white font-sans p-6 md:p-8 relative overflow-hidden select-none">
      
      {/* High-Contrast Toast Notification */}
      {showToast && (
        <div className="fixed top-6 right-6 z-50 bg-purple-950 border border-purple-500 text-purple-200 px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-2 text-xs font-semibold animate-fade-in">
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
          <ShieldCheck className="w-3.5 h-3.5" /> Candidate ID: {candidateId}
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
              <h2 className="text-lg font-bold text-white pt-1">{activeDoc}</h2>
            </div>
            <span className="text-xs font-mono text-slate-400">PDF Preview Active</span>
          </div>

          {/* SIMULATED FILE VIEWER */}
          <div className="flex-1 bg-[#0b1329] border border-white/10 rounded-2xl p-8 flex flex-col items-center justify-center space-y-3 text-center">
            <FileText className="w-16 h-16 text-cyan-400 opacity-80 animate-pulse" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-white">{activeDoc}</p>
              <p className="text-xs text-slate-400 font-mono">Status: Verified encrypted payload scan</p>
            </div>
            <span className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full font-bold">
              100% Legible • Non-expired Registration
            </span>
          </div>

          <div className="text-center text-[11px] text-slate-500">
            Document viewer locked to CDCare Operations Inspector Session.
          </div>
        </div>

        {/* RIGHT PANE (33% WIDTH): CANDIDATE DOSSIER & AUDIT CONTROLS */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Candidate Dossier Header */}
          <div className="p-6 rounded-3xl bg-slate-900/80 border border-white/10 space-y-4 backdrop-blur-md">
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">Jane Marie Doe</h3>
              <p className="text-xs text-purple-300 font-semibold">Registered Nurse (BSN) • Germany Path</p>
            </div>

            {/* Worker Contact Details */}
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2 text-xs">
              <p className="text-slate-300 flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> jane.doe@candidate.com
              </p>
              <p className="text-slate-300 flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> +63 917 123 4567
              </p>
            </div>

            <div className="flex justify-between items-center text-xs pt-1 border-t border-white/10">
              <span className="text-slate-400">Current Status:</span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                candidateStatus === 'Verified'
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  : candidateStatus === 'Flagged'
                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                  : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
              }`}>
                {candidateStatus}
              </span>
            </div>
          </div>

          {/* Document Checklist Selection */}
          <div className="p-6 rounded-3xl bg-slate-900/80 border border-white/10 space-y-3 backdrop-blur-md">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">Submitted Credentials Deck</h4>
            <div className="space-y-2">
              {documents.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setActiveDoc(doc.name)}
                  className={`w-full p-3 rounded-2xl border text-left text-xs transition-all cursor-pointer flex items-center justify-between ${
                    activeDoc === doc.name
                      ? 'bg-purple-600/20 border-purple-500 text-purple-200 font-bold'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <span className="truncate max-w-[180px]">{doc.name}</span>
                  <Eye className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Rejection Comment Logger */}
          <div className="p-6 rounded-3xl bg-slate-900/80 border border-white/10 space-y-4 backdrop-blur-md">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">Audit Decision & Comments</h4>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Rejection Comment / Audit Reason
              </label>
              <textarea
                rows={3}
                placeholder="Log explicit rejection notes (e.g. License scan image blurry)..."
                value={adminComment}
                onChange={(e) => setAdminComment(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-2xl p-3 text-xs text-white focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleAuditAction('Flagged')}
                className="py-3 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 text-xs font-bold transition-all cursor-pointer"
              >
                Flag / Reject
              </button>
              <button
                type="button"
                onClick={() => handleAuditAction('Verified')}
                className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
              >
                Approve Candidate
              </button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}