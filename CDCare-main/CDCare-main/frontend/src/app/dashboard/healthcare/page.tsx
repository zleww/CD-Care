'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from '@/lib/auth-client';
import { HEALTHCARE_PORTAL, HOME } from '@/lib/routes';
import {
  Users, Search, Plus, Briefcase, LogOut,
  ShieldCheck, ArrowRight, X, CheckCircle2, Lock, Send, Trash2,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import {
  BentoGrid, BentoTile, Button, EmptyState, Field, SelectField, Stat,
  StatusPill,
} from '@/components/ui';
import {
  useLocalStorageItem,
  parseStoredArray,
} from '@/lib/useLocalStorageItem';

interface Candidate {
  id: string;
  codeName: string;
  role: string;
  specialization: string;
  experienceYears: number;
  targetCountry: string;
  languageProficiency: string;
  status: 'Verified' | 'In Placement Review';
}

interface JobPost {
  id: string;
  title: string;
  facility: string;
  country: string;
  salary: string;
  description: string;
  postedDate: string;
}

const MOCK_CANDIDATES: Candidate[] = [
  {
    id: 'cand-1',
    codeName: 'Candidate #CD-94021',
    role: 'Nurse',
    specialization: 'ICU / Critical Care Specialist',
    experienceYears: 5,
    targetCountry: 'Germany',
    languageProficiency: 'Goethe B2 Certified',
    status: 'Verified'
  },
  {
    id: 'cand-2',
    codeName: 'Candidate #CD-88120',
    role: 'Caregiver',
    specialization: 'Geriatric & Elderly Care',
    experienceYears: 4,
    targetCountry: 'United Kingdom',
    languageProficiency: 'OET Grade B Certified',
    status: 'Verified'
  },
  {
    id: 'cand-3',
    codeName: 'Candidate #CD-71204',
    role: 'Nurse',
    specialization: 'Surgical Theatre Nurse',
    experienceYears: 6,
    targetCountry: 'Australia',
    languageProficiency: 'AHPRA Eligibility Ready',
    status: 'Verified'
  },
  {
    id: 'cand-4',
    codeName: 'Candidate #CD-65011',
    role: 'Nurse',
    specialization: 'Emergency Room Specialist',
    experienceYears: 3,
    targetCountry: 'United States',
    languageProficiency: 'NCLEX-RN Passed',
    status: 'Verified'
  },
  {
    id: 'cand-5',
    codeName: 'Candidate #CD-50491',
    role: 'Caregiver',
    specialization: 'Assisted Living & Palliative',
    experienceYears: 5,
    targetCountry: 'Japan',
    languageProficiency: 'JLPT N3 Certified',
    status: 'Verified'
  },
  {
    id: 'cand-6',
    codeName: 'Candidate #CD-41902',
    role: 'Allied Health',
    specialization: 'Medical Laboratory Technologist',
    experienceYears: 4,
    targetCountry: 'Middle East',
    languageProficiency: 'Prometric Exam Passed',
    status: 'Verified'
  }
];

const COUNTRY_OPTIONS = [
  'Germany', 'United Kingdom', 'United States', 'Australia', 'Japan',
  'Middle East',
].map((c) => ({ value: c, label: c }));

const ROLE_OPTIONS = [
  { value: 'All', label: 'All roles' },
  { value: 'Nurse', label: 'Registered nurse' },
  { value: 'Caregiver', label: 'Caregiver' },
  { value: 'Allied Health', label: 'Allied health' },
];

const DEFAULT_FACILITY_JOBS: JobPost[] = [
  {
    id: 'job-1',
    title: 'ICU Specialist Registered Nurse',
    facility: 'Berlin General Medical Center',
    country: 'Germany',
    salary: '€3,200 - €3,800 / mo',
    description: 'Seeking experienced ICU nurses with B1/B2 German language proficiency.',
    postedDate: '2 hours ago'
  },
  {
    id: 'job-2',
    title: 'Senior Elderly Caregiver Specialist',
    facility: 'NHS Regional Healthcare Trust',
    country: 'United Kingdom',
    salary: '£2,100 - £2,500 / mo',
    description: 'Looking for compassionate certified caregivers with baseline care credentials.',
    postedDate: '1 day ago'
  }
];

export default function HealthcarePortalPage() {
  const router = useRouter();

  // Search and Filtering States
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRole, setSelectedRole] = useState('All');
  const [selectedCountry, setSelectedCountry] = useState('All');

  // Job Vacancies State
  // Jobs changed in this session (null until a publish or delete)
  const [editedJobs, setMyJobs] = useState<JobPost[] | null>(null);
  const [showPostJobModal, setShowPostModal] = useState(false);

  // New Job Post Form State
  const [jobTitle, setJobTitle] = useState('');
  const [facilityName, setFacilityName] = useState('St. Jude Medical Network');
  const [targetCountry, setTargetCountry] = useState('Germany');
  const [salary, setSalary] = useState('');
  const [description, setDescription] = useState('');

  // Selected Candidate Modal State
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [inquiryNotes, setInquiryNotes] = useState('');
  const [showSuccessToast, setShowSuccessToast] = useState<string | null>(null);

  // Load existing published jobs from localStorage on initial render
  const savedJobs = useLocalStorageItem('cdcare_job_posts');
  const storedJobs = useMemo(() => {
    const parsed = parseStoredArray<JobPost>(
      savedJobs,
      'stored job posts',
    );
    return parsed && parsed.length > 0 ? parsed : DEFAULT_FACILITY_JOBS;
  }, [savedJobs]);
  const myJobs = editedJobs ?? storedJobs;

  const triggerToast = (msg: string) => {
    setShowSuccessToast(msg);
    setTimeout(() => setShowSuccessToast(null), 3500);
  };

  // Delete Job Vacancy Handler (Updates State and Syncs localStorage)
  const handleDeleteJob = (jobId: string) => {
    const updatedJobs = myJobs.filter((job) => job.id !== jobId);
    setMyJobs(updatedJobs);
    localStorage.setItem('cdcare_job_posts', JSON.stringify(updatedJobs));
    triggerToast('Job post deleted.');
  };

  // Publish Job Vacancy Handler (Syncs to Landing Page Feed via localStorage)
  const handlePublishJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobTitle || !salary) return;

    const newJob: JobPost = {
      id: `job-${Date.now()}`,
      title: jobTitle,
      facility: facilityName,
      country: targetCountry,
      salary: salary,
      description: description || 'Verified placement vacancy.',
      postedDate: 'Just now'
    };

    const updatedJobs = [newJob, ...myJobs];
    setMyJobs(updatedJobs);
    localStorage.setItem('cdcare_job_posts', JSON.stringify(updatedJobs));

    // Reset Form
    setJobTitle('');
    setSalary('');
    setDescription('');
    setShowPostModal(false);

    triggerToast('Job posted. It now shows on the public job board.');
  };

  // Submit Candidate Introduction Inquiry to CDCare Ops
  const handleContactOps = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidate) return;

    // Simulate logging inquiry to CDCare Ops Queue
    const existingInquiries = JSON.parse(localStorage.getItem('cdcare_ops_inquiries') || '[]');
    const newInquiry = {
      id: `inq-${Date.now()}`,
      candidateId: selectedCandidate.id,
      candidateCode: selectedCandidate.codeName,
      facilityName: facilityName,
      notes: inquiryNotes,
      date: new Date().toISOString()
    };
    localStorage.setItem('cdcare_ops_inquiries', JSON.stringify([newInquiry, ...existingInquiries]));

    setInquiryNotes('');
    const candidateCode = selectedCandidate.codeName;
    setSelectedCandidate(null);

    triggerToast(`Request for ${candidateCode} sent to CD Care Ops.`);
  };

  // Filtered Candidates Matrix
  const filteredCandidates = MOCK_CANDIDATES.filter((c) => {
    const matchesSearch = c.specialization.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          c.codeName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = selectedRole === 'All' || c.role === selectedRole;
    const matchesCountry = selectedCountry === 'All' || c.targetCountry === selectedCountry;
    return matchesSearch && matchesRole && matchesCountry;
  });

  return (
    <div className="min-h-screen bg-canvas font-ui text-ink">
      {showSuccessToast && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-2 rounded-control bg-ink px-4 py-3 text-sm text-canvas shadow-lg motion-safe:animate-[pop_180ms_ease-out]"
        >
          <CheckCircle2 aria-hidden className="size-4 shrink-0" />
          <span>{showSuccessToast}</span>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-4 sm:px-8 lg:pb-14">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <BrandMark href={HEALTHCARE_PORTAL} suffix="Employer" />
          <div className="flex items-center gap-2">
            <Button onClick={() => setShowPostModal(true)}>
              <Plus aria-hidden className="size-4" />
              <span className="hidden sm:inline">Post a job</span>
              <span className="sm:hidden">Post</span>
            </Button>
            <Button
              variant="secondary"
              aria-label="Sign out"
              onClick={async () => { await signOut(); router.replace(HOME); }}
            >
              <LogOut aria-hidden className="size-4" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </header>

        <BentoGrid>
          <BentoTile cols={2} className="justify-between gap-4">
            <p className="text-eyebrow text-ink-muted uppercase">
              Employer dashboard
            </p>
            <h1 className="font-display text-headline lg:text-hero">
              Find pre-screened healthcare workers
            </h1>
            <p className="max-w-xl text-base text-ink-muted">
              Browse Philippine nurses, caregivers and allied health
              workers. CD Care Ops handles every introduction.
            </p>
          </BentoTile>
          <BentoTile tone="accent" className="justify-end">
            <Stat value={MOCK_CANDIDATES.length} label="Candidates listed" />
          </BentoTile>
          <BentoTile tone="muted" className="justify-end">
            <Stat value={myJobs.length} label="Your open jobs" />
          </BentoTile>
        </BentoGrid>

        <section aria-labelledby="talent-title" className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="talent-title" className="flex items-center gap-2 font-display text-title">
              <Users aria-hidden className="size-5 text-accent" />
              Candidates
            </h2>
            <p className="text-sm text-ink-muted">
              Sample profiles for the pilot. Names stay hidden until Ops
              arranges an introduction.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <Field
              id="talent-search"
              type="search"
              label="Search"
              placeholder="Specialization or code"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <SelectField
              id="talent-role"
              label="Role"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              options={ROLE_OPTIONS}
            />
            <SelectField
              id="talent-country"
              label="Destination"
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              options={[{ value: 'All', label: 'All destinations' }, ...COUNTRY_OPTIONS]}
            />
          </div>

          {filteredCandidates.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No candidates match"
              body="Try another role, destination or search term."
            />
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCandidates.map((candidate) => (
                <li
                  key={candidate.id}
                  className="flex flex-col justify-between gap-4 rounded-card border border-line bg-surface p-5 sm:p-6"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <StatusPill tone="ok" label={candidate.status} />
                      <span className="text-sm text-ink-muted">
                        {candidate.targetCountry}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <h3 className="font-display text-title">{candidate.codeName}</h3>
                      <p className="text-base">{candidate.specialization}</p>
                      <p className="text-sm text-ink-muted">
                        {candidate.experienceYears} years of experience
                      </p>
                    </div>
                    <p className="flex items-center gap-2 rounded-control bg-neutral-soft px-3 py-2 text-sm">
                      <ShieldCheck aria-hidden className="size-4 shrink-0 text-accent" />
                      {candidate.languageProficiency}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    block
                    onClick={() => setSelectedCandidate(candidate)}
                  >
                    View profile
                    <ArrowRight aria-hidden className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="jobs-title" className="flex flex-col gap-4 border-t border-line pt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="jobs-title" className="flex items-center gap-2 font-display text-title">
                <Briefcase aria-hidden className="size-5 text-accent" />
                Your job posts
              </h2>
              <p className="text-sm text-ink-muted">
                Shown on the public job board.
              </p>
            </div>
            <Button variant="link" onClick={() => setShowPostModal(true)}>
              <Plus aria-hidden className="size-4" /> Add a job
            </Button>
          </div>

          {myJobs.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="No job posts yet"
              body="Post a job to show it on the public job board."
            />
          ) : (
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {myJobs.map((job) => (
                <li
                  key={job.id}
                  className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5 sm:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <h3 className="font-display text-title">{job.title}</h3>
                      <p className="text-sm text-ink-muted">
                        {job.facility} · {job.country}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      aria-label={`Delete ${job.title}`}
                      onClick={() => handleDeleteJob(job.id)}
                      className="shrink-0 text-bad"
                    >
                      <Trash2 aria-hidden className="size-4" />
                    </Button>
                  </div>
                  <p className="text-base font-medium tabular-nums">{job.salary}</p>
                  <p className="line-clamp-2 text-sm text-ink-muted">{job.description}</p>
                  <p className="mt-auto text-sm text-ink-muted">
                    Posted {job.postedDate}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {showPostJobModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-job-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-card bg-surface p-6 text-ink motion-safe:animate-[pop_180ms_ease-out] sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h2 id="post-job-title" className="font-display text-headline">
                  Post a job
                </h2>
                <p className="text-sm text-ink-muted">
                  It shows on the public job board right away.
                </p>
              </div>
              <Button
                variant="ghost"
                aria-label="Close"
                onClick={() => setShowPostModal(false)}
              >
                <X aria-hidden className="size-4" />
              </Button>
            </div>

            <form onSubmit={handlePublishJob} className="mt-6 flex flex-col gap-4">
              <Field
                id="job-title"
                label="Job title"
                required
                placeholder="e.g. ICU staff nurse"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
              />
              <Field
                id="job-facility"
                label="Facility or hospital"
                required
                value={facilityName}
                onChange={(e) => setFacilityName(e.target.value)}
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <SelectField
                  id="job-country"
                  label="Country"
                  value={targetCountry}
                  onChange={(e) => setTargetCountry(e.target.value)}
                  options={COUNTRY_OPTIONS}
                />
                <Field
                  id="job-salary"
                  label="Monthly salary"
                  required
                  placeholder="e.g. €3,200–€3,800"
                  value={salary}
                  onChange={(e) => setSalary(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="job-description" className="text-sm font-medium">
                  Description and requirements
                </label>
                <textarea
                  id="job-description"
                  rows={3}
                  placeholder="Language level, shifts, key requirements"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-control border border-line-strong bg-surface p-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" onClick={() => setShowPostModal(false)}>
                  Cancel
                </Button>
                <Button type="submit">Publish job</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="candidate-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-card bg-surface p-6 text-ink motion-safe:animate-[pop_180ms_ease-out] sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-2">
                <StatusPill tone="ok" label={selectedCandidate.status} />
                <h2 id="candidate-title" className="font-display text-headline">
                  {selectedCandidate.codeName}
                </h2>
                <p className="text-sm text-ink-muted">
                  {selectedCandidate.specialization} · {selectedCandidate.targetCountry}
                </p>
              </div>
              <Button
                variant="ghost"
                aria-label="Close"
                onClick={() => setSelectedCandidate(null)}
              >
                <X aria-hidden className="size-4" />
              </Button>
            </div>

            <dl className="mt-6 grid grid-cols-1 gap-3 rounded-control bg-neutral-soft p-4 text-sm">
              <div>
                <dt className="text-ink-muted">Experience</dt>
                <dd>{selectedCandidate.experienceYears} years</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Language</dt>
                <dd>{selectedCandidate.languageProficiency}</dd>
              </div>
            </dl>

            <p className="mt-4 flex gap-2 text-sm text-ink-muted">
              <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
              You can&apos;t message candidates directly. CD Care Ops
              handles introductions and interviews to protect their privacy.
            </p>

            <form onSubmit={handleContactOps} className="mt-6 flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label htmlFor="inquiry-notes" className="text-sm font-medium">
                  Message to CD Care Ops
                  <span className="text-ink-muted"> (required)</span>
                </label>
                <textarea
                  id="inquiry-notes"
                  rows={3}
                  required
                  placeholder="e.g. Interested for our Q3 ICU intake in Berlin."
                  value={inquiryNotes}
                  onChange={(e) => setInquiryNotes(e.target.value)}
                  className="w-full rounded-control border border-line-strong bg-surface p-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
              <Button type="submit" block>
                <Send aria-hidden className="size-4" />
                Ask Ops for an introduction
              </Button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
