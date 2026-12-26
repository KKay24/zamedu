import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, GraduationCap } from 'lucide-react';
import { Gender } from '@zamedu/types';
import { getLearnerTerminology } from '@/lib/institution-terminology';
import {
  Alert,
  Button,
  Card,
  Input,
  LoadingState,
  Select,
} from '@/components/ui/primitives';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';

interface PublicInstitutionInfo {
  name: string;
  code: string;
  slug: string;
  type: string;
  motto: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string | null;
  currency: string;
  campuses: Array<{ id: string; name: string; code: string }>;
  academicYears: Array<{ id: string; name: string; code: string; isCurrent: boolean }>;
  gradeLevels: Array<{ id: string; name: string; code: string }>;
  programs: Array<{ id: string; name: string; code: string; awardLevel: string; durationYears: number }>;
}

export function PublicApplicationWizardPage() {
  const { institutionSlug = '' } = useParams();
  const [searchParams] = useSearchParams();
  const preselectedLevel = searchParams.get('level')?.toLowerCase() ?? '';

  const [step, setStep] = useState(1);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const infoQuery = useQuery<PublicInstitutionInfo>({
    queryKey: ['public-admission-institution', institutionSlug],
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/admissions/public/${encodeURIComponent(institutionSlug)}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || 'Institution not found or not accepting online applications');
      }
      return res.json();
    },
    enabled: Boolean(institutionSlug),
    retry: false,
  });

  const info = infoQuery.data;
  const terminology = getLearnerTerminology(info?.type);
  const isTertiary =
    info?.type === 'COLLEGE' || info?.type === 'UNIVERSITY' || info?.type === 'VOCATIONAL';
  const isEce = info?.type === 'ECE';
  const isSecondary = info?.type === 'SECONDARY' || info?.type === 'COMBINED_SCHOOL';

  const [form, setForm] = useState({
    campusId: '',
    academicYearId: '',
    targetGradeLevelId: '',
    programId: '',
    studyMode: 'FULL_TIME',
    intakeLabel: 'January 2027 Intake',
    firstName: '',
    middleName: '',
    lastName: '',
    preferredName: '',
    dateOfBirth: '',
    gender: Gender.UNSPECIFIED,
    nationality: 'Zambian',
    birthCertificateNumber: '',
    nrcNumber: '',
    passportNumber: '',
    email: '',
    phone: '',
    address: '',
    previousSchool: '',
    previousQualification: '',
    previousExamBoard: 'ECZ',
    subjectPreferencesText: '',
    guardianName: '',
    guardianRelationship: 'Next of Kin',
    guardianPhone: '',
    guardianEmail: '',
    consentDataProtection: true,
    consentMedicalEmergency: true,
  });

  useEffect(() => {
    if (!info) return;
    setForm((prev) => {
      const matchedProgram = preselectedLevel
        ? info.programs.find(
            (p) =>
              p.awardLevel.toLowerCase().includes(preselectedLevel) ||
              p.name.toLowerCase().includes(preselectedLevel),
          )
        : info.programs[0];
      const matchedGrade = preselectedLevel
        ? info.gradeLevels.find((g) => g.name.toLowerCase().includes(preselectedLevel))
        : info.gradeLevels[0];

      return {
        ...prev,
        campusId: prev.campusId || info.campuses[0]?.id || '',
        academicYearId: prev.academicYearId || info.academicYears[0]?.id || '',
        targetGradeLevelId: prev.targetGradeLevelId || matchedGrade?.id || info.gradeLevels[0]?.id || '',
        programId: prev.programId || matchedProgram?.id || info.programs[0]?.id || '',
        guardianRelationship: terminology.defaultRelationship,
      };
    });
  }, [info, preselectedLevel, terminology.defaultRelationship]);

  const submitMut = useMutation({
    mutationFn: async () => {
      const payload = {
        campusId: form.campusId || undefined,
        academicYearId: form.academicYearId || undefined,
        targetGradeLevelId: form.targetGradeLevelId || undefined,
        programId: form.programId || undefined,
        studyMode: isTertiary ? form.studyMode : undefined,
        intakeLabel: isTertiary ? form.intakeLabel : undefined,
        firstName: form.firstName.trim(),
        middleName: form.middleName.trim() || undefined,
        lastName: form.lastName.trim(),
        preferredName: form.preferredName.trim() || undefined,
        dateOfBirth: form.dateOfBirth || undefined,
        gender: form.gender,
        nationality: form.nationality.trim() || undefined,
        birthCertificateNumber: form.birthCertificateNumber.trim() || undefined,
        nrcNumber: form.nrcNumber.trim() || undefined,
        passportNumber: form.passportNumber.trim() || undefined,
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        address: form.address.trim() || undefined,
        previousSchool: form.previousSchool.trim() || undefined,
        previousQualification: form.previousQualification.trim() || undefined,
        previousExamBoard: form.previousExamBoard.trim() || undefined,
        subjectPreferences: form.subjectPreferencesText
          ? form.subjectPreferencesText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
        guardianName: form.guardianName.trim(),
        guardianRelationship: form.guardianRelationship.trim() || terminology.defaultRelationship,
        guardianPhone: form.guardianPhone.trim(),
        guardianEmail: form.guardianEmail.trim() || undefined,
        consentSnapshot: {
          dataProtectionAccepted: form.consentDataProtection,
          medicalEmergencyAuthorized: form.consentMedicalEmergency,
          acceptedAt: new Date().toISOString(),
          source: 'PUBLIC_WEBSITE',
        },
      };

      const res = await fetch(
        `${API_BASE_URL}/admissions/public/${encodeURIComponent(institutionSlug)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
        throw new Error(msg || 'Could not submit application. Please check required fields.');
      }
      return data;
    },
    onSuccess: (data) => {
      setErrorMsg(null);
      setSubmittedRef(data.applicationNumber || 'SUBMITTED');
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed');
    },
  });

  if (infoQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <LoadingState label="Loading New Application Wizard..." />
      </div>
    );
  }

  if (infoQuery.isError || !info) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <Card className="max-w-md p-6 text-center">
          <Alert variant="error">
            {infoQuery.error instanceof Error
              ? infoQuery.error.message
              : 'Institution application portal unavailable.'}
          </Alert>
          <Link to="/login" className="mt-4 inline-block text-sm font-medium text-[#2563EB] hover:underline">
            Go to ZAMEDU Login
          </Link>
        </Card>
      </div>
    );
  }

  const primaryColor = info.primaryColor || '#173B65';

  function handleNext() {
    setErrorMsg(null);
    if (step === 2 && (!form.firstName.trim() || !form.lastName.trim())) {
      setErrorMsg('Please enter your first name and last name to continue.');
      return;
    }
    setStep((s) => Math.min(4, s + 1));
  }

  function handleSubmit() {
    setErrorMsg(null);
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setStep(2);
      setErrorMsg('Please enter your first name and last name.');
      return;
    }
    if (!form.guardianName.trim() || form.guardianPhone.trim().length < 5) {
      setErrorMsg(`Please enter a valid ${terminology.contactSingular} name and phone number.`);
      return;
    }
    if (!form.consentDataProtection) {
      setErrorMsg('Please accept the Data Protection Act consent to submit your application.');
      return;
    }
    submitMut.mutate();
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header style={{ backgroundColor: primaryColor }} className="text-white shadow-sm">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
              <GraduationCap className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight">{info.name}</h1>
              <p className="text-xs text-white/80">
                {info.motto || 'Online Admissions — New Application Wizard'}
              </p>
            </div>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Portal Login
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        {submittedRef ? (
          <Card className="p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-teal-50 text-[#0D9488]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="mt-4 text-2xl font-bold text-[#172033]">
              Application Submitted Successfully!
            </h2>
            <p className="mt-2 text-sm text-[#64748B]">
              Thank you for applying to <strong>{info.name}</strong>. Your application is now in our
              Admissions Pipeline for review.
            </p>
            <div className="mx-auto mt-5 inline-block rounded-xl border border-slate-200 bg-slate-50 px-6 py-3">
              <p className="text-xs uppercase tracking-wider text-[#64748B]">
                Application Reference Number
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#173B65]">{submittedRef}</p>
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setSubmittedRef(null);
                  setStep(1);
                }}
              >
                Submit Another Application
              </Button>
              <Link to="/login">
                <Button variant="teal">Go to Portal Login</Button>
              </Link>
            </div>
            {(info.phone || info.email) && (
              <p className="mt-6 text-xs text-[#64748B]">
                Admissions enquiries: {info.phone} {info.email ? `· ${info.email}` : ''}
              </p>
            )}
          </Card>
        ) : (
          <Card className="p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-[#172033]">
                New Application Wizard — Step {step} of 4
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">
                Complete all steps to submit your application directly to {info.name}.
              </p>
            </div>

            <div className="mb-6 grid grid-cols-2 gap-2 text-center text-xs font-semibold sm:grid-cols-4">
              {[
                '1. Intake & Programme',
                '2. Personal Details',
                isTertiary ? '3. Qualifications' : '3. Level Details',
                `4. ${terminology.contactSingular} & Consent`,
              ].map((label, idx) => (
                <div
                  key={label}
                  className={`rounded-lg px-2 py-2 ${
                    step === idx + 1
                      ? 'bg-[#173B65] text-white'
                      : step > idx + 1
                        ? 'bg-teal-50 text-teal-800'
                        : 'bg-slate-100 text-[#64748B]'
                  }`}
                >
                  {label}
                </div>
              ))}
            </div>

            {errorMsg && (
              <div className="mb-4">
                <Alert variant="error">{errorMsg}</Alert>
              </div>
            )}

            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Campus"
                  value={form.campusId}
                  onChange={(e) => setForm({ ...form, campusId: e.target.value })}
                >
                  <option value="">Select campus</option>
                  {info.campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Academic Year"
                  value={form.academicYearId}
                  onChange={(e) => setForm({ ...form, academicYearId: e.target.value })}
                >
                  <option value="">Select academic year</option>
                  {info.academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
                </Select>
                <Select
                  label={isTertiary ? 'Target Year / Level' : 'Target Grade'}
                  value={form.targetGradeLevelId}
                  onChange={(e) => setForm({ ...form, targetGradeLevelId: e.target.value })}
                >
                  <option value="">Select level</option>
                  {info.gradeLevels.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </Select>
                {isTertiary && info.programs.length > 0 && (
                  <Select
                    label="Programme Applied For"
                    value={form.programId}
                    onChange={(e) => setForm({ ...form, programId: e.target.value })}
                  >
                    <option value="">Select programme</option>
                    {info.programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.awardLevel})
                      </option>
                    ))}
                  </Select>
                )}
                {isTertiary && (
                  <>
                    <Select
                      label="Study Mode"
                      value={form.studyMode}
                      onChange={(e) => setForm({ ...form, studyMode: e.target.value })}
                    >
                      <option value="FULL_TIME">Full-Time</option>
                      <option value="PART_TIME">Part-Time / Evening</option>
                      <option value="DISTANCE">Distance / Online</option>
                    </Select>
                    <Input
                      label="Intake"
                      value={form.intakeLabel}
                      onChange={(e) => setForm({ ...form, intakeLabel: e.target.value })}
                    />
                  </>
                )}
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="First Name *"
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  required
                />
                <Input
                  label="Last Name *"
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  required
                />
                <Input
                  label="Middle Name"
                  value={form.middleName}
                  onChange={(e) => setForm({ ...form, middleName: e.target.value })}
                />
                <Input
                  label="Date of Birth"
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                />
                <Select
                  label="Gender"
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}
                >
                  <option value={Gender.UNSPECIFIED}>Unspecified</option>
                  <option value={Gender.FEMALE}>Female</option>
                  <option value={Gender.MALE}>Male</option>
                  <option value={Gender.OTHER}>Other</option>
                </Select>
                <Input
                  label="Nationality"
                  value={form.nationality}
                  onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                />
                {isTertiary ? (
                  <Input
                    label="NRC Number (Optional)"
                    placeholder="e.g. 123456/10/1"
                    value={form.nrcNumber}
                    onChange={(e) => setForm({ ...form, nrcNumber: e.target.value })}
                  />
                ) : (
                  <Input
                    label="Birth Certificate No. (Optional)"
                    value={form.birthCertificateNumber}
                    onChange={(e) => setForm({ ...form, birthCertificateNumber: e.target.value })}
                  />
                )}
                <Input
                  label="Passport Number (International)"
                  value={form.passportNumber}
                  onChange={(e) => setForm({ ...form, passportNumber: e.target.value })}
                />
                <Input
                  label="Your Phone Number"
                  placeholder="e.g. 0962750301"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
                <Input
                  label="Your Email Address"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            )}

            {step === 3 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label={isEce ? 'Previous Daycare / Preschool' : 'Previous School / Institution'}
                  value={form.previousSchool}
                  onChange={(e) => setForm({ ...form, previousSchool: e.target.value })}
                />
                <Input
                  label="Residential Address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
                {isTertiary && (
                  <>
                    <Input
                      label="Highest Qualification"
                      placeholder="e.g. 5 O-Levels incl. English, Maths & Science"
                      value={form.previousQualification}
                      onChange={(e) => setForm({ ...form, previousQualification: e.target.value })}
                    />
                    <Input
                      label="Examination Board"
                      value={form.previousExamBoard}
                      onChange={(e) => setForm({ ...form, previousExamBoard: e.target.value })}
                    />
                  </>
                )}
                {isSecondary && (
                  <Input
                    label="Subject Preferences (comma-separated)"
                    placeholder="Mathematics, English, Physics, Chemistry"
                    value={form.subjectPreferencesText}
                    onChange={(e) => setForm({ ...form, subjectPreferencesText: e.target.value })}
                  />
                )}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label={`${terminology.contactSingular} Full Name *`}
                    value={form.guardianName}
                    onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                    required
                  />
                  <Input
                    label="Relationship"
                    value={form.guardianRelationship}
                    onChange={(e) => setForm({ ...form, guardianRelationship: e.target.value })}
                  />
                  <Input
                    label={`${terminology.contactSingular} Phone *`}
                    placeholder="e.g. 0974594423"
                    value={form.guardianPhone}
                    onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                    required
                  />
                  <Input
                    label={`${terminology.contactSingular} Email`}
                    type="email"
                    value={form.guardianEmail}
                    onChange={(e) => setForm({ ...form, guardianEmail: e.target.value })}
                  />
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-[#172033]">
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={form.consentDataProtection}
                      onChange={(e) =>
                        setForm({ ...form, consentDataProtection: e.target.checked })
                      }
                    />
                    <span>
                      I consent to {info.name} processing the submitted details for admissions
                      purposes under the Zambia Data Protection Act No. 3 of 2021.
                    </span>
                  </label>
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={form.consentMedicalEmergency}
                      onChange={(e) =>
                        setForm({ ...form, consentMedicalEmergency: e.target.checked })
                      }
                    />
                    <span>I authorise the institution to contact the listed emergency contact if needed.</span>
                  </label>
                </div>
              </div>
            )}

            <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-5">
              <Button
                type="button"
                variant="outline"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
              >
                Previous
              </Button>
              {step < 4 ? (
                <Button type="button" onClick={handleNext}>
                  Next Step
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="teal"
                  isLoading={submitMut.isPending}
                  onClick={handleSubmit}
                >
                  Submit Application
                </Button>
              )}
            </div>
          </Card>
        )}
      </main>
    </div>
  );
}
