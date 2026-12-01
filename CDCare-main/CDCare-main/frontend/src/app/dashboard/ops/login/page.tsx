'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FORGOT_PASSWORD } from '@/lib/routes';
import { afterSignIn, signIn } from '@/lib/auth-client';
import { Button, Field } from '@/components/ui';
import { AuthLayout } from '@/components/AuthLayout';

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
    <AuthLayout
      portal="Ops"
      eyebrow="Staff only"
      title="Ops sign in"
      intro="Review applicants and their documents."
      aside={
        <div className="flex flex-col gap-3">
          <p className="text-eyebrow uppercase opacity-80">Before you start</p>
          <p className="text-sm">
            Accounts are created by an admin.
          </p>
          <p className="text-sm opacity-80">
            Lost access? Ask your admin to check your role.
          </p>
        </div>
      }
    >
      <form onSubmit={handleOpsLogin} className="flex flex-col gap-5">
        <Field
          id="ops-email"
          type="email"
          label="Work email"
          required
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          id="ops-password"
          type="password"
          label="Password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Link
          href={`${FORGOT_PASSWORD}?portal=ops`}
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
