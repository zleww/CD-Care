'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { WORKER_REGISTRATION } from '@/lib/routes';
import { afterSignIn, signIn } from '@/lib/auth-client';
import { 
  Mail, 
  Lock, 
  ArrowRight,
  Eye,
  EyeOff,
  ChevronLeft
} from 'lucide-react';

export default function WorkerLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const handleNoSpacesChange = (e: React.ChangeEvent<HTMLInputElement>, setter: (val: string) => void) => {
    setter(e.target.value.replace(/\s+/g, ''));
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    setLoading(true);
    setError('');
    const result = await signIn(email, password, 'worker');
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.replace(afterSignIn(result.data.redirectTo));
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4 md:p-8 bg-[#060b19] relative overflow-hidden font-sans select-none">
      
      {/* Background Layers */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-cyan-600/10 blur-[120px] mix-blend-screen animate-pulse" style={{ animationDuration: '8s' }} />
        <div className="absolute bottom-[-10%] right-[-10%] w-[45vw] h-[45vw] rounded-full bg-cyan-500/10 blur-[100px] mix-blend-screen animate-pulse" style={{ animationDuration: '10s' }} />
      </div>

      {/* Main Glassmorphic Container Card */}
      <div className="relative z-10 w-full max-w-md rounded-3xl p-8 md:p-10 space-y-6 glass-panel animate-fade-in text-white font-normal tracking-wide">
        
        {/* Back Navigation Button */}
        <Link 
          href="/" 
          className="absolute top-6 left-6 flex items-center gap-1 text-slate-400 hover:text-white transition-colors text-xs font-medium cursor-pointer"
        >
          <ChevronLeft size={14} />
          Back to Home
        </Link>

        {/* Branding Layout */}
        <div className="flex flex-col items-center justify-center space-y-2 text-center pt-6">
          <div className="flex items-center justify-center space-x-3">
            <Image 
              src="/logo.png" 
              alt="CDCare Platform Logo" 
              width={40} 
              height={30} 
              className="object-contain filter drop-shadow-[0_0_8px_rgba(56,189,248,0.25)]"
              priority 
            />
            <span className="text-white text-2xl font-medium tracking-wide">CDCare</span>
          </div>
          <h2 className="text-white text-xl font-semibold tracking-tight block pt-1 m-0">Welcome Back</h2>
          <p className="text-slate-400 text-xs font-medium max-w-xs mx-auto leading-relaxed m-0">
            Sign in to manage your credential vault and monitor live verification timelines.
          </p>
        </div>

        <hr className="border-white/5 !my-2" />

        {/* Login Form */}
        <form onSubmit={handleLoginSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Email Address</label>
            <div className="relative">
              <input 
                type="email" 
                required
                placeholder="name@institution.com" 
                value={email}
                onChange={(e) => handleNoSpacesChange(e, setEmail)}
                className="w-full glass-input rounded-xl pl-10 pr-4 py-3 text-xs text-white focus:outline-none placeholder-slate-600 border-0 bg-transparent" 
              />
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Password</label>
              <button 
                type="button"
                onClick={() => alert('Password recovery link dispatched.')}
                className="text-[10px] text-cyan-400 hover:text-cyan-300 font-medium tracking-tight bg-transparent border-0 cursor-pointer p-0 outline-none"
              >
                Forgot Password?
              </button>
            </div>
            <div className="relative">
              <input 
                type={showPassword ? 'text' : 'password'} 
                required
                placeholder="••••••••" 
                value={password}
                onChange={(e) => handleNoSpacesChange(e, setPassword)}
                className="w-full glass-input rounded-xl pl-10 pr-10 py-3 text-xs text-white focus:outline-none placeholder-slate-600 border-0 bg-transparent" 
              />
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 bg-transparent border-0 cursor-pointer p-0 outline-none"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && <p role="alert" className="text-red-400 text-xs">{error}</p>}
          <div className="pt-2">
            <button 
              type="submit"
              disabled={loading || !email || !password}
              className={`w-full bg-cyan-700 hover:bg-cyan-600 text-white font-semibold text-sm rounded-xl py-3.5 transition-all duration-300 text-center uppercase tracking-tight flex items-center justify-center gap-2 border-0 outline-none ${
                loading || !email || !password ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer active:scale-[0.98]'
              }`}
            >
              {loading ? 'Authenticating...' : 'Sign In to Portal'}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </form>

        <div className="text-center pt-2">
          <p className="text-slate-400 text-xs m-0">
            Don&apos;t have an account?{' '}
            <button 
              type="button"
              onClick={() => router.push(WORKER_REGISTRATION)}
              className="text-cyan-400 hover:text-cyan-300 font-semibold tracking-tight transition-colors bg-transparent border-0 cursor-pointer p-0 ml-0.5 outline-none"
            >
              Register Account
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}