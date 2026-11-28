'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { WORKER_REGISTRATION, WORKER_UPLOAD_CREDENTIALS } from '@/lib/routes';
import { 
  Calendar, 
  ChevronDown, 
  Plus, 
  Minus, 
  ArrowLeft, 
  ArrowRight,
  CheckCircle2
} from 'lucide-react';

type EnglishProficiency = 'A1-A2' | 'B1-B2' | 'C1-C2' | 'Native';

export default function ProfileSetupPage() {
  const router = useRouter();

  // Client-side tracking state variables matching the required form controls
  const [firstName, setFirstName] = useState<string>('');
  const [middleName, setMiddleName] = useState<string>('');
  const [lastName, setLastName] = useState<string>('');
  const [dateOfBirth, setDateOfBirth] = useState<string>('');
  const [gender, setGender] = useState<string>('female');
  const [nationality, setNationality] = useState<string>('filipino');
  const [address, setAddress] = useState<string>('');
  const [contactNumber, setContactNumber] = useState<string>('');

  // Professional Metadata State (Target Relocation removed - managed in Vault)
  const [professionalTitle, setProfessionalTitle] = useState<string>('nurse');
  const [yearsOfExperience, setYearsOfExperience] = useState<number>(3);
  const [currentEmployer, setCurrentEmployer] = useState<string>('');
  const [englishLevel, setEnglishLevel] = useState<EnglishProficiency>('B1-B2');

  // Bounded numeric stepper controls for years of experience
  const incrementExperience = () => setYearsOfExperience(prev => Math.min(prev + 1, 50));
  const decrementExperience = () => setYearsOfExperience(prev => Math.max(prev - 1, 0));

  // Programmatic router navigation handlers with route fallback support
  const navigateToStepOne = () => {
    router.push(WORKER_REGISTRATION || '/dashboard/worker/registration');
  };
  const navigateToStepThree = () => {
    router.push(WORKER_UPLOAD_CREDENTIALS || '/dashboard/worker/vault');
  };

  const handleSubmitProfile = (e: React.FormEvent) => {
    e.preventDefault();
    navigateToStepThree();
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4 md:p-8 bg-[#060b19] relative overflow-hidden font-sans select-none">
      
      {/* 1. VIEWPORT BACKGROUND & CORE BACKGROUND CONTINUITY LAYERS */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        {/* Soft Corporate Healthcare Overlapping Radial Ambient Light Framework */}
        <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-cyan-600/10 blur-[120px] mix-blend-screen animate-pulse" style={{ animationDuration: '8s' }} />
        <div className="absolute bottom-[-10%] right-[-10%] w-[45vw] h-[45vw] rounded-full bg-cyan-500/10 blur-[100px] mix-blend-screen animate-pulse" style={{ animationDuration: '10s' }} />
        <div className="absolute top-[30%] right-[20%] w-[35vw] h-[35vw] rounded-full bg-cyan-600/5 blur-[90px]" />

        {/* High-Density Starfield Background Layer Matrix */}
        <div className="absolute star-particle w-1 h-1 top-[12%] left-[18%]" style={{ animationDuration: '3.2s' }} />
        <div className="absolute star-particle w-1.5 h-1.5 top-[48%] left-[6%]" style={{ animationDuration: '4.5s' }} />
        <div className="absolute star-particle w-1 h-1 top-[82%] left-[22%]" style={{ animationDuration: '2.8s' }} />
        <div className="absolute star-particle w-2 h-2 top-[22%] right-[12%]" style={{ animationDuration: '5.2s' }} />
        <div className="absolute star-particle w-1 h-1 top-[55%] right-[6%]" style={{ animationDuration: '3.8s' }} />
        <div className="absolute star-particle w-1.5 h-1.5 top-[78%] right-[26%]" style={{ animationDuration: '4.2s' }} />

        {/* Laboratory Grade Cellular Floating Glass Bubbles Field */}
        <div className="absolute bubble-particle w-5 h-5 left-[3%]" style={{ animationDuration: '9s', animationDelay: '0s' }} />
        <div className="absolute bubble-particle w-8 h-8 left-[7%]" style={{ animationDuration: '12s', animationDelay: '2.5s' }} />
        <div className="absolute bubble-particle w-6 h-6 left-[12%]" style={{ animationDuration: '10s', animationDelay: '0.5s' }} />
        <div className="absolute bubble-particle w-10 h-10 left-[18%]" style={{ animationDuration: '15s', animationDelay: '3.8s' }} />
        <div className="absolute bubble-particle w-7 h-7 left-[36%]" style={{ animationDuration: '13s', animationDelay: '0.8s' }} />
        <div className="absolute bubble-particle w-9 h-9 left-[43%]" style={{ animationDuration: '16s', animationDelay: '4.2s' }} />
        <div className="absolute bubble-particle w-6 h-6 left-[50%]" style={{ animationDuration: '12s', animationDelay: '2.0s' }} />
        <div className="absolute bubble-particle w-11 h-11 right-[50%]" style={{ animationDuration: '19s', animationDelay: '0.3s' }} />
        <div className="absolute bubble-particle w-8 h-8 right-[30%]" style={{ animationDuration: '14s', animationDelay: '3.5s' }} />
        <div className="absolute bubble-particle w-5 h-5 right-[24%]" style={{ animationDuration: '10s', animationDelay: '1.1s' }} />
        <div className="absolute bubble-particle w-12 h-12 right-[18%]" style={{ animationDuration: '20s', animationDelay: '4.8s' }} />
        <div className="absolute bubble-particle w-6 h-6 right-[13%]" style={{ animationDuration: '12s', animationDelay: '0.2s' }} />
      </div>

      {/* 2. MAIN GLASSMORPHIC CONTAINER CARD */}
      <div className="relative z-10 w-full max-w-2xl bg-slate-900/80 border border-white/10 rounded-3xl p-8 md:p-10 space-y-6 animate-fade-in text-white font-normal tracking-wide backdrop-blur-md shadow-2xl">
        
        {/* A. MULTI-STEP ONBOARDING TRACKER */}
        <div className="w-full pb-2">
          <div className="flex items-center justify-between relative w-full max-w-md mx-auto">
            {/* Connecting Translucent Progress Lines */}
            <div className="absolute left-0 right-0 top-4 h-[2px] bg-white/10 z-0" />
            <div className="absolute left-0 w-1/2 top-4 h-[2px] bg-cyan-600 z-0" />

            {/* Node 1 (Account): Interactive backwards traversal */}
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

            {/* Node 2 (Complete Profile): Active Highlighted State */}
            <div className="flex flex-col items-center relative z-10">
              <div className="w-8 h-8 rounded-full flex items-center justify-center bg-cyan-700 border border-cyan-400/50 text-white text-xs font-bold shadow-[0_0_10px_rgba(6,182,212,0.3)]">
                2
              </div>
              <span className="text-[11px] font-bold text-cyan-400 mt-2 tracking-tight">Complete Profile</span>
            </div>

            {/* Node 3 (Upload Credentials): Interactive forwards traversal */}
            <button 
              type="button"
              onClick={navigateToStepThree}
              className="flex flex-col items-center relative z-10 group focus:outline-none bg-transparent border-0 cursor-pointer p-0"
            >
              <div className="w-8 h-8 rounded-full flex items-center justify-center bg-white/[0.02] border border-white/5 text-slate-500 text-xs font-semibold group-hover:border-cyan-500/40 group-hover:text-cyan-400 transition-all">
                3
              </div>
              <span className="text-[11px] font-semibold text-slate-500 mt-2 tracking-tight group-hover:text-slate-300 transition-colors">Vault</span>
            </button>
          </div>
        </div>

        {/* B. EXECUTIVE BRANDING LAYOUT GROUP */}
        <div className="flex flex-col items-center justify-center space-y-2 pt-2 text-center">
          <div className="flex items-center justify-center space-x-3">
            <Image 
              src="/logo.png" 
              alt="CDCare Platform Logo" 
              width={36} 
              height={36} 
              className="object-contain filter drop-shadow-[0_0_8px_rgba(56,189,248,0.25)]"
              priority 
            />
            <span className="text-white text-xl font-medium tracking-wide">CDCare</span>
          </div>
          <h2 className="text-white text-2xl font-semibold tracking-tight block pt-1 m-0">Worker Profile Setup</h2>
          <p className="text-slate-400 text-xs font-medium max-w-sm mx-auto leading-relaxed m-0">Provide your baseline demographics and professional metadata to launch your verification deck.</p>
        </div>

        <hr className="border-white/5 !my-4" />

        <form onSubmit={handleSubmitProfile} className="space-y-6">

          {/* C. SECTION A: PERSONAL DEMOGRAPHICS */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-white tracking-tight border-l-2 border-cyan-500 pl-2.5 uppercase m-0">
              Section A: Personal Demographics
            </h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">First Name</label>
                <input 
                  type="text" 
                  required
                  placeholder="Jane" 
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 placeholder-slate-600" 
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Middle Name</label>
                <input 
                  type="text" 
                  placeholder="Marie" 
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 placeholder-slate-600" 
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Last Name</label>
                <input 
                  type="text" 
                  required
                  placeholder="Doe" 
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 placeholder-slate-600" 
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5 relative">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Date of Birth</label>
                <div className="relative">
                  <input 
                    type="date" 
                    required
                    value={dateOfBirth}
                    onClick={(e) => e.currentTarget.showPicker?.()}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl pl-4 pr-10 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 cursor-pointer" 
                  />
                  <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Gender Select</label>
                <div className="relative">
                  <select 
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full bg-[#070d1e] border border-white/10 rounded-xl pl-4 pr-10 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 appearance-none cursor-pointer"
                  >
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nationality</label>
                <div className="relative">
                  <select 
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                    className="w-full bg-[#070d1e] border border-white/10 rounded-xl pl-4 pr-10 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 appearance-none cursor-pointer"
                  >
                    <option value="filipino">Filipino</option>
                    <option value="german">German</option>
                    <option value="british">British</option>
                    <option value="australian">Australian</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Address</label>
              <input 
                type="text" 
                placeholder="123 Manila St, Metro Manila, Philippines" 
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 placeholder-slate-600" 
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Contact Number / WhatsApp</label>
              <input 
                type="tel" 
                required
                placeholder="+63 917 123 4567" 
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 placeholder-slate-600" 
              />
            </div>
          </div>

          {/* D. SECTION B: PROFESSIONAL METADATA */}
          <div className="space-y-4 !mt-6">
            <h3 className="text-sm font-medium text-white tracking-tight border-l-2 border-cyan-500 pl-2.5 uppercase m-0">
              Section B: Professional Metadata
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Professional Title</label>
                <div className="relative">
                  <select 
                    value={professionalTitle}
                    onChange={(e) => setProfessionalTitle(e.target.value)}
                    className="w-full bg-[#070d1e] border border-white/10 rounded-xl pl-4 pr-10 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 appearance-none cursor-pointer"
                  >
                    <option value="nurse">Registered Nurse (BSN)</option>
                    <option value="caregiver">Caregiver / Elderly Specialist</option>
                    <option value="allied">Student / Allied Health</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Years of Active Practice</label>
                <div className="flex items-center justify-between bg-white/5 border border-white/10 rounded-xl px-2 py-1 h-[38px]">
                  <button 
                    type="button" 
                    onClick={decrementExperience}
                    className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/5 hover:bg-white/10 active:scale-95 transition-all text-slate-300 cursor-pointer border-0 outline-none"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="text-xs font-medium text-white px-4">{yearsOfExperience}</span>
                  <button 
                    type="button" 
                    onClick={incrementExperience}
                    className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/5 hover:bg-white/10 active:scale-95 transition-all text-slate-300 cursor-pointer border-0 outline-none"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Current Employer / Hospital Facility</label>
              <input 
                type="text" 
                placeholder="e.g. St. Luke's Medical Center" 
                value={currentEmployer}
                onChange={(e) => setCurrentEmployer(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 placeholder-slate-600" 
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                English Proficiency Baseline:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(['A1-A2', 'B1-B2', 'C1-C2', 'Native'] as EnglishProficiency[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setEnglishLevel(level)}
                    className={`py-2 px-3 rounded-xl border text-xs font-medium transition-all duration-300 text-center active:scale-95 cursor-pointer outline-none ${
                      englishLevel === level
                        ? 'border-cyan-500 bg-cyan-500/10 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.15)] font-semibold'
                        : 'border-white/5 bg-white/[0.02] text-slate-400 hover:border-white/10 hover:text-slate-300'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* E. BOTTOM STEP-NAVIGATION BAR (DUAL CTA CONTROLS) */}
          <div className="flex items-center justify-between pt-4 gap-4 !mt-8">
            <button 
              type="button"
              onClick={navigateToStepOne}
              className="w-1/2 bg-white/5 hover:bg-white/10 text-slate-300 font-medium rounded-xl py-3 border border-white/10 transition-all text-xs text-center uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer outline-none"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Previous Step
            </button>
            
            <button 
              type="submit"
              className="w-1/2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs rounded-xl py-3 transition-all text-center uppercase tracking-tight shadow-[0_4px_20px_rgba(14,116,144,0.25)] hover:shadow-[0_4px_25px_rgba(14,116,144,0.45)] flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer outline-none border-0"
            >
              Next: Launch Document Vault
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

        </form>

      </div>
    </div>
  );
}