'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { newPassword, portalParam } from '@/lib/contracts/auth';
import { FORGOT_PASSWORD, LOGIN_FOR_PORTAL } from '@/lib/routes';
import { setNewPassword } from '@/lib/auth-client';
import { Button, Field } from '@/components/ui';
import { AuthLayout } from '@/components/AuthLayout';

// Opened from the reset email: /auth/callback has already turned the
// link into a session cookie.
export default function ResetPasswordPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const portal = portalParam(use(searchParams).portal);
  const login = LOGIN_FOR_PORTAL[portal];
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const check = newPassword.safeParse(password);
    if (!check.success) {
      setError(check.error.issues[0].message);
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setLoading(true);
    setError('');
    const result = await setNewPassword(password);
    setLoading(false);
    if (!result.ok) {
      setExpired(result.status === 401);
      setError(result.message);
      return;
    }
    setDone(true);
  };

  return (
    <AuthLayout
      eyebrow="Password reset"
      title="Set a new password"
      intro="Choose a password you have not used here before."
      aside={
        <div className="flex flex-col gap-3">
          <p className="text-eyebrow uppercase opacity-80">Rules</p>
          <ul className="flex flex-col gap-2 text-sm">
            <li>At least 10 characters.</li>
            <li>An uppercase letter, a lowercase letter and a number.</li>
          </ul>
        </div>
      }
    >
      {done ? (
        <div role="status" className="flex flex-col gap-4">
          <p className="text-base">
            Your password is changed and every device is signed out.
          </p>
          <Link href={login}
            className="font-medium text-accent hover:underline">
            Sign in with the new password
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <Field
            id="new-password"
            type="password"
            label="New password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Field
            id="confirm-password"
            type="password"
            label="Repeat new password"
            required
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}{' '}
              {expired && (
                <Link href={`${FORGOT_PASSWORD}?portal=${portal}`}
                  className="font-medium text-accent hover:underline">
                  Send a new link
                </Link>
              )}
            </p>
          )}
          <Button type="submit" block loading={loading}
            className="self-start">
            Change password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
