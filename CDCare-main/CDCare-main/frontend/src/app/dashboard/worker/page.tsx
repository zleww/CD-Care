'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { signOut } from '@/lib/auth-client';
import { 
  FileText, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  Globe,
  User,
  ShieldAlert,
  LogOut,
  Bell,
  X,
  MessageSquare,
  RefreshCw,
  ChevronDown
} from 'lucide-react';
import { WORKER_PROFILE_SETUP, WORKER_UPLOAD_CREDENTIALS, HOME } from '@/lib/routes';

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
  const [vaultStatuses, setVaultStatuses] = useState<Record<string, { status: DocumentStatusItem['status']; updatedAt: string; opsComment?: string }>>({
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
  const overallProgress = totalCount > 0 ? Math.round((verifiedCount / totalCount) * 100) : 0;

  const getStatusStyle = (status: DocumentStatusItem['status']) => {
    switch (status) {
      case 'Verified':
        return {
          badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />,
          text: 'Verified'
        };
      case 'Under Review':
        return {
          badge: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20',
          icon: <Clock className="w-3.5 h-3.5 text-cyan-300" />,
          text: 'Under Review'
        };
      case 'Rejected':
        return {
          badge: 'bg-rose-500/10 text-rose-400 border-rose-500/20 animate-pulse',
          icon: <AlertCircle className="w-3.5 h-3.5 text-rose-400" />,
          text: 'Rejected / Fix Needed'
        };
      default:
        return {
          badge: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
          icon: <AlertCircle className="w-3.5 h-3.5 text-amber-400" />,
          text: 'Missing Action'
        };
    }
  };

  return (
    <div className="flex min-h-screen bg-[#060b19] text-white relative overflow-hidden font-sans select-none">
      
      {/* Viewport Ambient Glow Layers */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-cyan-600/10 blur-[120px] mix-blend-screen animate-pulse" style={{ animationDuration: '8s' }} />
        <div className="absolute bottom-[-10%] right-[-10%] w-[45vw] h-[45vw] rounded-full bg-cyan-500/10 blur-[100px] mix-blend-screen animate-pulse" style={{ animationDuration: '10s' }} />
        
        {/* Starfield Vector Backdrops */}
        <div className="absolute star-particle w-1 h-1 top-[15%] left-[25%]" style={{ animationDuration: '3.5s' }} />
        <div className="absolute star-particle w-1.5 h-1.5 top-[55%] left-[10%]" style={{ animationDuration: '4.2s' }} />
        <div className="absolute star-particle w-2 h-2 top-[25%] right-[15%]" style={{ animationDuration: '5.0s' }} />
      </div>

      {/* Main Content Layout Wrapper */}
      <div className="relative z-10 w-full max-w-6xl mx-auto p-4 md:p-8 flex flex-col space-y-6 animate-fade-in">
        
        {/* Navbar Header Area */}
        <header className="w-full flex items-center justify-between p-4 rounded-2xl glass-panel relative">
          <div className="flex items-center space-x-3">
            <Image src="/logo.png" alt="CDCare Logo" width={32} height={32} className="object-contain filter drop-shadow-[0_0_8px_rgba(56,189,248,0.25)]" priority />
            <div className="flex flex-col">
              <span className="text-white text-base font-medium tracking-wide leading-none">CDCare</span>
              <span className="text-[10px] text-cyan-400 font-bold tracking-widest uppercase mt-1">Worker Deck</span>
            </div>
          </div>

          <div className="flex items-center space-x-3 relative" ref={dropdownRef}>
            <button 
              type="button"
              onClick={() => setShowNotifications(!showNotifications)}
              className={`p-2 rounded-xl border transition-all duration-300 cursor-pointer relative outline-none ${
                showNotifications 
                  ? 'bg-cyan-950/80 border-cyan-400 text-cyan-300 shadow-[0_0_15px_rgba(34,211,238,0.2)]' 
                  : 'bg-white/5 border-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <div className="w-4 h-4 rounded-full bg-cyan-500 text-white text-[9px] font-black absolute -top-1.5 -right-1.5 flex items-center justify-center shadow-[0_0_10px_rgba(6,182,212,0.6)]">
                  {unreadCount}
                </div>
              )}
            </button>

            {/* Opaque High-Blur Dropdown Panel Component */}
            {showNotifications && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 rounded-2xl p-4 z-50 space-y-3 bg-[#0c1224]/98 backdrop-blur-2xl border border-white/20 shadow-[0_25px_60px_-15px_rgba(2,5,12,0.95)] animate-slide-down">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Live Activity Log</span>
                    {unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">{unreadCount} New</span>
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    {unreadCount > 0 && (
                      <button type="button" onClick={markAllAsRead} className="text-[10px] text-slate-400 hover:text-cyan-400 transition-colors bg-transparent border-0 cursor-pointer p-0">Mark all read</button>
                    )}
                    <button type="button" onClick={() => setShowNotifications(false)} className="text-slate-500 hover:text-slate-300 bg-transparent border-0 cursor-pointer p-0">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="h-[1px] bg-white/10 w-full" />

                <div className="space-y-2 max-h-64 overflow-y-auto pr-1 scrollbar-thin">
                  {notifications.map((notif) => (
                    <div 
                      key={notif.id}
                      onClick={() => markAsRead(notif.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all relative cursor-pointer ${
                        notif.unread ? 'bg-white/[0.04] border-white/10 hover:bg-white/[0.07]' : 'bg-white/[0.01] border-transparent opacity-50'
                      }`}
                    >
                      <h5 className={`text-xs font-semibold m-0 flex items-center gap-1.5 ${notif.unread ? 'text-slate-200' : 'text-slate-400'}`}>
                        {notif.unread && <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />}
                        {notif.title}
                      </h5>
                      <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5 m-0 font-normal">{notif.description}</p>
                      <span className="text-[9px] text-slate-500 font-medium block pt-0.5">{notif.time}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button type="button" onClick={async () => { await signOut(); router.replace(HOME); }} className="flex items-center space-x-2 bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 rounded-xl px-3 py-2 text-xs transition-all cursor-pointer outline-none"><LogOut className="w-3.5 h-3.5" /><span className="hidden sm:inline">Logout</span></button>
          </div>
        </header>

        {/* Dashboard Panels Layout Structure */}
        <main className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          
          {/* Profile Statistics Column (Left) */}
          <div className="lg:col-span-1 space-y-6">
            <section className="glass-panel rounded-3xl p-6 space-y-5">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center font-semibold text-cyan-400"><User className="w-5 h-5" /></div>
                <div>
                  <h3 className="text-base font-semibold text-white tracking-wide m-0">{workerName}</h3>
                  <p className="text-xs text-slate-400 m-0">{workerRole}</p>
                </div>
              </div>

              <hr className="border-white/5 m-0" />

              {/* Dynamic Target Country Selection Switcher */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-cyan-400" />
                  Target Country Requirement
                </label>
                <div className="relative">
                  <select
                    value={targetCountry}
                    onChange={(e) => setTargetCountry(e.target.value as RelocationCountry)}
                    className="w-full bg-[#070d1e] text-cyan-300 font-semibold text-xs rounded-xl px-3.5 py-2.5 border border-cyan-500/30 focus:outline-none focus:border-cyan-400 cursor-pointer appearance-none pr-8"
                  >
                    <option value="germany">🇩🇪 Germany (B1/B2 Goethe Path)</option>
                    <option value="uk">🇬🇧 United Kingdom (NMC / OET Path)</option>
                    <option value="australia">🇦🇺 Australia (AHPRA / PTE Path)</option>
                    <option value="usa">🇺🇸 United States (NCLEX / VisaScreen)</option>
                    <option value="japan">🇯🇵 Japan (JLPT / Caregiver Path)</option>
                    <option value="middle_east">🇦🇪 Middle East (DHA / MOH / Prometric)</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-cyan-400 absolute right-3 top-3 pointer-events-none" />
                </div>
              </div>

              <button 
                type="button" 
                onClick={() => router.push(WORKER_PROFILE_SETUP)} 
                className="w-full bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold py-2.5 rounded-xl border border-white/10 transition-all cursor-pointer text-center block outline-none"
              >
                Edit Profile Metadata
              </button>
            </section>

            <section className="glass-panel rounded-3xl p-6 space-y-4">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider m-0">Pipeline Health ({targetCountry.toUpperCase()})</h4>
              <div className="grid grid-cols-4 gap-1.5">
                <div className="bg-white/[0.01] border border-white/5 rounded-xl py-2.5 text-center">
                  <span className="text-sm font-black text-emerald-400 block">{verifiedCount}</span>
                  <span className="text-[8px] text-slate-500 block mt-0.5 uppercase">Verified</span>
                </div>
                <div className="bg-white/[0.01] border border-white/5 rounded-xl py-2.5 text-center">
                  <span className="text-sm font-black text-cyan-300 block">{reviewCount}</span>
                  <span className="text-[8px] text-slate-500 block mt-0.5 uppercase">Review</span>
                </div>
                <div className="bg-white/[0.01] border border-white/5 rounded-xl py-2.5 text-center">
                  <span className="text-sm font-black text-rose-400 block">{rejectedCount}</span>
                  <span className="text-[8px] text-slate-500 block mt-0.5 uppercase">Rejected</span>
                </div>
                <div className="bg-white/[0.01] border border-white/5 rounded-xl py-2.5 text-center">
                  <span className="text-sm font-black text-amber-400 block">{missingCount}</span>
                  <span className="text-[8px] text-slate-500 block mt-0.5 uppercase">Missing</span>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-slate-400 font-medium">Verification Progress</span>
                  <span className="text-cyan-400 font-bold">{overallProgress}%</span>
                </div>
                <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden">
                  <div className="bg-gradient-to-r from-cyan-500 to-blue-500 h-full transition-all duration-500" style={{ width: `${overallProgress}%` }} />
                </div>
              </div>
            </section>
          </div>

          {/* Checklist Portfolio Layout Area (Right) */}
          <div className="lg:col-span-2 space-y-6">
            <section className="glass-panel rounded-3xl p-6 md:p-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-white tracking-tight border-l-2 border-cyan-500 pl-2.5 uppercase m-0">
                    Section C: Required Checklist ({targetCountry.toUpperCase()})
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 m-0">Monitor processing timelines or click actions to resolve flagged documents.</p>
                </div>
                
                <button 
                  type="button" 
                  onClick={() => router.push(WORKER_UPLOAD_CREDENTIALS)} 
                  className="bg-cyan-700 hover:bg-cyan-600 text-white font-medium text-xs rounded-xl px-4 py-2.5 border-0 shadow-[0_4px_15px_rgba(14,116,144,0.2)] transition-all cursor-pointer outline-none shrink-0"
                >
                  Open Upload Vault
                </button>
              </div>

              <div className="space-y-3.5 pt-2">
                {documents.map((doc, idx) => {
                  const styleSpec = getStatusStyle(doc.status);
                  return (
                    <div key={doc.id || idx} className="flex flex-col space-y-2">
                      <div className={`bg-white/[0.01] border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 transition-all ${
                        doc.status === 'Rejected' ? 'border-rose-500/20 bg-rose-500/[0.02]' : 'border-white/5 hover:bg-white/[0.03]'
                      }`}>
                        <div className="flex items-start space-x-3.5 pr-2 max-w-[70%]">
                          <div className={`p-2 rounded-xl mt-0.5 shrink-0 ${doc.status === 'Rejected' ? 'bg-rose-500/10 text-rose-400' : 'bg-white/5 text-cyan-400'}`}>
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="space-y-0.5 truncate">
                            <h4 className="text-xs font-medium text-slate-200 tracking-wide m-0">{doc.name}</h4>
                            <span className="text-[10px] tracking-widest text-slate-600 font-bold block uppercase mt-0.5">{doc.code}</span>
                            <p className="text-[11px] text-slate-500 font-normal truncate m-0 mt-0.5">{doc.description}</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end space-x-4 shrink-0 border-t sm:border-0 border-white/5 pt-2.5 sm:pt-0">
                          <div className="text-left sm:text-right space-y-0.5">
                            <span className="text-[9px] font-bold text-slate-600 block uppercase tracking-wider">Last Adjusted</span>
                            <span className="text-[11px] text-slate-400 font-normal block">{doc.updatedAt}</span>
                          </div>
                          <div className={`px-2.5 py-1 rounded-full border flex items-center gap-1.5 text-[10px] font-bold ${styleSpec.badge}`}>
                            {styleSpec.icon}
                            <span>{styleSpec.text}</span>
                          </div>
                        </div>
                      </div>

                      {/* Dynamic Interactable Rejection Log Row */}
                      {doc.status === 'Rejected' && doc.opsComment && (
                        <div className="mx-2 p-3.5 rounded-xl bg-rose-950/20 border border-rose-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-left animate-slide-down">
                          <div className="flex items-start space-x-2.5">
                            <MessageSquare className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                              <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wide block">CDCare Ops Review Comment:</span>
                              <p className="text-[11px] text-slate-300 leading-relaxed font-normal m-0">{doc.opsComment}</p>
                            </div>
                          </div>
                          <button 
                            type="button" 
                            onClick={() => router.push(WORKER_UPLOAD_CREDENTIALS)}
                            className="flex items-center gap-1.5 text-[11px] font-bold text-rose-400 hover:text-rose-300 transition-colors bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg border border-rose-500/20 shrink-0 cursor-pointer outline-none"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Re-upload File
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-4 flex items-start space-x-3">
              <ShieldAlert className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5 animate-pulse" />
              <p className="text-[11px] text-slate-400 leading-relaxed m-0 font-normal">
                <span className="text-slate-200 font-semibold">Verification Notice:</span> Recruitment officers review uploaded portfolios within 48 business hours. Ensure flagged or rejected files are resolved promptly to launch candidate placement matchmaking pipelines.
              </p>
            </div>
          </div>

        </main>
      </div>
    </div>
  );
}