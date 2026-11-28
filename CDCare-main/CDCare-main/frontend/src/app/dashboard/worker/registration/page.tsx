'use client';

import React, { useState, useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { WORKER_PROFILE_SETUP, LOGIN } from '@/lib/routes';
import { signUpWorker } from '@/lib/auth-client';
import { 
  Stethoscope, 
  HeartHandshake, 
  GraduationCap, 
  Eye, 
  EyeOff, 
  CheckCircle2, 
  XCircle, 
  ArrowLeft,
  ArrowRight,
  Mail,
  Check
} from 'lucide-react';

type Role = 'nurse' | 'caregiver' | 'student';

export default function WorkerRegisterPage() {
  const router = useRouter();

  // Form & Interaction States
  const [selectedRole, setSelectedRole] = useState<Role>('nurse');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showEmailConfirmModal, setShowEmailConfirmModal] = useState<boolean>(false);

  // Form Inputs
  const [email, setEmail] = useState<string>('');
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  const isPasswordTyping = password.length > 0;

  // Real-time Password Strength Validations
  const validations = useMemo(() => {
    return {
      minChar: password.length >= 10,
      hasUpper: /[A-Z]/.test(password),
      hasNumber: /[0-9]/.test(password),
      hasSpecial: /[!@#$%^&*(),.?":{}|<>]/.test(password),
    };
  }, [password]);

  // Intermediary Trigger for Email Confirmation Screen
  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !username || !password || loading) return;

    setLoading(true);
    setError('');
    const result = await signUpWorker({
      email,
      password,
      displayName: username,
    });
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    // Open Intermediary Email Confirmation Modal
    setShowEmailConfirmModal(true);
  };

  // Action after confirming email / clicking continue
  const handleProceedToProfileSetup = () => {
    setShowEmailConfirmModal(false);
    router.push(WORKER_PROFILE_SETUP);
  };

  // Direct Navigation Handler for Step 2 Progress Node
  const handleNavigateToStepTwo = () => {
    router.push(WORKER_PROFILE_SETUP);
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center p-4 md:p-8 bg-[#070d1e] text-white font-sans overflow-hidden select-none">
      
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

      {/* REGISTRATION CARD CONTAINER */}
      <div className="w-full max-w-xl bg-slate-900/80 border border-white/10 rounded-3xl p-6 md:p-8 space-y-6 relative z-10 shadow-2xl backdrop-blur-md">
        
        {/* TOP NAVIGATION: BACK TO HOME */}
        <div className="flex justify-between items-center">
          <button
            type="button"
            onClick={() => router.push('/')}
            className="text-slate-400 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer group"
          >
            <ArrowLeft className="w-4 h-4 text-cyan-400 group-hover:-translate-x-1 transition-transform" />
            Back to Main Site
          </button>

          <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 bg-cyan-500/10 px-3 py-1 rounded-full border border-cyan-500/20">
            Candidate Intake
          </span>
        </div>

        {/* STEP PROGRESS TRACKER WITH CLICKABLE NODE 2 */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-4">
          
          {/* Step 1 Node (Active Current Node) */}
          <div className="flex flex-col items-center space-y-1 flex-1">
            <div className="w-8 h-8 rounded-full bg-cyan-500 text-black font-extrabold text-xs flex items-center justify-center shadow-lg shadow-cyan-500/30">
              1
            </div>
            <span className="text-[11px] font-bold text-cyan-400 text-center tracking-wide">Account</span>
          </div>

          <div className="h-[2px] w-8 bg-white/10 shrink-0" />

          {/* Step 2 Node (Clickable Navigation Button to Profile Setup) */}
          <button
            type="button"
            onClick={handleNavigateToStepTwo}
            className="flex flex-col items-center space-y-1 flex-1 group transition-all cursor-pointer outline-none bg-transparent border-0 p-0"
          >
            <div className="w-8 h-8 rounded-full bg-white/[0.05] border border-white/10 flex items-center justify-center font-semibold text-xs text-slate-500 group-hover:border-cyan-500/50 group-hover:text-cyan-400 group-hover:shadow-[0_0_10px_rgba(14,165,233,0.2)] transition-all">
              2
            </div>
            <span className="text-[11px] font-semibold text-slate-500 text-center tracking-wide group-hover:text-cyan-400 transition-colors">Profile</span>
          </button>

          <div className="h-[2px] w-8 bg-white/10 shrink-0" />

          {/* Step 3 Node */}
          <div className="flex flex-col items-center space-y-1 flex-1">
            <div className="w-8 h-8 rounded-full bg-white/[0.05] border border-white/10 flex items-center justify-center font-semibold text-xs text-slate-500">
              3
            </div>
            <span className="text-[11px] font-medium text-slate-500 text-center tracking-wide">Vault</span>
          </div>
        </div>

        {/* BRANDING HEADER */}
        <div className="space-y-1.5 text-center">
          <div className="flex items-center justify-center space-x-2.5 mb-1">
            <Image
              src="/logo.png"
              alt="CDCare Platform Logo"
              width={36}
              height={36}
              className="object-contain filter drop-shadow-[0_0_8px_rgba(56,189,248,0.25)]"
              priority
            />
            <h1 className="text-white text-xl font-bold tracking-wide">CDCare</h1>
          </div>
          <h2 className="text-white text-2xl font-semibold tracking-tight block pt-1">Candidate Registration</h2>
          <p className="text-slate-400 text-xs font-medium max-w-sm mx-auto leading-relaxed">
            Create your account to start building your verified credential vault.
          </p>
        </div>

        {/* ROLE SELECTION MATRIX */}
        <div className="space-y-2">
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Select Your Professional Specialization:
          </label>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            
            {/* Nurse Card */}
            <button
              type="button"
              onClick={() => setSelectedRole('nurse')}
              className={`p-3.5 rounded-2xl border text-left transition-all duration-300 cursor-pointer outline-none flex flex-col justify-between space-y-2 ${
                selectedRole === 'nurse'
                  ? 'border-cyan-500 bg-cyan-500/10 shadow-[0_0_15px_rgba(6,182,212,0.2)] text-white'
                  : 'border-white/10 bg-white/[0.02] hover:border-white/20 text-slate-400'
              }`}
            >
              <div className={`p-2 rounded-xl w-fit ${selectedRole === 'nurse' ? 'bg-cyan-500 text-black' : 'bg-white/5 text-slate-400'}`}>
                <Stethoscope className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-xs text-white block">Registered Nurse</span>
                <span className="text-[10px] text-slate-400">Licensed BSN Candidate</span>
              </div>
            </button>

            {/* Caregiver Card */}
            <button
              type="button"
              onClick={() => setSelectedRole('caregiver')}
              className={`p-3.5 rounded-2xl border text-left transition-all duration-300 cursor-pointer outline-none flex flex-col justify-between space-y-2 ${
                selectedRole === 'caregiver'
                  ? 'border-cyan-500 bg-cyan-500/10 shadow-[0_0_15px_rgba(6,182,212,0.2)] text-white'
                  : 'border-white/10 bg-white/[0.02] hover:border-white/20 text-slate-400'
              }`}
            >
              <div className={`p-2 rounded-xl w-fit ${selectedRole === 'caregiver' ? 'bg-cyan-500 text-black' : 'bg-white/5 text-slate-400'}`}>
                <HeartHandshake className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-xs text-white block">Caregiver</span>
                <span className="text-[10px] text-slate-400">NC II Certified Specialist</span>
              </div>
            </button>

            {/* Student Card */}
            <button
              type="button"
              onClick={() => setSelectedRole('student')}
              className={`p-3.5 rounded-2xl border text-left transition-all duration-300 cursor-pointer outline-none flex flex-col justify-between space-y-2 ${
                selectedRole === 'student'
                  ? 'border-cyan-500 bg-cyan-500/10 shadow-[0_0_15px_rgba(6,182,212,0.2)] text-white'
                  : 'border-white/10 bg-white/[0.02] hover:border-white/20 text-slate-400'
              }`}
            >
              <div className={`p-2 rounded-xl w-fit ${selectedRole === 'student' ? 'bg-cyan-500 text-black' : 'bg-white/5 text-slate-400'}`}>
                <GraduationCap className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-xs text-white block">Undergrad Student</span>
                <span className="text-[10px] text-slate-400">Graduating / Upskilling</span>
              </div>
            </button>

          </div>
        </div>

        {/* REGISTRATION FORM */}
        <form onSubmit={handleSignUpSubmit} className="space-y-4 text-xs">
          
          <div>
            <label className="block text-slate-400 mb-1 font-medium">Email Address</label>
            <input
              type="email"
              required
              placeholder="candidate@domain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1 font-medium">Username</label>
            <input
              type="text"
              required
              placeholder="e.g. nurse_janedoe"
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1 font-medium">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value.replace(/\s+/g, ''))}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-4 pr-10 py-2.5 text-white focus:outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* REAL-TIME PASSWORD VALIDATIONS */}
          {isPasswordTyping && (
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2 text-[11px]">
              <span className="font-semibold text-slate-300 block">Password Requirements:</span>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5">
                  {validations.minChar ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span className={validations.minChar ? 'text-emerald-400' : 'text-slate-400'}>At least 10 characters</span>
                </div>

                <div className="flex items-center gap-1.5">
                  {validations.hasUpper ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span className={validations.hasUpper ? 'text-emerald-400' : 'text-slate-400'}>One uppercase letter</span>
                </div>

                <div className="flex items-center gap-1.5">
                  {validations.hasNumber ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span className={validations.hasNumber ? 'text-emerald-400' : 'text-slate-400'}>One numeric digit</span>
                </div>

                <div className="flex items-center gap-1.5">
                  {validations.hasSpecial ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span className={validations.hasSpecial ? 'text-emerald-400' : 'text-slate-400'}>One special symbol</span>
                </div>
              </div>
            </div>
          )}

          {error && <p role="alert" className="text-red-400 text-xs">{error}</p>}
          {/* SIGN UP CTA */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg shadow-cyan-600/20 pt-2"
          >
            Create Candidate Account <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* LOGIN REDIRECT LINK */}
        <div className="text-center pt-2 border-t border-white/10 text-xs">
          <p className="text-slate-400">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => router.push(LOGIN)}
              className="text-cyan-400 hover:underline font-semibold cursor-pointer"
            >
              Sign In Here
            </button>
          </p>
        </div>

      </div>

      {/* --- INTERMEDIARY EMAIL CONFIRMATION POPUP SCREEN --- */}
      {showEmailConfirmModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-[#0b1329] border border-cyan-500/30 rounded-3xl p-6 md:p-8 w-full max-w-md space-y-6 text-center shadow-2xl relative">
            
            <div className="w-16 h-16 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 mx-auto">
              <Mail className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-400 bg-cyan-500/10 px-3 py-1 rounded-full border border-cyan-500/20">
                Verification Email Sent
              </span>
              <h3 className="text-xl font-bold text-white pt-1">Check Your Inbox</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                We&apos;ve dispatched a confirmation link to <span className="text-cyan-300 font-semibold">{email}</span> to verify your candidate registration.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 text-left space-y-2 text-[11px] text-slate-400">
              <p className="flex items-center gap-2 text-slate-200 font-semibold">
                <Check className="w-4 h-4 text-emerald-400" /> Bot Protection Enforced
              </p>
              <p className="pl-6">Confirming your email secures your candidate vault and verifies your intake identity before profile submission.</p>
            </div>

            <div className="space-y-2 pt-2">
              <button
                onClick={handleProceedToProfileSetup}
                className="w-full py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-cyan-600/30 cursor-pointer transition-all flex items-center justify-center gap-2"
              >
                Proceed to Profile Setup <ArrowRight className="w-4 h-4" />
              </button>
            </div>

          </div>
        </div>
      )}

    </main>
  );
}