'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { WORKER_REGISTRATION, WORKER_UPLOAD_CREDENTIALS } from '@/lib/routes';
import { Minus, Plus } from 'lucide-react';
import {
  Button,
  DateField,
  Field,
  SelectField,
  cn,
  todayIso,
} from '@/components/ui';
import { WorkerFlowLayout } from '../WorkerFlowLayout';
import { PhoneStepNav, usePhoneSteps } from '../PhoneSteps';

const GENDERS = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
];
const NATIONALITIES = [
  { value: 'filipino', label: 'Filipino' },
  { value: 'german', label: 'German' },
  { value: 'british', label: 'British' },
  { value: 'australian', label: 'Australian' },
];
const TITLES = [
  { value: 'nurse', label: 'Registered nurse (BSN)' },
  { value: 'caregiver', label: 'Caregiver' },
  { value: 'allied', label: 'Student or allied health' },
];
const LEVELS: EnglishProficiency[] = ['A1-A2', 'B1-B2', 'C1-C2', 'Native'];

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="font-display text-title">{children}</h2>;
}

type EnglishProficiency = 'A1-A2' | 'B1-B2' | 'C1-C2' | 'Native';

export default function ProfileSetupPage() {
  const router = useRouter();
  const steps = usePhoneSteps(['Personal details', 'Work experience']);

  // Client-side tracking state variables matching the required form controls
  const [firstName, setFirstName] = useState<string>('');
  const [middleName, setMiddleName] = useState<string>('');
  const [lastName, setLastName] = useState<string>('');
  const [dateOfBirth, setDateOfBirth] = useState<string>('');
  const [gender, setGender] = useState<string>('female');
  const [nationality, setNationality] = useState<string>('filipino');
  const [address, setAddress] = useState<string>('');
  const [contactNumber, setContactNumber] = useState<string>('');

  // Professional Metadata State (Target Relocation removed - managed in Vault)
  const [professionalTitle, setProfessionalTitle] = useState<string>('nurse');
  const [yearsOfExperience, setYearsOfExperience] = useState<number>(3);
  const [currentEmployer, setCurrentEmployer] = useState<string>('');
  const [englishLevel, setEnglishLevel] = useState<EnglishProficiency>('B1-B2');

  // Bounded numeric stepper controls for years of experience
  const incrementExperience = () => setYearsOfExperience(prev => Math.min(prev + 1, 50));
  const decrementExperience = () => setYearsOfExperience(prev => Math.max(prev - 1, 0));

  // Programmatic router navigation handlers with route fallback support
  const navigateToStepOne = () => {
    router.push(WORKER_REGISTRATION);
  };
  const navigateToStepThree = () => {
    router.push(WORKER_UPLOAD_CREDENTIALS);
  };

  const handleSubmitProfile = (e: React.FormEvent) => {
    e.preventDefault();
    navigateToStepThree();
  };

  return (
    <WorkerFlowLayout
      step={2}
      eyebrow="Step 2 of 3"
      title="Your profile"
      intro="Use your name exactly as it appears on your passport."
      aside={
        <div className="flex flex-col gap-4">
          <p className="text-eyebrow uppercase opacity-80">Why we ask</p>
          <p className="text-sm">
            Employers abroad match your name, birth date and licence across
            every document. A mismatch is the most common reason a review
            is sent back.
          </p>
          <p className="mt-2 text-sm opacity-80">
            You can change these later from your dashboard.
          </p>
        </div>
      }
    >
      <form onSubmit={handleSubmitProfile} className="flex flex-col gap-10">
        {steps.header}
        <section {...steps.partProps(0, 'flex flex-col gap-5')}>
          <SectionTitle>Personal details</SectionTitle>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <Field
              id="first-name"
              label="First name"
              required
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
            <Field
              id="middle-name"
              label="Middle name"
              autoComplete="additional-name"
              value={middleName}
              onChange={(e) => setMiddleName(e.target.value)}
            />
            <Field
              id="last-name"
              label="Last name"
              required
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <DateField
              id="dob"
              label="Date of birth"
              required
              autoComplete="bday"
              max={todayIso()}
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
            />
            <SelectField
              id="gender"
              label="Gender"
              options={GENDERS}
              value={gender}
              onChange={(e) => setGender(e.target.value)}
            />
            <SelectField
              id="nationality"
              label="Nationality"
              options={NATIONALITIES}
              value={nationality}
              onChange={(e) => setNationality(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field
              id="address"
              label="Home address"
              autoComplete="street-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <Field
              id="phone"
              type="tel"
              label="Mobile or WhatsApp number"
              required
              autoComplete="tel"
              inputMode="tel"
              hint="Include the country code, for example +63"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
            />
          </div>
        </section>

        <section {...steps.partProps(1, 'flex flex-col gap-5')}>
          <SectionTitle>Work experience</SectionTitle>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <SelectField
              id="title"
              label="Profession"
              options={TITLES}
              value={professionalTitle}
              onChange={(e) => setProfessionalTitle(e.target.value)}
            />
            <div className="flex flex-col gap-2">
              <span id="years-label" className="text-sm font-medium">
                Years of practice
              </span>
              <div
                role="group"
                aria-labelledby="years-label"
                className="flex min-h-12 items-center justify-between rounded-control border border-line-strong bg-surface"
              >
                <button
                  type="button"
                  aria-label="One year less"
                  onClick={decrementExperience}
                  className="grid size-12 place-items-center rounded-control text-ink-muted hover:bg-neutral-soft"
                >
                  <Minus aria-hidden className="size-4" />
                </button>
                <output
                  aria-live="polite"
                  className="text-base font-semibold tabular-nums"
                >
                  {yearsOfExperience}
                </output>
                <button
                  type="button"
                  aria-label="One year more"
                  onClick={incrementExperience}
                  className="grid size-12 place-items-center rounded-control text-ink-muted hover:bg-neutral-soft"
                >
                  <Plus aria-hidden className="size-4" />
                </button>
              </div>
            </div>
          </div>
          <Field
            id="employer"
            label="Current employer or hospital"
            autoComplete="organization"
            value={currentEmployer}
            onChange={(e) => setCurrentEmployer(e.target.value)}
          />
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-sm font-medium">
              English level (CEFR)
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {LEVELS.map((level) => {
                const active = englishLevel === level;
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setEnglishLevel(level)}
                    className={cn(
                      'min-h-12 rounded-control border text-base font-medium tabular-nums',
                      'focus-visible:outline-2 focus-visible:outline-accent',
                      active
                        ? 'border-accent bg-info-soft text-accent'
                        : 'border-line-strong hover:bg-neutral-soft',
                    )}
                  >
                    {level}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </section>

        <PhoneStepNav
          steps={steps}
          onFirstBack={navigateToStepOne}
          finish={<Button block type="submit">Save and continue</Button>}
        />
        <div className="hidden gap-2 sm:flex sm:justify-between">
          <Button block variant="secondary" onClick={navigateToStepOne}>
            Back
          </Button>
          <Button block type="submit">
            Save and continue
          </Button>
        </div>
      </form>
    </WorkerFlowLayout>
  );
}
