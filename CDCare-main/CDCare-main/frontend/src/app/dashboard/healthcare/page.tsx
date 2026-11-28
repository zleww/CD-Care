'use client';

import React, { useState, useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { signOut } from '@/lib/auth-client';
import { 
  Users, Building2, Search, Plus, Briefcase, 
  ShieldCheck, ArrowRight, X, CheckCircle2, Lock, Send, Trash2 
} from 'lucide-react';
import {
  useLocalStorageItem,
  parseStoredArray,
} from '@/lib/useLocalStorageItem';

interface Candidate {
  id: string;
  codeName: string;
  role: string;
  specialization: string;
  experienceYears: number;
  targetCountry: string;
  languageProficiency: string;
  status: 'Verified' | 'In Placement Review';
}

interface JobPost {
  id: string;
  title: string;
  facility: string;
  country: string;
  salary: string;
  description: string;
  postedDate: string;
}

const MOCK_CANDIDATES: Candidate[] = [
  {
    id: 'cand-1',
    codeName: 'Candidate #CD-94021',
    role: 'Nurse',
    specialization: 'ICU / Critical Care Specialist',
    experienceYears: 5,
    targetCountry: 'Germany',
    languageProficiency: 'Goethe B2 Certified',
    status: 'Verified'
  },
  {
    id: 'cand-2',
    codeName: 'Candidate #CD-88120',
    role: 'Caregiver',
    specialization: 'Geriatric & Elderly Care',
    experienceYears: 4,
    targetCountry: 'United Kingdom',
    languageProficiency: 'OET Grade B Certified',
    status: 'Verified'
  },
  {
    id: 'cand-3',
    codeName: 'Candidate #CD-71204',
    role: 'Nurse',
    specialization: 'Surgical Theatre Nurse',
    experienceYears: 6,
    targetCountry: 'Australia',
    languageProficiency: 'AHPRA Eligibility Ready',
    status: 'Verified'
  },
  {
    id: 'cand-4',
    codeName: 'Candidate #CD-65011',
    role: 'Nurse',
    specialization: 'Emergency Room Specialist',
    experienceYears: 3,
    targetCountry: 'United States',
    languageProficiency: 'NCLEX-RN Passed',
    status: 'Verified'
  },
  {
    id: 'cand-5',
    codeName: 'Candidate #CD-50491',
    role: 'Caregiver',
    specialization: 'Assisted Living & Palliative',
    experienceYears: 5,
    targetCountry: 'Japan',
    languageProficiency: 'JLPT N3 Certified',
    status: 'Verified'
  },
  {
    id: 'cand-6',
    codeName: 'Candidate #CD-41902',
    role: 'Allied Health',
    specialization: 'Medical Laboratory Technologist',
    experienceYears: 4,
    targetCountry: 'Middle East',
    languageProficiency: 'Prometric Exam Passed',
    status: 'Verified'
  }
];

const DEFAULT_FACILITY_JOBS: JobPost[] = [
  {
    id: 'job-1',
    title: 'ICU Specialist Registered Nurse',
    facility: 'Berlin General Medical Center',
    country: 'Germany',
    salary: '€3,200 - €3,800 / mo',
    description: 'Seeking experienced ICU nurses with B1/B2 German language proficiency.',
    postedDate: '2 hours ago'
  },
  {
    id: 'job-2',
    title: 'Senior Elderly Caregiver Specialist',
    facility: 'NHS Regional Healthcare Trust',
    country: 'United Kingdom',
    salary: '£2,100 - £2,500 / mo',
    description: 'Looking for compassionate certified caregivers with baseline care credentials.',
    postedDate: '1 day ago'
  }
];

export default function HealthcarePortalPage() {
  const router = useRouter();

  // Search and Filtering States
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRole, setSelectedRole] = useState('All');
  const [selectedCountry, setSelectedCountry] = useState('All');

  // Job Vacancies State
  // Jobs changed in this session (null until a publish or delete)
  const [editedJobs, setMyJobs] = useState<JobPost[] | null>(null);
  const [showPostJobModal, setShowPostModal] = useState(false);

  // New Job Post Form State
  const [jobTitle, setJobTitle] = useState('');
  const [facilityName, setFacilityName] = useState('St. Jude Medical Network');
  const [targetCountry, setTargetCountry] = useState('Germany');
  const [salary, setSalary] = useState('');
  const [description, setDescription] = useState('');

  // Selected Candidate Modal State
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [inquiryNotes, setInquiryNotes] = useState('');
  const [showSuccessToast, setShowSuccessToast] = useState<string | null>(null);

  // Load existing published jobs from localStorage on initial render
  const savedJobs = useLocalStorageItem('cdcare_job_posts');
  const storedJobs = useMemo(() => {
    const parsed = parseStoredArray<JobPost>(
      savedJobs,
      'stored job posts',
    );
    return parsed && parsed.length > 0 ? parsed : DEFAULT_FACILITY_JOBS;
  }, [savedJobs]);
  const myJobs = editedJobs ?? storedJobs;

  const triggerToast = (msg: string) => {
    setShowSuccessToast(msg);
    setTimeout(() => setShowSuccessToast(null), 3500);
  };

  // Delete Job Vacancy Handler (Updates State and Syncs localStorage)
  const handleDeleteJob = (jobId: string) => {
    const updatedJobs = myJobs.filter((job) => job.id !== jobId);
    setMyJobs(updatedJobs);
    localStorage.setItem('cdcare_job_posts', JSON.stringify(updatedJobs));
    triggerToast('Job vacancy deleted successfully.');
  };

  // Publish Job Vacancy Handler (Syncs to Landing Page Feed via localStorage)
  const handlePublishJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobTitle || !salary) return;

    const newJob: JobPost = {
      id: `job-${Date.now()}`,
      title: jobTitle,
      facility: facilityName,
      country: targetCountry,
      salary: salary,
      description: description || 'Verified placement vacancy.',
      postedDate: 'Just now'
    };

    const updatedJobs = [newJob, ...myJobs];
    setMyJobs(updatedJobs);
    localStorage.setItem('cdcare_job_posts', JSON.stringify(updatedJobs));

    // Reset Form
    setJobTitle('');
    setSalary('');
    setDescription('');
    setShowPostModal(false);

    triggerToast('Job Vacancy published! It is now live on the public Landing Page feed.');
  };

  // Submit Candidate Introduction Inquiry to CDCare Ops
  const handleContactOps = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidate) return;

    // Simulate logging inquiry to CDCare Ops Queue
    const existingInquiries = JSON.parse(localStorage.getItem('cdcare_ops_inquiries') || '[]');
    const newInquiry = {
      id: `inq-${Date.now()}`,
      candidateId: selectedCandidate.id,
      candidateCode: selectedCandidate.codeName,
      facilityName: facilityName,
      notes: inquiryNotes,
      date: new Date().toISOString()
    };
    localStorage.setItem('cdcare_ops_inquiries', JSON.stringify([newInquiry, ...existingInquiries]));

    setInquiryNotes('');
    const candidateCode = selectedCandidate.codeName;
    setSelectedCandidate(null);

    triggerToast(`Placement Inquiry for ${candidateCode} routed to CDCare Operations!`);
  };

  // Filtered Candidates Matrix
  const filteredCandidates = MOCK_CANDIDATES.filter((c) => {
    const matchesSearch = c.specialization.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          c.codeName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = selectedRole === 'All' || c.role === selectedRole;
    const matchesCountry = selectedCountry === 'All' || c.targetCountry === selectedCountry;
    return matchesSearch && matchesRole && matchesCountry;
  });

  return (
    <div className="min-h-screen bg-[#060b19] text-white font-sans selection:bg-cyan-500 selection:text-black relative overflow-hidden">
      {/* Background Ambient Glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-emerald-600/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[45vw] h-[45vw] rounded-full bg-cyan-600/10 blur-[120px] pointer-events-none" />

      {/* Confirmation Toast Banner */}
      {showSuccessToast && (
        <div className="fixed top-6 right-6 z-50 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 px-5 py-3 rounded-2xl backdrop-blur-md shadow-2xl flex items-center gap-2 text-xs font-semibold animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{showSuccessToast}</span>
        </div>
      )}

      {/* TOP HEADER NAVIGATION */}
      <header className="border-b border-white/10 bg-slate-950/70 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => router.push('/')}>
            <Image src="/logo.png" alt="CDCare Logo" width={34} height={34} className="object-contain" priority />
            <div>
              <span className="font-bold text-lg text-white block leading-none">CDCare</span>
              <span className="text-[10px] text-emerald-400 font-semibold tracking-wider uppercase">Institutional Healthcare Hub</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowPostModal(true)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-lg shadow-emerald-600/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Post Facility Vacancy
            </button>
            <button
              onClick={async () => { await signOut(); router.replace('/'); }}
              className="text-xs text-slate-300 hover:text-white px-3 py-2 rounded-xl bg-white/5 border border-white/10 hover:border-white/20 transition-all cursor-pointer"
            >
              Exit Hub
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-10 relative z-10">

        {/* HERO BANNER & STATS OVERVIEW */}
        <div className="p-8 rounded-3xl bg-slate-900/80 border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 backdrop-blur-md">
          <div className="space-y-2 max-w-xl">
            <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
              Verified Institutional Talent Pool
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold text-white">
              Sourcing Pre-screened Healthcare Professionals
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Explore pre-verified Philippine nurses, caregivers, and medical specialists. All candidates undergo manual credential verification by CDCare Operations.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 w-full md:w-auto">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-center min-w-[120px]">
              <p className="text-2xl font-extrabold text-emerald-400">{MOCK_CANDIDATES.length}</p>
              <p className="text-[10px] text-slate-400 uppercase font-semibold mt-0.5">Verified Candidates</p>
            </div>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-center min-w-[120px]">
              <p className="text-2xl font-extrabold text-cyan-400">{myJobs.length}</p>
              <p className="text-[10px] text-slate-400 uppercase font-semibold mt-0.5">Active Job Posts</p>
            </div>
          </div>
        </div>

        {/* SECTION 1: SEARCH & MULTI-ATTRIBUTE CANDIDATE FILTERS */}
        <section className="space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-400" /> Talent Directory
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">Filter candidate pool by role specialization and target deployment country.</p>
            </div>

            {/* Filter Bar Controls */}
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              
              {/* Search Field */}
              <div className="relative flex-1 md:w-64">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search specialization..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-900/80 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Role Filter */}
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                className="bg-slate-900 border border-white/10 text-white text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="All">All Roles</option>
                <option value="Nurse">Registered Nurse</option>
                <option value="Caregiver">Caregiver Specialist</option>
                <option value="Allied Health">Allied Health</option>
              </select>

              {/* Destination Filter */}
              <select
                value={selectedCountry}
                onChange={(e) => setSelectedCountry(e.target.value)}
                className="bg-slate-900 border border-white/10 text-white text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="All">All Destinations</option>
                <option value="Germany">Germany</option>
                <option value="United Kingdom">United Kingdom</option>
                <option value="United States">United States</option>
                <option value="Australia">Australia</option>
                <option value="Japan">Japan</option>
                <option value="Middle East">Middle East</option>
              </select>

            </div>
          </div>

          {/* CANDIDATES GRID MATRIX */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {filteredCandidates.map((candidate) => (
              <div
                key={candidate.id}
                className="p-6 rounded-2xl bg-slate-900/60 border border-white/10 hover:border-emerald-500/40 transition-all flex flex-col justify-between space-y-4 group"
              >
                <div className="space-y-3">
                  <div className="flex justify-between items-start">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                      {candidate.status}
                    </span>
                    <span className="text-xs text-slate-400 font-semibold">{candidate.targetCountry}</span>
                  </div>

                  <div>
                    <h3 className="font-bold text-base text-white group-hover:text-emerald-300 transition-colors">
                      {candidate.codeName}
                    </h3>
                    <p className="text-xs text-slate-300 font-medium mt-1">{candidate.specialization}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{candidate.experienceYears} Years Practicing Experience</p>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/5 text-[11px] text-cyan-300 border border-white/5 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>{candidate.languageProficiency}</span>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedCandidate(candidate)}
                  className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-emerald-600 hover:text-white text-xs font-semibold border border-white/10 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  Inspect Dossier & Request Info <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 2: PUBLISHED FACILITY VACANCIES (WITH DELETE FUNCTION) */}
        <section className="space-y-4 pt-6 border-t border-white/10">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-cyan-400" /> Active Published Facility Vacancies
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">Job vacancies published by your facility that feed directly to the Landing Page.</p>
            </div>
            <button
              onClick={() => setShowPostModal(true)}
              className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Opening
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myJobs.map((job) => (
              <div key={job.id} className="p-5 rounded-2xl bg-slate-900/60 border border-white/10 space-y-2 relative group">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-sm text-white">{job.title}</h3>
                    <p className="text-xs text-slate-400">{job.facility} • {job.country}</p>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20 font-bold">
                      {job.salary}
                    </span>
                    
                    {/* Delete Vacancy Button */}
                    <button
                      onClick={() => handleDeleteJob(job.id)}
                      title="Delete Vacancy"
                      className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 hover:text-rose-300 transition-all cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-300 line-clamp-2">{job.description}</p>
                
                <div className="pt-2 text-[10px] text-slate-500 flex justify-between items-center">
                  <span>Posted: {job.postedDate}</span>
                  <span className="text-cyan-400 font-semibold">Live on Landing Page</span>
                </div>
              </div>
            ))}
          </div>
        </section>

      </main>

      {/* --- MODAL 1: JOB VACANCY PUBLISHER MODAL --- */}
      {showPostJobModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-[#0b1329] border border-white/15 rounded-3xl p-6 w-full max-w-md space-y-4 relative text-left">
            <button
              onClick={() => setShowPostModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg bg-white/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">Publish Facility Job Opening</h3>
              <p className="text-xs text-slate-400">Post a new position. It will immediately show on the public landing page.</p>
            </div>

            <form onSubmit={handlePublishJob} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-medium">Job Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. ICU Senior Staff Nurse"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-medium">Facility / Hospital Name</label>
                <input
                  type="text"
                  required
                  value={facilityName}
                  onChange={(e) => setFacilityName(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1 font-medium">Target Country</label>
                  <select
                    value={targetCountry}
                    onChange={(e) => setTargetCountry(e.target.value)}
                    className="w-full bg-[#0b1329] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="Germany">Germany</option>
                    <option value="United Kingdom">United Kingdom</option>
                    <option value="United States">United States</option>
                    <option value="Australia">Australia</option>
                    <option value="Japan">Japan</option>
                    <option value="Middle East">Middle East</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-medium">Monthly Salary Range</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. €3,200 - €3,800 / mo"
                    value={salary}
                    onChange={(e) => setSalary(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-medium">Role Description & Qualifications</label>
                <textarea
                  rows={3}
                  placeholder="Specify key requirements, language expectations, shift expectations..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowPostModal(false)}
                  className="w-1/2 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer transition-all"
                >
                  Publish Vacancy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL 2: CANDIDATE DOSSIER (SAFE NULL-CHECK WRAPPER) --- */}
      {selectedCandidate && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-[#0b1329] border border-white/15 rounded-3xl p-6 w-full max-w-lg space-y-5 relative text-left">
            <button
              onClick={() => setSelectedCandidate(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg bg-white/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Candidate Header */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                {selectedCandidate.status} Candidate Dossier
              </span>
              <h3 className="text-xl font-bold text-white pt-1">{selectedCandidate.codeName}</h3>
              <p className="text-xs text-slate-400">{selectedCandidate.specialization} • Target: {selectedCandidate.targetCountry}</p>
            </div>

            {/* Verification Specs Box */}
            <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2 text-xs">
              <p className="text-slate-200"><strong>Experience:</strong> {selectedCandidate.experienceYears} Years Active Clinical Practice</p>
              <p className="text-slate-200"><strong>Language Qualification:</strong> {selectedCandidate.languageProficiency}</p>
              <p className="text-slate-200"><strong>Baseline Compliance:</strong> Philippine GOV ID & Police/NBI Clearance Verified by CDCare Ops</p>
            </div>

            {/* STRICT INTERMEDIARY PRIVACY SAFEGUARD NOTICE */}
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-[11px] space-y-1">
              <p className="font-bold flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" /> CDCare Intermediary Protection Active
              </p>
              <p className="text-slate-300 leading-relaxed">
                Direct candidate messaging is restricted to protect privacy. All placement requests and interview scheduling are handled directly via CDCare Operations.
              </p>
            </div>

            {/* Contact Ops Form */}
            <form onSubmit={handleContactOps} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-medium">Inquiry / Deployment Request Notes for CDCare Ops</label>
                <textarea
                  rows={2}
                  required
                  placeholder="e.g. We are interested in reviewing this candidate for our Q3 ICU nursing cohort in Berlin..."
                  value={inquiryNotes}
                  onChange={(e) => setInquiryNotes(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs uppercase tracking-wider cursor-pointer transition-all shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2"
              >
                <Send className="w-3.5 h-3.5" /> Request Candidate Introduction via Ops
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}