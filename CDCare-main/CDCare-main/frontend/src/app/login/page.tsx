'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { WORKER_REGISTRATION, FORGOT_PASSWORD } from '@/lib/routes';
import { afterSignIn, signIn } from '@/lib/auth-client';
import { Eye, EyeOff } from 'lucide-react';
import { Button, Field } from '@/components/ui';
import { AuthLayout } from '@/components/AuthLayout';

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
    <AuthLayout
      eyebrow="Nurses, caregivers and students"
      title="Sign in"
      intro="Check your documents and follow your review."
      aside={
        <div className="flex flex-col gap-3">
          <p className="text-eyebrow uppercase opacity-80">In your account</p>
          <ul className="flex flex-col gap-2 text-sm">
            <li>See which documents are verified or need a new file.</li>
            <li>Read the reviewer&apos;s reason when something is sent back.</li>
          </ul>
        </div>
      }
      footer={
        <>
          No account yet?{' '}
          <Link
            href={WORKER_REGISTRATION}
            className="font-medium text-accent hover:underline"
          >
            Create one
          </Link>
        </>
      }
    >
      <form onSubmit={handleLoginSubmit} className="flex flex-col gap-5">
        <Field
          id="email"
          type="email"
          label="Email"
          required
          autoComplete="username"
          value={email}
          onChange={(e) => handleNoSpacesChange(e, setEmail)}
        />
        <div className="flex flex-col gap-2">
          <label htmlFor="password" className="text-sm font-medium">
            Password <span className="text-ink-muted">(required)</span>
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => handleNoSpacesChange(e, setPassword)}
              className="min-h-12 w-full rounded-control border border-line-strong bg-surface pr-12 pl-4 text-base focus-visible:outline-2 focus-visible:outline-accent"
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword(!showPassword)}
              className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-control text-ink-muted hover:text-ink"
            >
              {showPassword ? (
                <EyeOff aria-hidden className="size-5" />
              ) : (
                <Eye aria-hidden className="size-5" />
              )}
            </button>
          </div>
        </div>
        <Link
          href={`${FORGOT_PASSWORD}?portal=worker`}
          className="self-start text-sm font-medium text-accent hover:underline"
        >
          Forgot password?
        </Link>
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
        <Button type="submit" block loading={loading} className="self-start">
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
