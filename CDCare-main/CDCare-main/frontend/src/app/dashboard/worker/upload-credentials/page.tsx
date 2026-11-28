'use client';

import React, { useState, useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { WORKER_REGISTRATION, WORKER_PROFILE_SETUP, DASHBOARD_WORKER } from '@/lib/routes';
import { 
  FileText, 
  UploadCloud, 
  ArrowLeft, 
  ArrowRight,
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Globe,
  Trash2,
  ShieldCheck,
  Flag,
  GraduationCap,
  ExternalLink
} from 'lucide-react';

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
  const navigateToStepOne = () => router.push(WORKER_REGISTRATION || '/dashboard/worker/registration');
  const navigateToStepTwo = () => router.push(WORKER_PROFILE_SETUP || '/dashboard/worker/profile-setup');
  const handleConfirmRedirect = () => {
    setShowSuccessModal(false);
    router.push(DASHBOARD_WORKER || '/dashboard/worker');
  };

  const getStatusBadge = (state?: VaultDocumentState | null) => {
    const status = state?.status ?? 'Missing';
    const hasFile = Boolean(state?.uploadedFile);

    if (status === 'Rejected') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30 flex items-center gap-1 shrink-0">
          <AlertCircle className="w-3 h-3" /> Rejected
        </span>
      );
    }
    if (hasFile || status === 'Uploaded') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 flex items-center gap-1 shrink-0">
          <Clock className="w-3 h-3" /> Uploaded
        </span>
      );
    }
    if (status === 'Verified') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1 shrink-0">
          <CheckCircle2 className="w-3 h-3" /> Verified
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center gap-1 shrink-0">
        <AlertCircle className="w-3 h-3" /> Missing / Need Training
      </span>
    );
  };

  // Reusable Document Card Component with Integrated Training Alternatives
  const renderDocumentCard = (doc: DocRequirement) => {
    const state: VaultDocumentState = vaultState[doc.id] ?? { uploadedFile: null, status: 'Missing' };
    const uploadedFile = state.uploadedFile;
    const isUploaded = Boolean(uploadedFile);
    const isRejected = state.status === 'Rejected';

    return (
      <div 
        key={doc.id} 
        className={`rounded-2xl p-4 transition-all border ${
          isRejected 
            ? 'bg-rose-500/5 border-rose-500/30' 
            : 'bg-white/1 border-white/5 hover:bg-white/3'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start space-x-3.5 pr-2 max-w-full sm:max-w-[65%]">
            <div className="p-2.5 rounded-xl bg-white/5 text-cyan-400 shrink-0 mt-0.5">
              <FileText className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h4 className="text-xs font-semibold text-white tracking-wide m-0">{doc.name}</h4>
                {doc.isMandatory && <span className="text-rose-500 font-bold text-xs">*</span>}
                {doc.category === 'optional_booster' && (
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                    Optional Booster
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 font-normal m-0 leading-tight">
                {isUploaded ? `Staged: ${uploadedFile?.name} (${uploadedFile?.size})` : doc.description}
              </p>

              {/* Ops Rejection Comment Block */}
              {isRejected && state?.opsComment && (
                <div className="mt-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-[11px] flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <div><span className="font-bold">Reason:</span> {state.opsComment}</div>
                </div>
              )}

              {/* File Size Validation Error */}
              {state?.sizeError && (
                <div className="mt-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-[11px] flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>❌ File size exceeds 5MB limit. Please compress your document.</span>
                </div>
              )}

              {/* INTEGRATED TRAINING RECOS: Shown directly inside country requirements when missing */}
              {!isUploaded && doc.trainingRecos && doc.trainingRecos.length > 0 && (
                <div className="mt-3 p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 space-y-2">
                  <p className="text-[10px] font-bold text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-purple-400" /> Don&apos;t have this document yet? Enroll in partner training:
                  </p>
                  <div className="space-y-1.5">
                    {doc.trainingRecos.map((reco, idx) => (
                      <div key={idx} className="flex items-center justify-between bg-white/5 p-2 rounded-lg text-xs">
                        <div>
                          <p className="font-semibold text-white text-[11px]">{reco.title}</p>
                          <p className="text-[10px] text-slate-400">{reco.provider}</p>
                        </div>
                        <a 
                          href={reco.link} 
                          target="_blank" 
                          rel="noreferrer" 
                          className="px-2.5 py-1 rounded-lg bg-purple-600/30 hover:bg-purple-600 text-purple-200 text-[10px] font-bold flex items-center gap-1 transition-all"
                        >
                          Enroll <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end space-x-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/5">
            {getStatusBadge(state)}

            {isUploaded ? (
              <button
                type="button"
                onClick={() => handleRemoveFile(doc.id)}
                className="flex items-center space-x-1 px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-semibold transition-all cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isRejected ? 'Re-upload' : 'Remove'}</span>
              </button>
            ) : (
              <label className="flex items-center space-x-1.5 bg-cyan-700 hover:bg-cyan-600 text-white font-medium rounded-xl px-4 py-2 text-xs transition-all duration-300 active:scale-95 cursor-pointer outline-none border-0 shadow-md shadow-cyan-700/20">
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Upload</span>
                <input 
                  type="file" 
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => handleFileUpload(doc.id, e.target.files?.[0] || null)}
                  className="hidden" 
                />
              </label>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4 md:p-8 bg-[#060b19] relative overflow-hidden font-sans select-none">
      
      {/* Viewport Ambient Glows & Background Atmosphere */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-cyan-600/10 blur-[120px] mix-blend-screen animate-pulse" style={{ animationDuration: '8s' }} />
        <div className="absolute bottom-[-10%] right-[-10%] w-[45vw] h-[45vw] rounded-full bg-blue-600/10 blur-[120px] mix-blend-screen animate-pulse" style={{ animationDuration: '10s' }} />
      </div>

      {/* MAIN CONTAINER */}
      <div className="relative z-10 w-full max-w-3xl rounded-3xl p-6 md:p-10 space-y-6 glass-panel animate-fade-in text-white font-normal tracking-wide backdrop-blur-md border border-white/10 bg-slate-900/80 shadow-2xl">
        
        {/* STEP PROGRESS TRACKER */}
        <div className="w-full pb-2">
          <div className="flex items-center justify-between relative w-full max-w-md mx-auto">
            <div className="absolute left-0 right-0 top-4 h-0.5 bg-white/10 z-0" />
            <div className="absolute left-0 w-full top-4 h-0.5 bg-cyan-600 z-0" />

            <button 
              type="button"
              onClick={navigateToStepOne}
              className="flex flex-col items-center relative z-10 group focus:outline-none bg-transparent border-0 cursor-pointer p-0"
            >
              <div className="w-8 h-8 rounded-full flex items-center justify-center bg-[#070d1e] border border-cyan-500/50 text-cyan-400 text-xs font-semibold shadow-[0_0_10px_rgba(6,182,212,0.2)] transition-all group-hover:scale-105">
                <CheckCircle2 className="w-4 h-4 text-cyan-400" />
              </div>
              <span className="text-[11px] font-semibold text-slate-400 mt-2 tracking-tight group-hover:text-slate-200 transition-colors">Account</span>
            </button>

            <button 
              type="button"
              onClick={navigateToStepTwo}
              className="flex flex-col items-center relative z-10 group focus:outline-none bg-transparent border-0 cursor-pointer p-0"
            >
              <div className="w-8 h-8 rounded-full flex items-center justify-center bg-[#070d1e] border border-cyan-500/50 text-cyan-400 text-xs font-semibold shadow-[0_0_10px_rgba(6,182,212,0.2)] transition-all group-hover:scale-105">
                <CheckCircle2 className="w-4 h-4 text-cyan-400" />
              </div>
              <span className="text-[11px] font-semibold text-slate-400 mt-2 tracking-tight group-hover:text-slate-200 transition-colors">Profile</span>
            </button>

            <div className="flex flex-col items-center relative z-10">
              <div className="w-8 h-8 rounded-full flex items-center justify-center bg-cyan-700 border border-cyan-400/50 text-white text-xs font-bold shadow-[0_0_10px_rgba(6,182,212,0.3)]">
                3
              </div>
              <span className="text-[11px] font-bold text-cyan-400 mt-2 tracking-tight">Vault</span>
            </div>
          </div>
        </div>

        {/* BRANDING HEADER */}
        <div className="flex flex-col items-center justify-center space-y-2 pt-2 text-center">
          <div className="flex items-center justify-center space-x-3">
            <Image src="/logo.png" alt="CDCare Platform Logo" width={36} height={36} className="object-contain filter drop-shadow-[0_0_8px_rgba(56,189,248,0.25)]" priority />
            <span className="text-white text-xl font-medium tracking-wide">CDCare</span>
          </div>
          <h2 className="text-white text-2xl font-semibold tracking-tight block pt-1 m-0">Verification Vault</h2>
          <p className="text-slate-400 text-xs font-medium max-w-sm mx-auto leading-relaxed m-0">
            Select target relocation destinations. If you are missing required documents, training center recommendations will appear below each requirement.
          </p>
        </div>

        {/* TARGET RELOCATION COUNTRY PREFERENCES CONTROLLER (NO "NONE" OPTION) */}
        <div className="bg-white/3 border border-white/10 rounded-2xl p-4 space-y-3">
          <label className="text-xs font-medium text-slate-300 flex items-center gap-2">
            <Globe className="w-4 h-4 text-cyan-400" />
            <span>Select Target Relocation Destination(s):</span>
          </label>

          <div className="flex flex-wrap gap-2 text-xs">
            {[
              { id: 'germany', label: '🇩🇪 Germany' },
              { id: 'uk', label: '🇬🇧 United Kingdom' },
              { id: 'usa', label: '🇺🇸 United States' },
              { id: 'australia', label: '🇦🇺 Australia' },
              { id: 'japan', label: '🇯🇵 Japan' },
              { id: 'middle_east', label: '🇸🇦 Middle East' }
            ].map((c) => {
              const isSelected = selectedCountries.includes(c.id as TargetCountry);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleCountry(c.id as TargetCountry)}
                  className={`py-2 px-3.5 rounded-xl border font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300 shadow-md shadow-cyan-500/10'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:border-white/20'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* DYNAMIC PROGRESS MATRIX MODULE */}
        <div className="bg-white/2 border border-white/5 rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="space-y-0.5 text-center md:text-left">
            <span className="text-xs font-semibold text-slate-300 flex items-center justify-center md:justify-start gap-1.5">
              <ShieldCheck className="w-4 h-4 text-cyan-400" /> Vault Verification Progress
            </span>
            <p className="text-[11px] text-slate-500 font-normal m-0">
              Targeting: <span className="text-cyan-400 font-semibold uppercase">{selectedCountries.join(', ').replace('_', ' ')}</span>
            </p>
          </div>
          <div className="flex items-center gap-3 w-full md:w-auto justify-center">
            <span className="text-lg font-black text-cyan-400 tracking-tighter">{progressPercentage}%</span>
            <div className="w-32 bg-white/10 h-2 rounded-full overflow-hidden">
              <div 
                className="bg-linear-to-r from-cyan-500 to-blue-500 h-full transition-all duration-500"
                style={{ width: `${progressPercentage}%` }} 
              />
            </div>
          </div>
        </div>

        {/* --- SECTION 1: MANDATORY PHILIPPINE BASELINE REQUIREMENTS --- */}
        <div className="space-y-3.5 pt-2">
          <h3 className="text-sm font-medium text-white tracking-tight border-l-2 border-cyan-500 pl-2.5 uppercase m-0 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Flag className="w-4 h-4 text-cyan-400" />
              Philippine Baseline Requirements (Mandatory)
            </span>
            <span className="text-[10px] text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-2.5 py-0.5 rounded-full font-bold">
              Required for All Applicants
            </span>
          </h3>

          <div className="space-y-3">
            {phBaselineDocs.map(renderDocumentCard)}
          </div>
        </div>

        {/* --- SECTION 2: DYNAMIC COUNTRY-SPECIFIC REQUIREMENTS (WITH EMBEDDED TRAINING RECOS) --- */}
        {countrySpecificDocs.length > 0 && (
          <div className="space-y-3.5 pt-2">
            <h3 className="text-sm font-medium text-white tracking-tight border-l-2 border-indigo-500 pl-2.5 uppercase m-0 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-400" />
                Dynamic Country Requirements ({selectedCountries.join(', ').toUpperCase().replace('_', ' ')})
              </span>
            </h3>

            <div className="space-y-3">
              {countrySpecificDocs.map(renderDocumentCard)}
            </div>
          </div>
        )}

        {/* --- SECTION 3: OPTIONAL CREDENTIAL BOOSTERS --- */}
        <div className="space-y-3.5 pt-2">
          <h3 className="text-sm font-medium text-white tracking-tight border-l-2 border-slate-500 pl-2.5 uppercase m-0 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-slate-400" />
              Optional Credential Boosters
            </span>
          </h3>

          <div className="space-y-3">
            {optionalBoosterDocs.map(renderDocumentCard)}
          </div>
        </div>

        {/* ATTESTATION CHECKLIST */}
        <div className="pt-2 flex items-start space-x-2.5 group cursor-pointer" onClick={() => setAgreed(!agreed)}>
          <div className="relative mt-0.5 shrink-0">
            <input 
              type="checkbox" 
              checked={agreed}
              readOnly
              className="peer shrink-0 appearance-none w-4 h-4 rounded border border-white/10 bg-white/2 checked:bg-cyan-600 checked:border-cyan-400 transition-all outline-none cursor-pointer"
            />
            {agreed && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-white text-[10px] font-black">
                ✓
              </div>
            )}
          </div>
          <p className="text-slate-400 text-[10px] leading-relaxed select-none transition-colors group-hover:text-slate-300 m-0">
            I hereby certify under international verification guidelines that all uploaded documents are true, genuine, and legally uncompromised copies of my professional registration records.
          </p>
        </div>

        {/* BOTTOM STEP-NAVIGATION BAR */}
        <div className="flex items-center justify-between pt-4 gap-4 mt-8!">
          <button 
            type="button"
            onClick={navigateToStepTwo}
            className="w-1/2 bg-white/5 hover:bg-white/10 text-slate-300 font-medium rounded-xl py-3 border border-white/10 transition-all text-xs text-center uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer outline-none"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Previous Step
          </button>
          
          <button 
            type="button"
            disabled={!agreed}
            onClick={() => setShowSuccessModal(true)}
            className={`w-1/2 font-semibold text-sm rounded-xl py-3 transition-all text-center uppercase tracking-tight flex items-center justify-center gap-2 border-0 text-white ${
              !agreed 
                ? 'bg-cyan-700/40 opacity-40 cursor-not-allowed shadow-none' 
                : 'bg-cyan-700 hover:bg-cyan-600 cursor-pointer active:scale-[0.98] shadow-[0_4px_20px_rgba(14,116,144,0.25)] hover:shadow-[0_4px_25px_rgba(14,116,144,0.45)]'
            }`}
          >
            Submit & Go to Dashboard
          </button>
        </div>

      </div>

      {/* CUSTOM GLASSMORPHIC SUCCESS MODAL */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-md rounded-2xl p-6 glass-panel border border-cyan-500/30 text-center space-y-4 shadow-[0_0_30px_rgba(6,182,212,0.25)] bg-[#0b1329]">
            
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto shadow-[0_0_15px_rgba(16,185,129,0.3)]">
              <CheckCircle2 className="w-6 h-6" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-white tracking-tight m-0">
                Registration Intake Processed!
              </h3>
              <p className="text-xs text-slate-300 m-0 leading-relaxed">
                Your credentials for <span className="text-cyan-400 font-bold uppercase">{selectedCountries.join(', ').replace('_', ' ')}</span> have been encrypted and uploaded to the CDCare Document Vault.
              </p>
            </div>

            <button
              type="button"
              onClick={handleConfirmRedirect}
              className="w-full bg-cyan-700 hover:bg-cyan-600 text-white font-semibold text-xs rounded-xl py-3 uppercase tracking-wider transition-all cursor-pointer border-0 shadow-[0_4px_15px_rgba(14,116,144,0.3)] active:scale-95"
            >
              Go to Worker Dashboard
            </button>

          </div>
        </div>
      )}

    </div>
  );
}