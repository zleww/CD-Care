'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { portalParam } from '@/lib/contracts/auth';
import { LOGIN_FOR_PORTAL } from '@/lib/routes';
import { requestPasswordReset } from '@/lib/auth-client';
import { Button, Field } from '@/components/ui';
import { AuthLayout } from '@/components/AuthLayout';

export default function ForgotPasswordPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const portal = portalParam(use(searchParams).portal);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || loading) return;
    setLoading(true);
    setError('');
    const result = await requestPasswordReset(email, portal);
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSent(true);
  };

  return (
    <AuthLayout
      eyebrow="Password reset"
      title="Forgot your password?"
      intro="We will email you a link to set a new one."
      aside={
        <div className="flex flex-col gap-3">
          <p className="text-eyebrow uppercase opacity-80">Good to know</p>
          <ul className="flex flex-col gap-2 text-sm">
            <li>Open the link in this browser, within one hour.</li>
            <li>After the reset, every device is signed out.</li>
          </ul>
        </div>
      }
      footer={
        <>
          Remembered it?{' '}
          <Link
            href={LOGIN_FOR_PORTAL[portal]}
            className="font-medium text-accent hover:underline"
          >
            Back to sign in
          </Link>
        </>
      }
    >
      {sent ? (
        <p role="status" className="text-base">
          If an account uses {email}, a reset link is on its way. Check
          your inbox and spam folder.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <Field
            id="reset-email"
            type="email"
            label="Email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value.trim())}
          />
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
          <Button type="submit" block loading={loading}
            className="self-start">
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
