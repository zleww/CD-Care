'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { 
  ChevronLeft, CheckCircle, AlertCircle, MessageSquare, 
  FileText, User, Mail, Phone, ShieldCheck, Check, Clock 
} from 'lucide-react';

export default function CandidateProfileClient({ id }: { id: string }) {
  const router = useRouter();
  
  const [candidate, setCandidate] = useState({ 
    id: id, 
    name: 'Jane Marie Doe', 
    role: 'Registered Nurse', 
    status: 'Pending', 
    email: 'jane.doe@email.com',
    phone: '+63 917 123 4567',
    submittedDate: '2026-06-25'
  });

  const [adminComment, setAdminComment] = useState('');
  const [activeDoc, setActiveDoc] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const documentList = ['Passport', 'Diploma', 'Transcript of Records', 'PRC License', 'Certificate of Employment'];

  const handleAuditAction = (action: 'Approved' | 'Flagged') => {
    setCandidate(prev => ({ ...prev, status: action }));
    setAdminComment(''); // Clears the comment field
    setFeedback(`Decision: ${action} - Comment sent to worker.`);
    setTimeout(() => setFeedback(null), 3000);
  };

  return (
    <div className="min-h-screen bg-[#060b19] text-white p-8 font-sans">
      <button onClick={() => router.back()} className="flex items-center text-slate-400 hover:text-cyan-400 mb-8 transition-colors">
        <ChevronLeft className="w-5 h-5 mr-1" /> Back to Database
      </button>

      {/* Opaque, High-Contrast Toast */}
      {feedback && (
        <div className="fixed top-8 right-8 bg-emerald-950 border border-emerald-500 text-emerald-100 px-6 py-4 rounded-2xl flex items-center gap-3 shadow-2xl z-50">
          <Check className="w-5 h-5 text-emerald-400" /> 
          <span className="font-semibold">{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-12 gap-8">
        <div className="col-span-8 space-y-6">
          <div className="glass-panel p-8 rounded-3xl border border-white/10">
            <div className="flex justify-between items-start">
              <div>
                <h1 className="text-4xl font-bold">{candidate.name}</h1>
                <div className="mt-4 grid grid-cols-2 gap-y-2 gap-x-8">
                  <p className="text-slate-400 flex items-center gap-2 text-sm"><User className="w-4 h-4 text-cyan-500"/> ID: {candidate.id}</p>
                  <p className="text-slate-400 flex items-center gap-2 text-sm"><ShieldCheck className="w-4 h-4 text-cyan-500"/> Role: {candidate.role}</p>
                  <p className="text-slate-400 flex items-center gap-2 text-sm"><Mail className="w-4 h-4 text-cyan-500"/> {candidate.email}</p>
                  <p className="text-slate-400 flex items-center gap-2 text-sm"><Phone className="w-4 h-4 text-cyan-500"/> {candidate.phone}</p>
                </div>
              </div>
              <div className={`px-4 py-2 rounded-full text-xs font-bold border flex items-center gap-2 ${
                candidate.status === 'Flagged' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' : 
                candidate.status === 'Approved' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-slate-500/10 text-slate-400 border-slate-500/20'
              }`}>
                {candidate.status === 'Flagged' ? <AlertCircle className="w-4 h-4" /> : 
                 candidate.status === 'Approved' ? <CheckCircle className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                {candidate.status}
              </div>
            </div>
          </div>

          <div className="glass-panel p-8 rounded-3xl border border-white/5 min-h-[500px] flex flex-col">
            <h3 className="font-bold mb-6 flex items-center gap-2 text-cyan-400">
              <FileText className="w-5 h-5" /> {activeDoc ? `Viewing: ${activeDoc}` : 'Select a document'}
            </h3>
            <div className="flex-1 bg-black/30 rounded-2xl flex items-center justify-center border border-dashed border-white/10">
              {activeDoc ? (
                <p className="text-slate-300 italic">Displaying contents of: {activeDoc}</p>
              ) : (
                <p className="text-slate-600">Select a document from the checklist.</p>
              )}
            </div>
          </div>
        </div>

        <div className="col-span-4 space-y-6">
          <div className="glass-panel p-6 rounded-3xl border border-white/5">
            <p className="text-[10px] text-slate-500 uppercase tracking-widest mb-4">Credentials Checklist</p>
            <div className="space-y-3">
              {documentList.map((doc) => (
                <div key={doc} className="flex justify-between items-center p-3 bg-white/5 rounded-xl border border-white/5">
                  <span className="text-sm text-slate-300">{doc}</span>
                  <button onClick={() => setActiveDoc(doc)} className="text-[10px] bg-white/10 hover:bg-cyan-600/20 px-3 py-1 rounded-lg transition-all">View</button>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel p-6 rounded-3xl border border-white/5">
            <h3 className="font-bold flex items-center gap-2 mb-4"><MessageSquare className="w-4 h-4 text-cyan-400" /> Admin Audit</h3>
            <textarea 
              className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-sm focus:outline-none focus:border-cyan-500/50"
              placeholder="Enter rejection reason or approval notes..."
              value={adminComment}
              onChange={(e) => setAdminComment(e.target.value)}
              rows={4}
            />
            <div className="grid grid-cols-2 gap-3 mt-4">
              <button 
                onClick={() => handleAuditAction('Approved')}
                className="bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 py-2 rounded-xl text-xs font-bold hover:bg-emerald-600 hover:text-white transition-all"
              >
                Approve
              </button>
              <button 
                onClick={() => handleAuditAction('Flagged')}
                className="bg-rose-600/20 text-rose-400 border border-rose-500/30 py-2 rounded-xl text-xs font-bold hover:bg-rose-600 hover:text-white transition-all"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}