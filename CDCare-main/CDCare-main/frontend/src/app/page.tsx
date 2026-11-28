'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { 
  Users, Building2, Briefcase, GraduationCap, 
  ArrowRight, ExternalLink, ShieldCheck, Lock, X, 
  FileCheck2
} from 'lucide-react';

// Central Route Definitions
const WORKER_SIGNUP = '/dashboard/worker/registration';
const WORKER_LOGIN = '/login';
const HEALTHCARE_SIGNUP = '/dashboard/healthcare/signup';
const HEALTHCARE_LOGIN = '/dashboard/healthcare/login';
const OPS_LOGIN = '/dashboard/ops/login';

interface JobVacancy {
  id: string;
  title: string;
  facility: string;
  country: string;
  salary: string;
  description?: string;
}

const DEFAULT_JOBS: JobVacancy[] = [
  {
    id: '1',
    title: 'ICU Specialist Registered Nurse',
    facility: 'Berlin General Medical Center',
    country: 'Germany',
    salary: '€3,200 - €3,800 / mo',
    description: 'Requires B1/B2 German language proficiency and active Philippine Nursing Board license.',
  },
  {
    id: '2',
    title: 'Senior Elderly Caregiver Specialist',
    facility: 'NHS Regional Healthcare Trust',
    country: 'United Kingdom',
    salary: '£2,100 - £2,500 / mo',
    description: 'Seeking compassionate certified caregivers with baseline NC II or equivalent experience.',
  },
  {
    id: '3',
    title: 'Surgical Theatre Specialist Nurse',
    facility: 'Sydney Health Alliance Network',
    country: 'Australia',
    salary: 'AUD $4,500 - $5,200 / mo',
    description: 'AHPRA credential-ready candidates with minimum 3 years operative room experience.',
  },
];

