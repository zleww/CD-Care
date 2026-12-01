'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { afterSignIn, signIn } from '@/lib/auth-client';
import { HEALTHCARE_SIGNUP, FORGOT_PASSWORD } from '@/lib/routes';
import { Button, Field } from '@/components/ui';
import { AuthLayout } from '@/components/AuthLayout';

export default function HealthcareLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleHealthcareLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || loading) return;

    setLoading(true);
    setError('');
    const result = await signIn(email, password, 'employer');
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.replace(afterSignIn(result.data.redirectTo));
  };

  return (
    <AuthLayout
      portal="Employers"
      eyebrow="Hospitals and care homes"
      title="Employer sign in"
      intro="Post openings and view verified candidates."
      aside={
        <div className="flex flex-col gap-3">
          <p className="text-eyebrow uppercase opacity-80">What you get</p>
          <ul className="flex flex-col gap-2 text-sm">
            <li>Browse candidate profiles (sample data during the pilot).</li>
            <li>One place to post openings and follow applications.</li>
          </ul>
        </div>
      }
      footer={
        <>
          New here?{' '}
          <Link
            href={HEALTHCARE_SIGNUP}
            className="font-medium text-accent hover:underline"
          >
            Register your facility
          </Link>
        </>
      }
    >
      <form onSubmit={handleHealthcareLogin} className="flex flex-col gap-5">
        <Field
          id="hc-email"
          type="email"
          label="Work email"
          required
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          id="hc-password"
          type="password"
          label="Password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Link
          href={`${FORGOT_PASSWORD}?portal=employer`}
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
