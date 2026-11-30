'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HEALTHCARE_LOGIN } from '@/lib/routes';
import { Button, Field } from '@/components/ui';
import { AuthLayout } from '@/components/AuthLayout';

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
    <AuthLayout
      portal="Employers"
      eyebrow="Hospitals and care homes"
      title="Register your facility"
      intro="Post openings and reach candidates with checked documents."
      aside={
        <div className="flex flex-col gap-3">
          <p className="text-eyebrow uppercase opacity-80">After you register</p>
          <ol className="flex flex-col gap-2 text-sm">
            <li>1. You post your first opening.</li>
            <li>2. Candidates see it on the public job board.</li>
            <li>3. CD Care Ops arranges introductions.</li>
          </ol>
        </div>
      }
      footer={
        <>
          Already registered?{' '}
          <Link
            href={HEALTHCARE_LOGIN}
            className="font-medium text-accent hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleHealthcareSignup} className="flex flex-col gap-5">
        <Field
          id="facility"
          label="Facility or hospital name"
          required
          autoComplete="organization"
          value={facilityName}
          onChange={(e) => setFacilityName(e.target.value)}
        />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field
            id="hc-email"
            type="email"
            label="Work email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            id="hc-phone"
            type="tel"
            label="Phone"
            autoComplete="tel"
            inputMode="tel"
            hint="Include the country code"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        <Field
          id="hc-password"
          type="password"
          label="Password"
          required
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" block className="self-start">
          Create employer account
        </Button>
      </form>
    </AuthLayout>
  );
}