export default function LandingPage() {
  const router = useRouter();
  const [jobVacancies, setJobVacancies] = useState<JobVacancy[]>(DEFAULT_JOBS);
  const [selectedGatedJob, setSelectedGatedJob] = useState<JobVacancy | null>(null);

  // Load live job posts created in the Healthcare Portal via localStorage
  useEffect(() => {
    const savedJobs = localStorage.getItem('cdcare_job_posts');
    if (savedJobs) {
      try {
        const parsed = JSON.parse(savedJobs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setJobVacancies(parsed);
        }
      } catch (err) {
        console.error('Error parsing stored job vacancies:', err);
      }
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#060b19] text-white font-sans selection:bg-cyan-500 selection:text-black relative overflow-hidden">
      {/* Ambient Background Lights */}
      <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-cyan-600/10 blur-[120px] pointer-events-none" />
      <div className="absolute top-[40%] right-[-10%] w-[45vw] h-[45vw] rounded-full bg-indigo-600/10 blur-[120px] pointer-events-none" />

      {/* 1. TOP NAVBAR */}
      <header className="border-b border-white/10 bg-slate-950/70 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => router.push('/')}>
            <Image 
              src="/logo.png" 
              alt="CDCare Platform Logo" 
              width={36} 
              height={36} 
              className="object-contain filter drop-shadow-[0_0_8px_rgba(56,189,248,0.25)]" 
              priority 
            />
            <span className="font-bold text-xl tracking-wide text-white">CDCare</span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-xs text-slate-300 font-medium">
            <a href="#about" className="hover:text-cyan-400 transition-colors">About CDCare</a>
            <a href="#how-it-works" className="hover:text-cyan-400 transition-colors">How It Works</a>
            <a href="#jobs" className="hover:text-cyan-400 transition-colors">Active Openings</a>
            <a href="#training" className="hover:text-cyan-400 transition-colors">Training Partners</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push(WORKER_LOGIN)}
              className="text-xs text-slate-300 hover:text-white font-semibold px-3.5 py-2 rounded-xl transition-all cursor-pointer"
            >
              Log In
            </button>
            <button
              onClick={() => router.push(WORKER_SIGNUP)}
              className="text-xs text-white font-semibold px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 transition-all cursor-pointer shadow-lg shadow-cyan-600/20"
            >
              Candidate Registration
            </button>
          </div>
        </div>
      </header>

      {/* 2. HERO SECTION */}
      <section className="max-w-5xl mx-auto px-6 pt-20 pb-16 text-center space-y-6 relative z-10">
        <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-cyan-400 bg-cyan-500/10 px-4 py-1.5 rounded-full border border-cyan-500/20">
          Global Healthcare Recruitment & Credential Architecture
        </span>

        <h1 className="text-4xl md:text-6xl font-extrabold bg-gradient-to-r from-white via-slate-200 to-cyan-400 bg-clip-text text-transparent leading-tight tracking-tight">
          Connecting Verified Healthcare Professionals to International Institutions
        </h1>

        <p className="text-slate-400 text-sm md:text-base max-w-2xl mx-auto leading-relaxed">
          CDCare provides an end-to-end credential verification platform that matches Philippine healthcare candidates with accredited hospital facilities across Germany, the UK, USA, Australia, Japan, and the Middle East.
        </p>

        {/* DUAL PATHWAY GATEWAY CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-8 text-left max-w-4xl mx-auto">
          
          {/* Pathway 1: Candidates */}
          <div className="p-8 rounded-3xl bg-slate-900/80 border border-white/10 hover:border-cyan-500/50 transition-all space-y-6 flex flex-col justify-between group">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 group-hover:scale-105 transition-transform">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">Healthcare Professionals</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Build your dynamic credential vault, select destination preferences, complete required language/technical training, and secure placement abroad.
              </p>
            </div>
            <button
              onClick={() => router.push(WORKER_SIGNUP)}
              className="w-full py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg shadow-cyan-600/20"
            >
              Apply for Placement <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

          {/* Pathway 2: Healthcare Institutions */}
          <div className="p-8 rounded-3xl bg-slate-900/80 border border-white/10 hover:border-emerald-500/50 transition-all space-y-6 flex flex-col justify-between group">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform">
                <Building2 className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">Healthcare Institutions</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Access an anonymized directory of pre-screened nurses and caregivers, publish facility openings, and request official candidate introductions through CDCare.
              </p>
            </div>

            {/* Single Clean Button to Healthcare Registration */}
            <button
              onClick={() => router.push(HEALTHCARE_SIGNUP)}
              className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg shadow-emerald-600/20"
            >
              Explore Talent Directory <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

        </div>
      </section>

      {/* 3. METRICS / METRIC COUNTERS SECTION */}
      <section className="max-w-6xl mx-auto px-6 py-10 relative z-10">
        <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
          <div className="space-y-1">
            <p className="text-2xl md:text-3xl font-extrabold text-cyan-400">100%</p>
            <p className="text-xs text-slate-400">Verified Credentials</p>
          </div>
          <div className="space-y-1">
            <p className="text-2xl md:text-3xl font-extrabold text-cyan-400">6+</p>
            <p className="text-xs text-slate-400">Target Countries</p>
          </div>
          <div className="space-y-1">
            <p className="text-2xl md:text-3xl font-extrabold text-cyan-400">Stage 0-1</p>
            <p className="text-xs text-slate-400">Automated Audit Engine</p>
          </div>
          <div className="space-y-1">
            <p className="text-2xl md:text-3xl font-extrabold text-cyan-400">24/7</p>
            <p className="text-xs text-slate-400">Ops Review Pipeline</p>
          </div>
        </div>
      </section>

      {/* 4. ABOUT CDCARE PLATFORM SECTION */}
      <section id="about" className="max-w-6xl mx-auto px-6 py-16 border-t border-white/10 space-y-10 relative z-10">
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-400 bg-cyan-500/10 px-3 py-1 rounded-full border border-cyan-500/20">
            About Our Ecosystem
          </span>
          <h2 className="text-3xl font-bold text-white">Why CDCare is Built Different</h2>
          <p className="text-slate-400 text-xs md:text-sm">
            Traditional international recruitment is fragmented by paperwork delays and unverified claims. CDCare standardizes candidate verification before deployment.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-white/10 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base text-white">Dynamic Country Vault</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Required documentation dynamically adapts based on the candidate's chosen destination—whether Germany (Goethe B2), USA (NCLEX), or Australia (AHPRA).
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/60 border border-white/10 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base text-white">Ops Audit & Safeguards</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Every Philippine GOV ID, clearance, board license, and degree is manually verified by CDCare Operations before candidates enter employer directories.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/60 border border-white/10 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Building2 className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base text-white">Intermediary Protection</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Protects candidates and healthcare partners through structured intermediary routing—preventing unauthorized headhunting and ensuring transparent placements.
            </p>
          </div>
        </div>
      </section>

      {/* 5. HOW IT WORKS (3-STEP PROCESS) */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-6 py-16 border-t border-white/10 space-y-12 relative z-10">
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <h2 className="text-3xl font-bold text-white">How The CDCare Pipeline Works</h2>
          <p className="text-slate-400 text-xs md:text-sm">A standardized 3-stage journey from Philippine registration to international hospital placement.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
          <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4 relative">
            <span className="w-8 h-8 rounded-full bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center text-xs font-bold">1</span>
            <h3 className="font-bold text-base text-white">Intake & Profile Setup</h3>
            <p className="text-xs text-slate-400 leading-relaxed">Candidate creates an account, specifies target countries, and submits Philippine baseline credentials (Gov ID, NBI Clearance).</p>
          </div>

          <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4 relative">
            <span className="w-8 h-8 rounded-full bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center text-xs font-bold">2</span>
            <h3 className="font-bold text-base text-white">Vault Audit & Upskilling</h3>
            <p className="text-xs text-slate-400 leading-relaxed">CDCare Ops audits uploaded document decks. Candidates without specific training are guided to accredited partner language & technical centers.</p>
          </div>

          <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4 relative">
            <span className="w-8 h-8 rounded-full bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center text-xs font-bold">3</span>
            <h3 className="font-bold text-base text-white">Institutional Placement</h3>
            <p className="text-xs text-slate-400 leading-relaxed">Verified candidate dossiers enter the read-only Healthcare Directory. Institutional partners review talent and request official placement contracts.</p>
          </div>
        </div>
      </section>

      {/* 6. FEATURED FACILITY JOB VACANCIES */}
      <section id="jobs" className="max-w-6xl mx-auto px-6 py-16 border-t border-white/10 space-y-6 relative z-10">
        <div className="flex justify-between items-end border-b border-white/10 pb-4">
          <div>
            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-cyan-400" /> Active Facility Vacancies
            </h2>
            <p className="text-slate-400 text-xs mt-1">
              Real-time global opportunities published by accredited healthcare partners.
            </p>
          </div>
          <span className="text-xs font-bold text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-3.5 py-1.5 rounded-full">
            {jobVacancies.length} Position{jobVacancies.length === 1 ? '' : 's'} Active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {jobVacancies.map((job) => (
            <div 
              key={job.id} 
              className="p-6 rounded-2xl bg-slate-900/60 border border-white/10 hover:border-cyan-500/40 transition-all flex flex-col justify-between space-y-4 group"
            >
              <div className="space-y-2">
                <span className="text-[10px] bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider inline-block">
                  {job.country}
                </span>
                <h3 className="font-bold text-sm text-white group-hover:text-cyan-300 transition-colors">
                  {job.title}
                </h3>
                <p className="text-xs text-slate-400">{job.facility}</p>
                <p className="text-xs text-emerald-400 font-semibold">{job.salary}</p>
              </div>

              <button
                onClick={() => setSelectedGatedJob(job)}
                className="w-full text-center text-xs font-semibold bg-white/5 hover:bg-cyan-500 hover:text-black py-2.5 rounded-xl transition-all border border-white/10 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" /> View Specs & Apply
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 7. ACCREDITED TRAINING PARTNERS SHOWCASE */}
      <section id="training" className="max-w-6xl mx-auto px-6 py-16 border-t border-white/10 space-y-6 relative z-10">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-purple-400" /> Accredited Training Pathways
          </h2>
          <p className="text-slate-400 text-xs mt-1">
            Build required language and technical competencies through recognized partner institutions.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-white/10 space-y-2">
            <h4 className="font-bold text-sm text-cyan-300">Goethe-Institut Philippines</h4>
            <p className="text-xs text-slate-400">German Language A1-B2 Intensive Healthcare Certification.</p>
            <a
              href="https://www.goethe.de/ins/ph/en/index.html"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-cyan-400 font-semibold flex items-center gap-1 pt-2 hover:underline"
            >
              Visit Recognized Portal <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-white/10 space-y-2">
            <h4 className="font-bold text-sm text-indigo-300">TESDA Caregiving Academy</h4>
            <p className="text-xs text-slate-400">Official Elderly & Caregiving NC II National Accreditation.</p>
            <a
              href="https://www.tesda.gov.ph"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-indigo-400 font-semibold flex items-center gap-1 pt-2 hover:underline"
            >
              Visit Recognized Portal <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-white/10 space-y-2">
            <h4 className="font-bold text-sm text-emerald-300">NCLEX Mastery Philippines</h4>
            <p className="text-xs text-slate-400">US & Canadian Registered Nurse Licensing Board Coaching.</p>
            <a
              href="#"
              className="text-xs text-emerald-400 font-semibold flex items-center gap-1 pt-2 hover:underline"
            >
              Visit Recognized Portal <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </section>

      {/* 8. GATED JOB APPLICATION MODAL */}
      {selectedGatedJob && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-[#0b1329] border border-white/15 rounded-3xl p-6 w-full max-w-md space-y-5 relative text-left">
            <button 
              onClick={() => setSelectedGatedJob(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg bg-white/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 bg-cyan-500/10 px-3 py-1 rounded-full border border-cyan-500/20">
                {selectedGatedJob.country} Facility
              </span>
              <h3 className="text-lg font-bold text-white">{selectedGatedJob.title}</h3>
              <p className="text-xs text-slate-400">{selectedGatedJob.facility}</p>
            </div>

            <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3 text-xs">
              <p className="text-emerald-400 font-bold">Compensation: {selectedGatedJob.salary}</p>
              <p className="text-slate-300 leading-relaxed">
                {selectedGatedJob.description || 'Verified healthcare placement opportunity requiring active baseline credentials.'}
              </p>
              <div className="pt-2 border-t border-white/10 flex items-center gap-2 text-rose-400 font-medium">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Direct vacancy application requires a verified Candidate Profile.</span>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                onClick={() => router.push(WORKER_SIGNUP)}
                className="w-full py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold uppercase tracking-wider shadow-lg shadow-cyan-600/30 cursor-pointer transition-all"
              >
                Register as Candidate to Apply
              </button>
              <button
                onClick={() => setSelectedGatedJob(null)}
                className="w-full py-2.5 text-center text-xs text-slate-400 hover:text-slate-300 cursor-pointer"
              >
                Cancel & Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. FOOTER (WITH DISCREET STAFF ENTRY POINT) */}
      <footer className="border-t border-white/10 bg-slate-950/90 py-10 text-xs text-slate-500 relative z-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-3">
            <Image src="/logo.png" alt="CDCare Logo" width={28} height={28} className="object-contain" />
            <span className="font-bold text-slate-300 text-sm">CDCare Recruitment Systems</span>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-slate-400">
            <a href="#about" className="hover:text-slate-200 transition-colors">About Us</a>
            <a href="#how-it-works" className="hover:text-slate-200 transition-colors">Process</a>
            <a href="#" className="hover:text-slate-200 transition-colors">Terms of Service</a>
            <a href="#" className="hover:text-slate-200 transition-colors">Privacy Policy</a>
            
            {/* Sole Entry Point for Internal CDCare Staff */}
            <button
              onClick={() => router.push(OPS_LOGIN)}
              className="text-purple-400 hover:text-purple-300 font-semibold underline underline-offset-2 flex items-center gap-1 cursor-pointer ml-2"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Staff Console
            </button>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-6 pt-6 text-center text-slate-600 text-[11px]">
          © 2026 CDCare Platform. All rights reserved. Stage 0 & Stage 1 Recruitment Architecture.
        </div>
      </footer>
    </div>
  );
}