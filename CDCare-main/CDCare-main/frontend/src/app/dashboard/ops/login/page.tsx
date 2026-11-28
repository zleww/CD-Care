'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { afterSignIn, signIn } from '@/lib/auth-client';
import { ShieldCheck, Mail, Lock, ArrowRight, ArrowLeft } from 'lucide-react';

export default function OpsLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleOpsLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || loading) return;

    setLoading(true);
    setError('');
    const result = await signIn(email, password, 'ops');
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.replace(afterSignIn(result.data.redirectTo));
  };

  return (
    <div className="min-h-screen bg-[#060b19] text-white flex items-center justify-center p-6 relative overflow-hidden font-sans">
      {/* Background Ambient Light */}
      <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-indigo-600/10 blur-[120px] pointer-events-none" />

      <div className="w-full max-w-md bg-slate-900/80 border border-white/10 rounded-3xl p-8 space-y-6 relative z-10 shadow-2xl backdrop-blur-md">
        
        {/* Back to Home Button */}
        <button
          onClick={() => router.push('/')}
          className="text-slate-400 hover:text-white text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Main Site
        </button>

        {/* Branding & Header */}
        <div className="text-center space-y-2">
          <div className="flex items-center justify-center gap-2 mb-1">
            <Image src="/logo.png" alt="CDCare Logo" width={32} height={32} className="object-contain" />
            <span className="font-bold text-lg text-white">CDCare Ops</span>
          </div>
          <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-purple-400 bg-purple-500/10 px-3 py-1 rounded-full border border-purple-500/20">
            Internal Operations Portal
          </span>
          <h2 className="text-xl font-bold text-white pt-1">Staff Authentication</h2>
          <p className="text-xs text-slate-400">Enter authorized staff credentials to access candidate verification queues.</p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleOpsLogin} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-400 mb-1 font-medium">Staff Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                placeholder="ops.admin@cdcare.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-white focus:outline-none focus:border-purple-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1 font-medium">Security Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-white focus:outline-none focus:border-purple-500"
              />
            </div>
          </div>

          {error && <p role="alert" className="text-red-400 text-xs">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg shadow-purple-600/20 mt-2"
          >
            Access Verification Console <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="text-center pt-2 border-t border-white/10 text-[11px] text-slate-500">
          Unprovisioned access attempts are monitored and logged for security compliance.
        </div>
      </div>
    </div>
  );
}