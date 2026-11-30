'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { signOut } from '@/lib/auth-client';
import type { OpsSessionView } from '@/lib/contracts/ops';
import { loadQueues, opsApi, type QueueRow } from '@/lib/ops-client';
import {
  ageLabel,
  destinationLabel,
  professionLabel,
  stageLabel,
  statusLabel,
  statusTone,
} from './ops-labels';
import { 
  Users, ShieldCheck, Clock, CheckCircle2, AlertTriangle, 
  Search, Lock, Building2, UserCheck, UserX, Mail, RefreshCw, LogOut, ArrowRight, X, Shield
} from 'lucide-react';
import {
  useLocalStorageItem,
  parseStoredArray,
} from '@/lib/useLocalStorageItem';

interface HealthcareInquiry {
  id: string;
  candidateCode: string;
  facilityName: string;
  notes: string;
  date: string;
}

interface SystemUser {
  id: string;
  name: string;
  email: string;
  role: 'Super Admin' | 'Standard Admin' | 'Worker' | 'Healthcare Partner';
  clearance: 'Granted' | 'Revoked';
}

// Sample accounts for the user management tab. Staff management has no
// backend yet; this tab is still prototype data (ops admins only).
const INITIAL_SYSTEM_USERS: SystemUser[] = [
  { id: 'USR-101', name: 'Elena Rostova', email: 'elena@cdcare.com', role: 'Super Admin', clearance: 'Granted' },
  { id: 'USR-102', name: 'Marcus Vance', email: 'marcus@cdcare.com', role: 'Standard Admin', clearance: 'Granted' },
  { id: 'USR-103', name: 'Anna Reyes', email: 'anna@cdcare.com', role: 'Standard Admin', clearance: 'Revoked' },
  { id: 'USR-104', name: 'Jane Marie Doe', email: 'jane.doe@candidate.com', role: 'Worker', clearance: 'Granted' },
  { id: 'USR-105', name: 'St. Jude General Hospital', email: 'recruitment@stjude.org', role: 'Healthcare Partner', clearance: 'Granted' },
];

