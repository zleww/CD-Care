'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter, usePathname } from 'next/navigation';
import { signOut } from '@/lib/auth-client';
import { loadQueues, type QueueRow } from '@/lib/ops-client';
import {
  ageLabel,
  destinationLabel,
  professionLabel,
  stageLabel,
  statusLabel,
  statusTone,
} from '../ops-labels';
import { 
  Search, Filter, LayoutDashboard, Users, 
  LogOut, ChevronRight 
} from 'lucide-react';

export default function ApplicantsPage() {
  const router = useRouter();
  const pathname = usePathname();
  
  // Open review cases the caller may see (assigned ones for reviewers,
  // all for ops admins). The queue carries no personal data.
  const [applicants, setApplicants] = useState<QueueRow[]>([]);
  const [message, setMessage] = useState<string | null>(
    'Loading applicants...');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let live = true;
    loadQueues().then((r) => {
      if (!live) return;
      if (r.ok) {
        setApplicants(r.data);
        setMessage(null);
      } else {
        setMessage(r.message);
      }
    });
    return () => { live = false; };
  }, []);

  const term = search.toLowerCase();
  const shown = applicants.filter((a) =>
    a.publicRef.toLowerCase().includes(term)
    || professionLabel(a.profession).toLowerCase().includes(term)
    || destinationLabel(a.destination).toLowerCase().includes(term));

  return (
    <div className="flex min-h-screen bg-[#060b19] text-white p-6 gap-6">
      
      {/* Sidebar Navigation */}
      <aside className="w-64 glass-panel glow-border rounded-3xl p-8 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3 mb-10 pl-2">
            <Image src="/logo.png" alt="Logo" width={32} height={32} />
            <span className="font-bold text-lg bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">CDCare Workspace</span>
          </div>
          <nav className="space-y-4">
            <a 
              onClick={() => router.push('/dashboard/ops')} 
              className={`flex items-center gap-4 px-4 py-3 rounded-xl cursor-pointer transition-all ${
                pathname === '/dashboard/ops' ? 'bg-white/5 border border-white/5 text-cyan-400 shadow-inner' : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <LayoutDashboard className="w-5 h-5" /> Dashboard
            </a>
            <a 
              onClick={() => router.push('/dashboard/ops/applicants')}
              className={`flex items-center gap-4 px-4 py-3 rounded-xl cursor-pointer transition-all ${
                pathname === '/dashboard/ops/applicants' ? 'bg-white/5 border border-white/5 text-cyan-400 shadow-inner' : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Users className="w-5 h-5" /> Applicants
            </a>
          </nav>
        </div>
        <button onClick={async () => { await signOut(); router.replace('/'); }} className="flex items-center gap-3 px-4 text-slate-500 hover:text-rose-400 transition-colors">
          <LogOut className="w-5 h-5" /> Logout
        </button>
      </aside>

      {/* Main Table Area */}
      <main className="flex-1 space-y-8">
        <header className="glass-panel glow-border rounded-3xl p-8 flex justify-between items-center border-white/5">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">Applicant Database</h1>
            <p className="text-slate-500 text-sm mt-1">Applications with an open intake or credentials review.</p>
          </div>
          <div className="flex gap-3">
             <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-xs w-64 focus:outline-none focus:border-cyan-500/50"
                placeholder="Search by ID, role, country..."
              />
            </div>
            <button className="glass-panel border border-white/10 px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-white/10">
              <Filter className="w-4 h-4 inline mr-2" /> Filter
            </button>
          </div>
        </header>

        <div className="glass-panel rounded-3xl p-8 border border-white/5 scrollbar-thin overflow-y-auto">
          <table className="w-full text-left">
            <thead className="text-slate-500 text-[10px] uppercase">
              <tr>
                <th className="p-4">Application</th>
                <th className="p-4">Role</th>
                <th className="p-4">Country</th>
                <th className="p-4">Status</th>
                <th className="p-4">Last Updated</th>
                <th className="p-4 text-right">View Profile</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {(message || shown.length === 0) && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400">
                    {message ?? 'No open cases.'}
                  </td>
                </tr>
              )}
              {shown.map((a) => (
                <tr 
                  key={`${a.stage}-${a.applicationId}`}
                  onClick={() => router.push(`/dashboard/ops/applicants/${a.applicationId}`)}
                  className="border-t border-white/5 hover:bg-white/[0.03] transition-colors cursor-pointer group"
                >
                  <td className="p-4 font-medium">{a.publicRef} <span className="block text-[10px] text-slate-500">{stageLabel(a.stage)} review</span></td>
                  <td className="p-4 text-slate-300">{professionLabel(a.profession)}</td>
                  <td className="p-4 text-slate-300">{destinationLabel(a.destination)}</td>
                  <td className="p-4">
                     <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                       statusTone(a.status) === 'good' ? 'text-emerald-400 border-emerald-500/20 bg-emerald-500/10' : 
                       statusTone(a.status) === 'bad' ? 'text-rose-400 border-rose-500/20 bg-rose-500/10' : 
                       'text-cyan-400 border-cyan-500/20 bg-cyan-500/10'
                     }`}>{statusLabel(a.status)}</span>
                  </td>
                  <td className="p-4 text-slate-400">{ageLabel(a.reviewAgeHours)}</td>
                  <td className="p-4 text-right">
                    <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-cyan-400 transition-colors inline" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}