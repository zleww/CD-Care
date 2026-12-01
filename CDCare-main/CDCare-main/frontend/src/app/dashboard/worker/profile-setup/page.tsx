'use client';

import React, { useEffect, useState } from 'react';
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
import type {
  ApplicationSummary,
  EligibilityAnswers,
  PassportSex,
} from '@/lib/contracts/intake';
import { currentApplication, workerApi } from '@/lib/worker-client';
import { WorkerFlowLayout } from '../WorkerFlowLayout';
import { useConsentGate } from '../useConsentGate';
import { PhoneStepNav, usePhoneSteps } from '../PhoneSteps';
import {
  PROFESSIONS,
  readChosenProfession,
  readWorkDraft,
  saveWorkDraft,
} from '../worker-data';

// Stored as ISO country codes.
const NATIONALITIES = [
  { value: 'PH', label: 'Filipino' },
  { value: 'DE', label: 'German' },
  { value: 'GB', label: 'British' },
  { value: 'AU', label: 'Australian' },
];
// As printed on the passport (M or F).
const SEXES = [
  { value: '', label: 'Choose' },
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
];
const TITLES = PROFESSIONS.map((p) => ({ value: p.value, label: p.label }));
type EnglishLevel = Exclude<EligibilityAnswers['englishLevel'], 'unknown'>;
const LEVELS: EnglishLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="font-display text-title">{children}</h2>;
}

// Answers can change only while intake is open for editing.
function editable(a: ApplicationSummary | null) {
  return !!a && a.stage === 'intake'
    && (a.status === 'draft' || a.status === 'action_required');
}

export default function ProfileSetupPage() {
  const router = useRouter();
  useConsentGate();
  const steps = usePhoneSteps(['Personal details', 'Work experience']);

  const [firstName, setFirstName] = useState<string>('');
  const [middleName, setMiddleName] = useState<string>('');
  const [lastName, setLastName] = useState<string>('');
  const [dateOfBirth, setDateOfBirth] = useState<string>('');
  const [nationality, setNationality] = useState<string>('PH');
  const [sex, setSex] = useState<PassportSex | ''>('');
  const [address, setAddress] = useState<string>('');
  const [contactNumber, setContactNumber] = useState<string>('');

  const [professionalTitle, setProfessionalTitle] = useState<string>('nurse');
  const [yearsOfExperience, setYearsOfExperience] = useState<number>(0);
  const [currentEmployer, setCurrentEmployer] = useState<string>('');
  const [englishLevel, setEnglishLevel] = useState<EnglishLevel>('B1');

  const [application, setApplication] =
    useState<ApplicationSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  // Fill the form from the server: profile, then the live
  // application's answers, else what this tab typed earlier.
  useEffect(() => {
    let live = true;
    Promise.all([workerApi.profile(), workerApi.applications()])
      .then(async ([profile, apps]) => {
        if (!live) return;
        if (profile.ok && profile.data.profile) {
          const p = profile.data.profile;
          setFirstName(p.firstName);
          setMiddleName(p.middleName ?? '');
          setLastName(p.lastName);
          setDateOfBirth(p.dateOfBirth);
          setNationality(p.nationality);
          setSex(p.sexOnPassport ?? '');
          setAddress(p.addressText ?? '');
          setContactNumber(p.phone ?? '');
        }
        const current = apps.ok ? currentApplication(apps.data) : null;
        setApplication(current);
        let answers: Partial<EligibilityAnswers> | null = null;
        if (current) {
          setProfessionalTitle(current.profession);
          const intake = await workerApi.intake(current.id);
          if (intake.ok) answers = intake.data.eligibility;
        } else {
          const draft = readWorkDraft();
          const chosen = draft?.profession ?? readChosenProfession();
          if (chosen) setProfessionalTitle(chosen);
          answers = draft?.answers ?? null;
        }
        if (!live || !answers) return;
        if (answers.yearsExperience != null) {
          setYearsOfExperience(Math.round(answers.yearsExperience));
        }
        setCurrentEmployer(answers.currentEmployer ?? '');
        const level = answers.englishLevel;
        if (level && level !== 'unknown') setEnglishLevel(level);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);

  const incrementExperience = () => setYearsOfExperience(prev => Math.min(prev + 1, 50));
  const decrementExperience = () => setYearsOfExperience(prev => Math.max(prev - 1, 0));

  const navigateToStepOne = () => {
    router.push(WORKER_REGISTRATION);
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || loading) return;
    setSaving(true);
    setError('');
    const saved = await workerApi.saveProfile({
      firstName, middleName: middleName || null, lastName, dateOfBirth,
      nationality, addressText: address || null,
      phone: contactNumber.replace(/[\s()-]/g, '') || null,
      sexOnPassport: sex || null,
    });
    if (!saved.ok) {
      setSaving(false);
      setError(saved.message);
      return;
    }
    const answers: Partial<EligibilityAnswers> = {
      yearsExperience: yearsOfExperience,
      currentEmployer: currentEmployer || null,
      englishLevel,
      englishEvidence: 'self_reported',
    };
    if (editable(application)) {
      const intake = await workerApi.saveIntake(application!.id,
        application!.version, answers);
      if (!intake.ok) {
        setSaving(false);
        setError(intake.code === 'version_mismatch'
          ? 'Your application changed in another tab. Reload and try again.'
          : intake.message);
        return;
      }
    } else if (!application) {
      // Applied when the application is created on the next screen.
      saveWorkDraft({ profession: professionalTitle, answers });
    }
    router.push(WORKER_UPLOAD_CREDENTIALS);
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
              id="sex"
              label="Sex (as on passport)"
              required
              options={SEXES}
              value={sex}
              onChange={(e) => setSex(e.target.value as PassportSex | '')}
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
              disabled={!!application}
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
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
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

        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
        <PhoneStepNav
          steps={steps}
          onFirstBack={navigateToStepOne}
          finish={
            <Button block type="submit" loading={saving}>
              Save and continue
            </Button>
          }
        />
        <div className="hidden gap-2 sm:flex sm:justify-between">
          <Button block variant="secondary" onClick={navigateToStepOne}>
            Back
          </Button>
          <Button block type="submit" loading={saving}>
            Save and continue
          </Button>
        </div>
      </form>
    </WorkerFlowLayout>
  );
}