export default function OpsDashboardPage() {
  const router = useRouter();

  // Access tier comes from the server (ops admin or reviewer); the
  // browser cannot switch it.
  const [me, setMe] = useState<OpsSessionView | null>(null);
  const currentUserRole: 'Super Admin' | 'Standard Admin' =
    me?.isAdmin ? 'Super Admin' : 'Standard Admin';
  const [activeTab, setActiveTab] = useState<'triage' | 'healthcare_log' | 'user_management'>('triage');

  // Dashboard Data States
  const [candidates, setCandidates] = useState<QueueRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [usersList, setUsersList] = useState<SystemUser[]>(INITIAL_SYSTEM_USERS);
  const [searchTerm, setSearchTerm] = useState('');
  const [userSearchTerm, setUserSearchTerm] = useState('');

  // Selected Candidate Drawer State
  const [selectedCandidate, setSelectedCandidate] =
    useState<QueueRow | null>(null);
  const [showToast, setShowToast] = useState<string | null>(null);

  // Read Healthcare Inquiries from Local Storage
  const savedInquiries = useLocalStorageItem('cdcare_ops_inquiries');
  const inquiries = useMemo(() => {
    const parsed = parseStoredArray<HealthcareInquiry>(
      savedInquiries,
      'healthcare inquiries',
    );
    return parsed ?? [];
  }, [savedInquiries]);

  // Live review queues: assigned cases for reviewers, all for admins.
  useEffect(() => {
    let live = true;
    Promise.all([opsApi.me(), loadQueues()]).then(([who, queues]) => {
      if (!live) return;
      if (who.ok) setMe(who.data);
      if (queues.ok) setCandidates(queues.data);
      else setLoadError(queues.message);
      setLoading(false);
    });
    return () => { live = false; };
  }, []);

  const triggerToast = (msg: string) => {
    setShowToast(msg);
    setTimeout(() => setShowToast(null), 3000);
  };

  // SUPER ADMIN FEATURE 1: Change User Role Assignment
  const handleRoleChange = (userId: string, newRole: SystemUser['role']) => {
    setUsersList((prev) =>
      prev.map((user) => {
        if (user.id === userId) {
          triggerToast(`Updated ${user.name}'s role to ${newRole}.`);
          return { ...user, role: newRole };
        }
        return user;
      })
    );
  };

  // SUPER ADMIN FEATURE 2: Toggle Clearance Access (Granted / Revoked)
  const handleToggleClearance = (userId: string) => {
    setUsersList((prev) =>
      prev.map((user) => {
        if (user.id === userId) {
          const nextClearance = user.clearance === 'Granted' ? 'Revoked' : 'Granted';
          triggerToast(`Clearance for ${user.name} changed to ${nextClearance}.`);
          return { ...user, clearance: nextClearance };
        }
        return user;
      })
    );
  };

  const term = searchTerm.toLowerCase();
  const filteredCandidates = candidates.filter(
    (c) =>
      c.publicRef.toLowerCase().includes(term) ||
      professionLabel(c.profession).toLowerCase().includes(term) ||
      destinationLabel(c.destination).toLowerCase().includes(term)
  );
  const assigneeLabel = (c: QueueRow) =>
    !c.assigneeId ? 'Unassigned'
      : c.assigneeId === me?.userId ? 'Assigned to you' : 'Assigned';

  const filteredUsers = usersList.filter(
    (u) =>
      u.name.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
      u.id.toLowerCase().includes(userSearchTerm.toLowerCase())
  );

  return (
    <div className="flex min-h-screen bg-[#060b19] text-white font-sans selection:bg-purple-500 selection:text-white relative overflow-hidden">
      
      {/* Toast Feedback Notification */}
      {showToast && (
        <div className="fixed top-6 right-6 z-50 bg-purple-950/90 border border-purple-500/40 text-purple-200 px-5 py-3 rounded-2xl backdrop-blur-md shadow-2xl flex items-center gap-2 text-xs font-semibold animate-fade-in">
          <ShieldCheck className="w-4 h-4 text-purple-400 shrink-0" />
          <span>{showToast}</span>
        </div>
      )}

      {/* SIDEBAR NAVIGATION */}
      <aside className="w-64 bg-slate-950/80 border-r border-white/10 p-6 flex flex-col justify-between hidden md:flex shrink-0">
        <div className="space-y-8">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => router.push('/')}>
            <Image src="/logo.png" alt="CDCare Logo" width={32} height={32} className="object-contain" priority />
            <div>
              <span className="font-bold text-base text-white block">CDCare Ops</span>
              <span className="text-[10px] text-purple-400 font-semibold uppercase tracking-wider">Internal Command</span>
            </div>
          </div>

          <nav className="space-y-1.5 text-xs font-medium">
            <button
              onClick={() => setActiveTab('triage')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all cursor-pointer ${
                activeTab === 'triage'
                  ? 'bg-purple-600/20 border border-purple-500/40 text-purple-300 font-bold'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4" /> Candidate Triage
            </button>

            <button
              onClick={() => setActiveTab('healthcare_log')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all cursor-pointer ${
                activeTab === 'healthcare_log'
                  ? 'bg-purple-600/20 border border-purple-500/40 text-purple-300 font-bold'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Building2 className="w-4 h-4" /> Healthcare Contact Log
            </button>

            {/* SUPER ADMIN RESTRICTED MENU ITEM */}
            {currentUserRole === 'Super Admin' && (
              <button
                onClick={() => setActiveTab('user_management')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all cursor-pointer ${
                  activeTab === 'user_management'
                    ? 'bg-purple-600/20 border border-purple-500/40 text-purple-300 font-bold'
                    : 'text-slate-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-purple-400" /> User Role Management
              </button>
            )}
          </nav>
        </div>

        <button
          onClick={async () => { await signOut(); router.replace('/'); }}
          className="flex items-center gap-2 text-xs text-slate-500 hover:text-rose-400 transition-colors cursor-pointer pt-4 border-t border-white/10"
        >
          <LogOut className="w-4 h-4" /> Exit Console
        </button>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 p-6 md:p-10 space-y-8 overflow-y-auto relative z-10">

        {/* HEADER WITH SUPER ADMIN TIER TOGGLE */}
        <header className="p-6 rounded-3xl bg-slate-900/80 border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 backdrop-blur-md">
          <div>
            <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-purple-400" /> Operations Command Deck
            </h1>
            <p className="text-xs text-slate-400 mt-1">Stage 0 Intake Triage & Stage 1 Document Verification Workspace.</p>
          </div>

          {/* ACCESS ROLE TOGGLE SWITCH */}
          <div className="p-2 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-2 text-xs">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2">Access Tier:</span>
            <button
              type="button"
              disabled
              aria-pressed={currentUserRole === 'Super Admin'}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
                currentUserRole === 'Super Admin'
                  ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Ops Admin
            </button>
            <button
              type="button"
              disabled
              aria-pressed={currentUserRole === 'Standard Admin'}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
                currentUserRole === 'Standard Admin'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Reviewer
            </button>
          </div>
        </header>

        {/* METRICS OVERVIEW STRIP */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-white/10 space-y-1">
            <span className="text-2xl font-extrabold text-purple-400">{candidates.length}</span>
            <p className="text-xs text-slate-400 font-medium">Open Cases</p>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-white/10 space-y-1">
            <span className="text-2xl font-extrabold text-cyan-400">
              {candidates.filter((c) =>
                c.status === 'submitted' || c.status === 'in_review').length}
            </span>
            <p className="text-xs text-slate-400 font-medium">Pending Review</p>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-white/10 space-y-1">
            <span className="text-2xl font-extrabold text-rose-400">
              {candidates.filter((c) => c.status === 'action_required').length}
            </span>
            <p className="text-xs text-slate-400 font-medium">Waiting on Worker</p>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-white/10 space-y-1">
            <span className="text-2xl font-extrabold text-emerald-400">{inquiries.length}</span>
            <p className="text-xs text-slate-400 font-medium">Healthcare Placement Inquiries</p>
          </div>
        </div>

        {/* TAB 1: CANDIDATE VERIFICATION TRIAGE QUEUE */}
        {activeTab === 'triage' && (
          <section className="space-y-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-purple-400" /> Candidate Verification Triage
              </h2>

              <div className="relative w-full md:w-64">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Filter by ID, role or country..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-900/80 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-white/5 border-b border-white/10 text-slate-400 uppercase font-semibold text-[10px]">
                  <tr>
                    <th className="p-4">Candidate ID</th>
                    <th className="p-4">Review</th>
                    <th className="p-4">Specialization</th>
                    <th className="p-4">Target Country</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(loading || loadError || filteredCandidates.length === 0) && (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-400">
                        {loading ? 'Loading review queue...'
                          : loadError ?? 'No open cases.'}
                      </td>
                    </tr>
                  )}
                  {filteredCandidates.map((candidate) => (
                    <tr key={`${candidate.stage}-${candidate.applicationId}`} className="hover:bg-white/[0.02] transition-colors">
                      <td className="p-4 font-mono text-cyan-400 font-bold">{candidate.publicRef}</td>
                      <td className="p-4 font-semibold text-white">
                        {stageLabel(candidate.stage)}
                        <span className="block text-[10px] text-slate-500 font-normal">
                          {assigneeLabel(candidate)} • {ageLabel(candidate.reviewAgeHours)}
                        </span>
                      </td>
                      <td className="p-4">{professionLabel(candidate.profession)}</td>
                      <td className="p-4">{destinationLabel(candidate.destination)}</td>
                      <td className="p-4">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          statusTone(candidate.status) === 'good'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : statusTone(candidate.status) === 'bad'
                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                            : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                        }`}>
                          {statusLabel(candidate.status)}
                        </span>
                      </td>
                      <td className="p-4 text-right flex items-center justify-end gap-2">
                        <button
                          onClick={() => setSelectedCandidate(candidate)}
                          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-xs font-semibold transition-all cursor-pointer"
                        >
                          Quick Review
                        </button>
                        <button
                          onClick={() => router.push(`/dashboard/ops/applicants/${candidate.applicationId}`)}
                          className="px-3.5 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600 text-purple-300 hover:text-white border border-purple-500/30 text-xs font-semibold transition-all cursor-pointer flex items-center gap-1"
                        >
                          Audit Vault <ArrowRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 2: HEALTHCARE PARTNER CONTACT LOG */}
        {activeTab === 'healthcare_log' && (
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-400" /> Healthcare Partner Placement Inquiries
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Real-time log of candidate placement introductions requested by institutional employers.
              </p>
            </div>

            {inquiries.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-900/60 border border-white/10 text-center space-y-2">
                <Building2 className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-xs text-slate-400">No healthcare facility placement inquiries logged yet.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {inquiries.map((inq) => (
                  <div key={inq.id} className="p-5 rounded-2xl bg-slate-900/60 border border-white/10 space-y-2">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                          {inq.candidateCode} Requested
                        </span>
                        <h3 className="font-bold text-sm text-white pt-1">{inq.facilityName}</h3>
                      </div>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {new Date(inq.date).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 bg-white/5 p-3 rounded-xl border border-white/5">
                      &quot;{inq.notes}&quot;
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: SUPER ADMIN USER ROLE & ACCESS CLEARANCE MANAGER */}
        {activeTab === 'user_management' && currentUserRole === 'Super Admin' && (
          <section className="space-y-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-purple-400" /> User Role Assignment & Access Manager
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Assign administrative roles or grant/revoke access permissions for registered system accounts.
                </p>
              </div>

              <div className="relative w-full md:w-64">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search user, email, or ID..."
                  value={userSearchTerm}
                  onChange={(e) => setUserSearchTerm(e.target.value)}
                  className="w-full bg-slate-900/80 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-300 text-xs flex items-center gap-2">
              <Shield className="w-4 h-4 text-purple-400 shrink-0" />
              <span>
                <strong>Super Admin Privilege Active:</strong> Changing a user&apos;s role will dynamically update their authorized features across the portal.
              </span>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-white/5 border-b border-white/10 text-slate-400 uppercase font-semibold text-[10px]">
                  <tr>
                    <th className="p-4">User ID</th>
                    <th className="p-4">Name</th>
                    <th className="p-4">Email</th>
                    <th className="p-4">Role Assignment</th>
                    <th className="p-4">Access Status</th>
                    <th className="p-4 text-right">Clearance Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="p-4 font-mono text-slate-400 font-bold">{user.id}</td>
                      <td className="p-4 font-semibold text-white">{user.name}</td>
                      <td className="p-4">{user.email}</td>
                      
                      {/* Interactive Role Assignment Dropdown */}
                      <td className="p-4">
                        <select
                          value={user.role}
                          onChange={(e) => handleRoleChange(user.id, e.target.value as SystemUser['role'])}
                          className="bg-[#0b1329] border border-purple-500/30 text-purple-300 font-bold text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-purple-400 cursor-pointer"
                        >
                          <option value="Super Admin">Super Admin</option>
                          <option value="Standard Admin">Standard Admin</option>
                          <option value="Worker">Worker</option>
                          <option value="Healthcare Partner">Healthcare Partner</option>
                        </select>
                      </td>

                      <td className="p-4">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          user.clearance === 'Granted'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                        }`}>
                          {user.clearance}
                        </span>
                      </td>

                      <td className="p-4 text-right">
                        <button
                          onClick={() => handleToggleClearance(user.id)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            user.clearance === 'Granted'
                              ? 'bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white border border-rose-500/30'
                              : 'bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-white border border-emerald-500/30'
                          }`}
                        >
                          {user.clearance === 'Granted' ? 'Revoke Access' : 'Grant Access'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

      </main>

      {/* QUICK CANDIDATE AUDIT MODAL */}
      {selectedCandidate && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-[#0b1329] border border-white/15 rounded-3xl p-6 w-full max-w-md space-y-4 relative text-left">
            <button
              onClick={() => setSelectedCandidate(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg bg-white/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400 bg-purple-500/10 px-2.5 py-0.5 rounded-full border border-purple-500/20">
                Audit Workspace
              </span>
              <h3 className="text-xl font-bold text-white pt-1">{selectedCandidate.publicRef}</h3>
              <p className="text-xs text-slate-400">
                {professionLabel(selectedCandidate.profession)} ({destinationLabel(selectedCandidate.destination)})
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2 text-xs">
              <p className="font-semibold text-slate-200">Case Summary:</p>
              <ul className="space-y-1 text-slate-400 pl-2">
                <li>• Review: <span className="text-cyan-400 font-bold">{stageLabel(selectedCandidate.stage)}</span></li>
                <li>• Status: <span className="text-cyan-400 font-bold">{statusLabel(selectedCandidate.status)}</span></li>
                <li>• Assignment: <span className="text-cyan-400 font-bold">{assigneeLabel(selectedCandidate)}</span></li>
                <li>• Waiting since: <span className="text-cyan-400 font-bold">{ageLabel(selectedCandidate.reviewAgeHours)}</span></li>
              </ul>
            </div>

            <p className="text-xs text-slate-400">
              Decisions are made per document in the audit vault, where the
              exact file version is shown.
            </p>

            <div className="pt-2 flex gap-3">
              <button
                type="button"
                onClick={() => setSelectedCandidate(null)}
                className="w-1/2 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold border border-white/10 cursor-pointer transition-all"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => router.push(`/dashboard/ops/applicants/${selectedCandidate.applicationId}`)}
                className="w-1/2 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-lg shadow-purple-600/30 cursor-pointer transition-all"
              >
                Open Audit Vault
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}