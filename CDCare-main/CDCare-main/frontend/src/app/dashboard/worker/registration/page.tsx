'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LOGIN, PRIVACY, TERMS, WORKER_CONSENT } from '@/lib/routes';
import { signUpWorker } from '@/lib/auth-client';
import {
  Stethoscope,
  HeartHandshake,
  GraduationCap,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
  Mail,
} from 'lucide-react';
import { Button, Field, cn } from '@/components/ui';
import { WorkerFlowLayout } from '../WorkerFlowLayout';
import { saveChosenProfession } from '../worker-data';

const ROLES = [
  {
    id: 'nurse',
    label: 'Registered nurse',
    detail: 'PRC licensed',
    Icon: Stethoscope,
  },
  {
    id: 'caregiver',
    label: 'Caregiver',
    detail: 'TESDA NC II',
    Icon: HeartHandshake,
  },
  {
    id: 'student',
    label: 'Student',
    detail: 'Graduating or upskilling',
    Icon: GraduationCap,
  },
] as const;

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
    // The profession starts the first application (OD-21).
    saveChosenProfession(selectedRole);
    setShowEmailConfirmModal(true);
  };

  // Action after confirming email / clicking continue
  const handleProceedToProfileSetup = () => {
    setShowEmailConfirmModal(false);
    // Consent comes before any personal details (D-11).
    router.push(WORKER_CONSENT);
  };


  const rules = [
    { ok: validations.minChar, text: 'At least 10 characters' },
    { ok: validations.hasUpper, text: 'One uppercase letter' },
    { ok: validations.hasNumber, text: 'One number' },
    { ok: validations.hasSpecial, text: 'One symbol' },
  ];

  return (
    <WorkerFlowLayout
      step={1}
      eyebrow="Step 1 of 3"
      title="Create your account"
      intro="You will use this to upload documents and follow your review."
      headerActions={
        <Link
          href={LOGIN}
          className="flex min-h-11 items-center rounded-control px-2 text-sm font-medium text-accent hover:underline"
        >
          Sign in
        </Link>
      }
      aside={
        <div className="flex flex-col gap-4">
          <p className="text-eyebrow uppercase opacity-80">What comes next</p>
          <ol className="flex flex-col gap-3 text-sm">
            <li>1. Confirm your email.</li>
            <li>2. Agree to the privacy notice and Terms.</li>
            <li>3. Add your personal details.</li>
            <li>4. Upload your passport, licence and certificates.</li>
          </ol>
          <p className="mt-2 text-sm opacity-80">
            Your documents are only seen by the CD Care review team.
          </p>
        </div>
      }
    >
      <fieldset className="mb-6">
        <legend className="mb-3 text-sm font-medium">I am a</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {ROLES.map(({ id, label, detail, Icon }) => {
            const active = selectedRole === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedRole(id)}
                className={cn(
                  'flex min-h-16 items-center gap-3 rounded-control border p-4 text-left',
                  'transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                  active
                    ? 'border-accent bg-info-soft'
                    : 'border-line-strong hover:bg-neutral-soft',
                )}
              >
                <Icon
                  aria-hidden
                  strokeWidth={1.75}
                  className={cn('size-5 shrink-0', active ? 'text-accent' : 'text-ink-muted')}
                />
                <span className="flex flex-col">
                  <span className="font-medium">{label}</span>
                  <span className="text-sm text-ink-muted">{detail}</span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <form onSubmit={handleSignUpSubmit} className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field
            id="email"
            type="email"
            label="Email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            id="username"
            label="Username"
            required
            autoComplete="username"
            hint="No spaces"
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="password" className="text-sm font-medium">
            Password <span className="text-ink-muted">(required)</span>
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="new-password"
              aria-describedby="password-rules"
              value={password}
              onChange={(e) => setPassword(e.target.value.replace(/\s+/g, ''))}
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
          <ul
            id="password-rules"
            className="grid grid-cols-1 gap-1.5 pt-1 text-sm sm:grid-cols-2"
          >
            {rules.map((r) => (
              <li
                key={r.text}
                className={cn(
                  'flex items-center gap-2',
                  r.ok && isPasswordTyping ? 'text-ok' : 'text-ink-muted',
                )}
              >
                {r.ok && isPasswordTyping ? (
                  <CheckCircle2 aria-hidden className="size-4" />
                ) : (
                  <Circle aria-hidden className="size-4" />
                )}
                {r.text}
                <span className="sr-only">{r.ok ? ' (met)' : ' (not met)'}</span>
              </li>
            ))}
          </ul>
        </div>

        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}

        <Button type="submit" block loading={loading} className="self-start">
          Create account
        </Button>
        <p className="text-sm text-ink-muted">
          Read our{' '}
          <Link href={PRIVACY} className="font-medium text-accent underline-offset-4 hover:underline">
            privacy notice
          </Link>{' '}
          and{' '}
          <Link href={TERMS} className="font-medium text-accent underline-offset-4 hover:underline">
            Terms of use
          </Link>
          . You will be asked to agree to them before you add any
          personal details.
        </p>
      </form>

      {showEmailConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
        >
          <div className="w-full max-w-md rounded-card bg-surface p-6 text-ink motion-safe:animate-[pop_180ms_ease-out] sm:p-8">
            <Mail aria-hidden className="size-6 text-accent" strokeWidth={1.5} />
            <h2 id="confirm-title" className="mt-4 font-display text-headline">
              Check your email
            </h2>
            <p className="mt-2 text-base text-ink-muted">
              We sent a confirmation link to{' '}
              <span className="font-medium text-ink">{email}</span>. Open it
              to confirm your account, then continue here.
            </p>
            <Button
              block
              className="mt-6 w-full sm:w-full"
              onClick={handleProceedToProfileSetup}
            >
              Continue
            </Button>
          </div>
        </div>
      )}
    </WorkerFlowLayout>
  );
}
