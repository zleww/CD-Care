'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Building2, Mail, Lock, Phone, ArrowRight, ArrowLeft } from 'lucide-react';

export default function HealthcareSignupPage() {
  const router = useRouter();
  const [facilityName, setFacilityName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  const handleHealthcareSignup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!facilityName || !email || !password) return;

    // Simulate account creation and redirect directly to Healthcare Portal
    router.push('/dashboard/healthcare');
  };

  return (
    <div className="min-h-screen bg-[#060b19] text-white flex items-center justify-center p-6 relative overflow-hidden font-sans">
      {/* Background Ambient Glow */}
      <div className="absolute top-[-10%] right-[-10%] w-[50vw] h-[50vw] rounded-full bg-emerald-600/10 blur-[120px] pointer-events-none" />

      <div className="w-full max-w-md bg-slate-900/80 border border-white/10 rounded-3xl p-8 space-y-6 relative z-10 shadow-2xl backdrop-blur-md">
        
        {/* TOP NAVIGATION: Back to Main Site */}
        <button
          type="button"
          onClick={() => router.push('/')}
          className="text-slate-400 hover:text-white text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Main Site
        </button>

        {/* Header */}
        <div className="text-center space-y-2">
          <div className="flex items-center justify-center gap-2 mb-1">
            <Image src="/logo.png" alt="CDCare Logo" width={32} height={32} className="object-contain" />
            <span className="font-bold text-lg text-white">CDCare</span>
          </div>
          <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
            Institutional Partner Access
          </span>
          <h2 className="text-xl font-bold text-white pt-1">Register Healthcare Facility</h2>
          <p className="text-xs text-slate-400">Join CDCare to post vacancies and access pre-verified talent pools.</p>
        </div>

        {/* Registration Form */}
        <form onSubmit={handleHealthcareSignup} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-400 mb-1 font-medium">Facility / Hospital Name</label>
            <div className="relative">
              <Building2 className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                placeholder="e.g. St. Jude International Hospital"
                value={facilityName}
                onChange={(e) => setFacilityName(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1 font-medium">Corporate Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                placeholder="recruitment@facility.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1 font-medium">Contact Phone Number</label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="tel"
                placeholder="+1 (555) 000-0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1 font-medium">Account Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg shadow-emerald-600/20 mt-2"
          >
            Create Partner Account <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* BOTTOM NAVIGATION: Route to Healthcare Login */}
        <div className="text-center pt-2 border-t border-white/10 text-xs">
          <p className="text-slate-400">
            Already registered?{' '}
            <button
              type="button"
              onClick={() => router.push('/dashboard/healthcare/login')}
              className="text-emerald-400 hover:underline font-semibold cursor-pointer"
            >
              Sign In Here
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}