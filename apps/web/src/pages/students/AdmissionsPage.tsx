import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Eye,
  FileDown,
  FileUp,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  AdmissionStatus,
  Gender,
  PERMISSIONS,
  SYSTEM_ROLE_CODES,
  type AdmissionApplicationDto,
} from '@zamedu/types';
import { formatDateTime } from '@zamedu/utils';
import { useAuth } from '@/lib/auth-context';
import { buildUserAccessProfile } from '@/lib/navigation-access';
import { getLearnerTerminology } from '@/lib/institution-terminology';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  Select,
} from '@/components/ui/primitives';
import { PaymentProviderPicker } from '@/components/ui/PaymentProviderPicker';

export function AdmissionsPage() {
  const { api, user, activeTenantId, activeInstitutionId } = useAuth();
  const queryClient = useQueryClient();
  const access = buildUserAccessProfile(user, activeTenantId, activeInstitutionId);

  const canCreateApp = access.hasAnyPermission(
    PERMISSIONS.ADMISSIONS_APPLICATION_CREATE,
    PERMISSIONS.ADMISSIONS_MANAGE,
  );
  const canReviewApp = access.hasAnyPermission(
    PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW,
    PERMISSIONS.ADMISSIONS_MANAGE,
  );
  const canApproveApp = access.hasAnyPermission(
    PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE,
    PERMISSIONS.ADMISSIONS_MANAGE,
  );
  const canRejectApp = access.hasAnyPermission(
    PERMISSIONS.ADMISSIONS_APPLICATION_REJECT,
    PERMISSIONS.ADMISSIONS_MANAGE,
  );
  const canDecideApp = canReviewApp || canApproveApp || canRejectApp;
  const canQuickEnrol =
    canApproveApp &&
    access.hasAnyPermission(PERMISSIONS.STUDENTS_REGISTRATION_CREATE, PERMISSIONS.ADMISSIONS_MANAGE);
  const isParentView =
    !canDecideApp && access.hasAnyRole(SYSTEM_ROLE_CODES.PARENT, SYSTEM_ROLE_CODES.GUARDIAN);
  const isStudentView =
    !canDecideApp && !isParentView && access.hasAnyRole(SYSTEM_ROLE_CODES.STUDENT);

  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [detailAppId, setDetailAppId] = useState<string | null>(null);
  const [convertApp, setConvertApp] = useState<AdmissionApplicationDto | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const [newForm, setNewForm] = useState({
    firstName: '',
    lastName: '',
    preferredName: '',
    dateOfBirth: '',
    gender: Gender.UNSPECIFIED,
    nationality: 'Zambian',
    birthCertificateNumber: '',
    nrcNumber: '',
    passportNumber: '',
    campusId: '',
    academicYearId: '',
    targetGradeLevelId: '',
    programId: '',
    studyMode: 'FULL_TIME',
    intakeLabel: 'January Intake',
    previousSchool: '',
    previousQualification: '',
    previousExamBoard: 'ECZ',
    subjectPreferencesText: '',
    guardianName: '',
    guardianRelationship: 'Parent',
    guardianPhone: '',
    guardianEmail: '',
    admissionFeeAmount: '150.00',
    paymentMethod: 'MTN_MOMO',
    paymentReference: '',
    payerName: '',
    payerPhone: '',
    consentDataProtection: true,
    consentMedicalEmergency: true,
    saveAsDraft: false,
  });
  const [wizardDocs, setWizardDocs] = useState<
    Array<{ label: string; fileName: string; mimeType: string; sizeBytes: number; contentBase64: string }>
  >([]);
  const [wizardProofDoc, setWizardProofDoc] = useState<{
    label: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    contentBase64: string;
  } | null>(null);

  const readBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const s = String(reader.result || '');
        resolve(s.includes(',') ? s.slice(s.indexOf(',') + 1) : s);
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

  async function handleWizardFile(label: string, file: File | null, isProof = false) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFormError(`"${file.name}" exceeds the 5 MB limit.`);
      return;
    }
    setFormError(null);
    const contentBase64 = await readBase64(file);
    const item = {
      label,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      contentBase64,
    };
    if (isProof) setWizardProofDoc(item);
    else setWizardDocs((prev) => [...prev.filter((d) => d.label !== label), item]);
  }

  const [reviewEntry, setReviewEntry] = useState({
    stage: 'DOCUMENT_CHECK',
    outcome: 'PASS',
    score: '',
    maxScore: '100',
    notes: '',
  });
  const [decisionStatus, setDecisionStatus] = useState<AdmissionStatus>(AdmissionStatus.APPROVED);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [offerConditions, setOfferConditions] = useState('');
  const [convertForm, setConvertForm] = useState({ classGroupId: '', streamId: '' });

  const institutionsQuery = useQuery({
    queryKey: ['institutions-picker'],
    queryFn: () => api.listInstitutions({ limit: 100 }),
  });

  const institutions = institutionsQuery.data?.data ?? [];
  useEffect(() => {
    if (!selectedInstitutionId && institutions.length > 0) {
      setSelectedInstitutionId(institutions[0].id);
    }
  }, [institutions, selectedInstitutionId]);

  const activeInst = institutions.find((i) => i.id === selectedInstitutionId) ?? null;
  const terminology = getLearnerTerminology(activeInst?.type);
  const isTertiary =
    activeInst?.type === 'COLLEGE' ||
    activeInst?.type === 'UNIVERSITY' ||
    activeInst?.type === 'VOCATIONAL';
  const isEce = activeInst?.type === 'ECE';
  const isSecondary = activeInst?.type === 'SECONDARY' || activeInst?.type === 'COMBINED_SCHOOL';

  useEffect(() => {
    setNewForm((prev) =>
      prev.guardianRelationship === 'Parent' || prev.guardianRelationship === 'Next of Kin'
        ? { ...prev, guardianRelationship: terminology.defaultRelationship }
        : prev,
    );
  }, [terminology.defaultRelationship]);

  const yearsQuery = useQuery({
    queryKey: ['academic-years', selectedInstitutionId],
    queryFn: () => api.listAcademicYears(selectedInstitutionId || undefined),
    enabled: Boolean(selectedInstitutionId),
  });
  const levelsQuery = useQuery({
    queryKey: ['education-levels', selectedInstitutionId],
    queryFn: () => api.listEducationLevels(selectedInstitutionId || undefined),
    enabled: Boolean(selectedInstitutionId),
  });
  const programsQuery = useQuery({
    queryKey: ['programs', selectedInstitutionId],
    queryFn: () => api.listPrograms(selectedInstitutionId || undefined),
    enabled: Boolean(selectedInstitutionId),
  });
  const classesQuery = useQuery({
    queryKey: ['class-groups', selectedInstitutionId],
    queryFn: () => api.listClassGroups({ institutionId: selectedInstitutionId || undefined }),
    enabled: Boolean(selectedInstitutionId),
  });
  const admissionsQuery = useQuery({
    queryKey: ['admissions', selectedInstitutionId, search, statusFilter],
    queryFn: () =>
      api.listAdmissions({
        institutionId: selectedInstitutionId || undefined,
        search: search || undefined,
        status: statusFilter || undefined,
        limit: 50,
      }),
    enabled: Boolean(selectedInstitutionId),
  });
  const detailQuery = useQuery({
    queryKey: ['admission-detail', detailAppId],
    queryFn: () => api.getAdmission(detailAppId!),
    enabled: Boolean(detailAppId),
  });

  const allGrades = (levelsQuery.data ?? []).flatMap((l) => l.gradeLevels ?? []);
  const selectedClassObj = (classesQuery.data ?? []).find((c) => c.id === convertForm.classGroupId);

  const createMut = useMutation({
    mutationFn: (asDraft: boolean) =>
      api.createAdmission({
        institutionId: selectedInstitutionId,
        campusId: newForm.campusId || undefined,
        academicYearId: newForm.academicYearId || undefined,
        targetGradeLevelId: newForm.targetGradeLevelId || undefined,
        programId: newForm.programId || undefined,
        firstName: newForm.firstName,
        lastName: newForm.lastName,
        preferredName: newForm.preferredName || undefined,
        dateOfBirth: newForm.dateOfBirth || undefined,
        gender: newForm.gender,
        nationality: newForm.nationality || undefined,
        birthCertificateNumber: newForm.birthCertificateNumber || undefined,
        nrcNumber: newForm.nrcNumber || undefined,
        passportNumber: newForm.passportNumber || undefined,
        studyMode: isTertiary ? newForm.studyMode : undefined,
        intakeLabel: isTertiary ? newForm.intakeLabel : undefined,
        previousSchool: newForm.previousSchool || undefined,
        previousQualification: newForm.previousQualification || undefined,
        previousExamBoard: newForm.previousExamBoard || undefined,
        subjectPreferences: newForm.subjectPreferencesText
          ? newForm.subjectPreferencesText.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
        guardianName: newForm.guardianName,
        guardianRelationship: newForm.guardianRelationship,
        guardianPhone: newForm.guardianPhone,
        guardianEmail: newForm.guardianEmail || undefined,
        admissionFeeAmount: newForm.admissionFeeAmount || undefined,
        documents: [
          ...wizardDocs,
          ...(wizardProofDoc ? [wizardProofDoc] : []),
        ].map(({ label, fileName, mimeType, contentBase64 }) => ({
          label,
          fileName,
          mimeType,
          contentBase64,
        })),
        paymentSubmission: {
          method: newForm.paymentMethod,
          reference: newForm.paymentReference.trim() || undefined,
          payerName: newForm.payerName.trim() || undefined,
          payerPhone: newForm.payerPhone.trim() || undefined,
          amountDeclared: newForm.admissionFeeAmount || undefined,
        },
        consentSnapshot: {
          dataProtectionAccepted: newForm.consentDataProtection,
          medicalEmergencyAuthorized: newForm.consentMedicalEmergency,
          acceptedAt: new Date().toISOString(),
        },
        saveAsDraft: asDraft,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admissions'] });
      setWizardOpen(false);
      setWizardStep(1);
      setWizardDocs([]);
      setWizardProofDoc(null);
      setFormError(null);
      setBannerSuccess(`Application ${res.applicationNumber} saved (${res.status}).`);
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'Unable to save application'),
  });

  const addReviewMut = useMutation({
    mutationFn: () =>
      api.addAdmissionReview(detailAppId!, {
        stage: reviewEntry.stage,
        outcome: reviewEntry.outcome,
        score: reviewEntry.score || undefined,
        maxScore: reviewEntry.score ? reviewEntry.maxScore : undefined,
        notes: reviewEntry.notes || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admission-detail', detailAppId] });
      setReviewEntry((r) => ({ ...r, score: '', notes: '' }));
      setBannerSuccess('Review / assessment entry recorded.');
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'Failed to record review'),
  });

  const decisionMut = useMutation({
    mutationFn: () =>
      api.decideAdmission(detailAppId!, {
        status: decisionStatus,
        reviewNotes: decisionNotes || undefined,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admissions'] });
      queryClient.invalidateQueries({ queryKey: ['admission-detail', detailAppId] });
      setBannerSuccess(`Application transitioned to ${res.status}.`);
      setFormError(null);
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'Invalid status transition'),
  });

  const issueOfferMut = useMutation({
    mutationFn: () =>
      api.issueAdmissionOffer(detailAppId!, {
        conditions: offerConditions || undefined,
        studyMode: isTertiary ? newForm.studyMode : undefined,
        intakeLabel: isTertiary ? newForm.intakeLabel : undefined,
      }),
    onSuccess: (offer) => {
      queryClient.invalidateQueries({ queryKey: ['admissions'] });
      queryClient.invalidateQueries({ queryKey: ['admission-detail', detailAppId] });
      setOfferConditions('');
      setBannerSuccess(`Offer letter ${offer.offerNumber} issued.`);
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'Could not issue offer'),
  });

  const respondOfferMut = useMutation({
    mutationFn: (p: { offerId: string; response: 'ACCEPT' | 'DECLINE' | 'DEFER' }) =>
      api.respondAdmissionOffer(detailAppId!, p.offerId, { response: p.response }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admissions'] });
      queryClient.invalidateQueries({ queryKey: ['admission-detail', detailAppId] });
      queryClient.invalidateQueries({ queryKey: ['registrations'] });
      setBannerSuccess(
        res.registration
          ? `Offer accepted! Student Registration initiated (status: ${res.registration.status}). Complete registration before enrolment.`
          : `Offer updated (${res.offer.status}).`,
      );
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'Offer response failed'),
  });

  const convertMut = useMutation({
    mutationFn: () =>
      api.convertAdmissionToStudent(convertApp!.id, {
        classGroupId: convertForm.classGroupId || undefined,
        streamId: convertForm.streamId || undefined,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admissions'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['registrations'] });
      setConvertApp(null);
      setBannerSuccess(`Converted ${res.student.firstName} ${res.student.lastName} (${res.student.admissionNumber}).`);
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'Unable to convert application'),
  });

  function badgeVariant(status: AdmissionStatus) {
    switch (status) {
      case AdmissionStatus.APPROVED:
      case AdmissionStatus.OFFER_ISSUED:
        return 'info';
      case AdmissionStatus.OFFER_ACCEPTED:
      case AdmissionStatus.ENROLLED:
        return 'success';
      case AdmissionStatus.REJECTED:
      case AdmissionStatus.OFFER_DECLINED:
      case AdmissionStatus.WITHDRAWN:
        return 'danger';
      case AdmissionStatus.UNDER_REVIEW:
      case AdmissionStatus.DOCUMENTS_PENDING:
      case AdmissionStatus.ASSESSMENT_PENDING:
      case AdmissionStatus.DEFERRED:
        return 'warning';
      default:
        return 'default';
    }
  }

  const activeDetail = detailQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            {isParentView
              ? `My Children's Applications`
              : isStudentView
                ? 'My Admission Status'
                : 'Admissions Pipeline'}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            {isParentView
              ? 'Track your submitted applications, review admission decisions, and respond to offer letters.'
              : isStudentView
                ? 'View your admission application status, reviews, and formal offer letters.'
                : 'Level-aware applications, document checks, interviews, decisions, and formal offer letters. Accepting an offer starts Student Registration separately.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {institutions.length > 1 && (
            <div className="w-60">
              <Select
                aria-label="Institution"
                value={selectedInstitutionId}
                onChange={(e) => setSelectedInstitutionId(e.target.value)}
              >
                {institutions.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {canCreateApp && (
            <Button
              onClick={() => {
                setFormError(null);
                setWizardStep(1);
                setNewForm((f) => ({
                  ...f,
                  campusId: activeInst?.campuses?.[0]?.id ?? '',
                  academicYearId: yearsQuery.data?.[0]?.id ?? '',
                  targetGradeLevelId: allGrades[0]?.id ?? '',
                  programId: programsQuery.data?.[0]?.id ?? '',
                }));
                setWizardOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Application Wizard
            </Button>
          )}
        </div>
      </div>

      {bannerSuccess && <Alert variant="success">{bannerSuccess}</Alert>}

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder={terminology.searchAdmissionsPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#172033]"
          >
            <option value="">All Statuses</option>
            {Object.values(AdmissionStatus).map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {admissionsQuery.isLoading ? (
        <LoadingState label="Loading admission applications..." />
      ) : (admissionsQuery.data?.data ?? []).length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No admission applications found"
          description="Launch the multi-step Application Wizard to submit a prospective applicant."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                <tr>
                  <th className="px-6 py-3 font-medium">Applicant</th>
                  <th className="px-6 py-3 font-medium">Target Intake</th>
                  <th className="px-6 py-3 font-medium">{terminology.contactSingular}</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {admissionsQuery.data?.data.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-[#172033]">
                        {app.firstName} {app.lastName}
                      </p>
                      <p className="font-mono text-xs text-[#64748B]">{app.applicationNumber}</p>
                    </td>
                    <td className="px-6 py-4 text-xs text-[#172033]">
                      {app.targetGradeLevel?.name ?? 'General'}
                      <div className="text-[#64748B]">
                        {app.academicYear?.name ?? ''} {app.campus ? `· ${app.campus.name}` : ''}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-xs text-[#172033]">
                      {app.guardianName} ({app.guardianRelationship})
                      <div className="text-[#64748B]">{app.guardianPhone}</div>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant={badgeVariant(app.status)}>{app.status.replace(/_/g, ' ')}</Badge>
                      {app.reviewedAt && (
                        <div className="mt-0.5 text-[10px] text-[#64748B]">
                          {formatDateTime(app.reviewedAt)}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setFormError(null);
                            setDetailAppId(app.id);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details & Offers
                        </Button>
                        {canQuickEnrol && app.status === AdmissionStatus.APPROVED && (
                          <Button
                            size="sm"
                            variant="teal"
                            onClick={() => {
                              setFormError(null);
                              setConvertApp(app);
                              setConvertForm({ classGroupId: '', streamId: '' });
                            }}
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Quick Enrol
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Multi-Step Education-Level-Aware Application Wizard */}
      <Modal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title={`New Application — ${activeInst?.type ?? 'INSTITUTION'} (Step ${wizardStep} of 6)`}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 text-center text-[11px] font-medium sm:grid-cols-6">
            {[
              '1. Intake',
              '2. Personal',
              isTertiary ? '3. Qualifications' : '3. Level Details',
              '4. Contact',
              '5. Documents',
              '6. Payment',
            ].map(
              (label, idx) => (
                <div
                  key={label}
                  className={`rounded-md py-1.5 ${
                    wizardStep === idx + 1
                      ? 'bg-[#173B65] text-white'
                      : wizardStep > idx + 1
                        ? 'bg-teal-50 text-teal-800'
                        : 'bg-slate-100 text-[#64748B]'
                  }`}
                >
                  {label}
                </div>
              ),
            )}
          </div>
          {formError && <Alert variant="error">{formError}</Alert>}

          {wizardStep === 1 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Campus"
                value={newForm.campusId}
                onChange={(e) => setNewForm({ ...newForm, campusId: e.target.value })}
              >
                <option value="">Select campus</option>
                {(activeInst?.campuses ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Select
                label="Academic Year"
                value={newForm.academicYearId}
                onChange={(e) => setNewForm({ ...newForm, academicYearId: e.target.value })}
              >
                <option value="">Select year</option>
                {(yearsQuery.data ?? []).map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </Select>
              <Select
                label={isTertiary ? 'Target Level / Year' : 'Target Grade'}
                value={newForm.targetGradeLevelId}
                onChange={(e) => setNewForm({ ...newForm, targetGradeLevelId: e.target.value })}
              >
                <option value="">Select grade</option>
                {allGrades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
              {isTertiary && (
                <Select
                  label="Programme Applied For"
                  value={newForm.programId}
                  onChange={(e) => setNewForm({ ...newForm, programId: e.target.value })}
                >
                  <option value="">Select programme</option>
                  {(programsQuery.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </option>
                  ))}
                </Select>
              )}
              {isTertiary && (
                <>
                  <Select
                    label="Study Mode"
                    value={newForm.studyMode}
                    onChange={(e) => setNewForm({ ...newForm, studyMode: e.target.value })}
                  >
                    <option value="FULL_TIME">Full-Time</option>
                    <option value="PART_TIME">Part-Time / Evening</option>
                    <option value="DISTANCE">Distance / Online</option>
                  </Select>
                  <Input
                    label="Intake Label"
                    value={newForm.intakeLabel}
                    onChange={(e) => setNewForm({ ...newForm, intakeLabel: e.target.value })}
                  />
                </>
              )}
            </div>
          )}

          {wizardStep === 2 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="First Name *" value={newForm.firstName} onChange={(e) => setNewForm({ ...newForm, firstName: e.target.value })} required />
              <Input label="Last Name *" value={newForm.lastName} onChange={(e) => setNewForm({ ...newForm, lastName: e.target.value })} required />
              <Input label="Preferred Name" value={newForm.preferredName} onChange={(e) => setNewForm({ ...newForm, preferredName: e.target.value })} />
              <Input label="Date of Birth" type="date" value={newForm.dateOfBirth} onChange={(e) => setNewForm({ ...newForm, dateOfBirth: e.target.value })} />
              <Select label="Gender" value={newForm.gender} onChange={(e) => setNewForm({ ...newForm, gender: e.target.value as Gender })}>
                <option value={Gender.UNSPECIFIED}>Unspecified</option>
                <option value={Gender.FEMALE}>Female</option>
                <option value={Gender.MALE}>Male</option>
                <option value={Gender.OTHER}>Other</option>
              </Select>
              <Input label="Nationality" value={newForm.nationality} onChange={(e) => setNewForm({ ...newForm, nationality: e.target.value })} />
              {!isTertiary ? (
                <Input label="Birth Certificate No. (Optional)" value={newForm.birthCertificateNumber} onChange={(e) => setNewForm({ ...newForm, birthCertificateNumber: e.target.value })} />
              ) : (
                <Input label="NRC Number (Optional)" value={newForm.nrcNumber} onChange={(e) => setNewForm({ ...newForm, nrcNumber: e.target.value })} />
              )}
              <Input label="Passport Number (International)" value={newForm.passportNumber} onChange={(e) => setNewForm({ ...newForm, passportNumber: e.target.value })} />
            </div>
          )}

          {wizardStep === 3 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label={isEce ? 'Previous Daycare / Preschool' : 'Previous Institution'}
                value={newForm.previousSchool}
                onChange={(e) => setNewForm({ ...newForm, previousSchool: e.target.value })}
              />
              {isTertiary && (
                <>
                  <Input
                    label="Highest Qualification"
                    placeholder="e.g. Grade 12 Certificate (5 O-Levels)"
                    value={newForm.previousQualification}
                    onChange={(e) => setNewForm({ ...newForm, previousQualification: e.target.value })}
                  />
                  <Input
                    label="Examination Board"
                    value={newForm.previousExamBoard}
                    onChange={(e) => setNewForm({ ...newForm, previousExamBoard: e.target.value })}
                  />
                </>
              )}
              {isSecondary && (
                <Input
                  label="Subject Preferences (comma-separated)"
                  placeholder="Maths, Physics, Chemistry, English"
                  value={newForm.subjectPreferencesText}
                  onChange={(e) => setNewForm({ ...newForm, subjectPreferencesText: e.target.value })}
                />
              )}
              <Input
                label="Application Fee Amount"
                value={newForm.admissionFeeAmount}
                onChange={(e) => setNewForm({ ...newForm, admissionFeeAmount: e.target.value })}
              />
            </div>
          )}

          {wizardStep === 4 && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label={`${terminology.contactSingular} Full Name *`}
                  value={newForm.guardianName}
                  onChange={(e) => setNewForm({ ...newForm, guardianName: e.target.value })}
                  required
                />
                <Input
                  label="Relationship"
                  value={newForm.guardianRelationship}
                  onChange={(e) => setNewForm({ ...newForm, guardianRelationship: e.target.value })}
                />
                <Input
                  label={`${terminology.contactSingular} Phone *`}
                  value={newForm.guardianPhone}
                  onChange={(e) => setNewForm({ ...newForm, guardianPhone: e.target.value })}
                  required
                />
                <Input
                  label={`${terminology.contactSingular} Email`}
                  type="email"
                  value={newForm.guardianEmail}
                  onChange={(e) => setNewForm({ ...newForm, guardianEmail: e.target.value })}
                />
              </div>
              <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-xs text-[#172033]">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={newForm.consentDataProtection}
                    onChange={(e) => setNewForm({ ...newForm, consentDataProtection: e.target.checked })}
                  />
                  Consent to personal data processing (Data Protection Act No. 3 of 2021)
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={newForm.consentMedicalEmergency}
                    onChange={(e) => setNewForm({ ...newForm, consentMedicalEmergency: e.target.checked })}
                  />
                  Emergency medical contact authorisation
                </label>
              </div>
            </div>
          )}

          {wizardStep === 5 && (
            <div className="space-y-3">
              <p className="text-xs text-[#64748B]">
                Upload supporting documents (PDF, PNG, JPEG, WEBP, DOCX — max 5 MB per file).
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {(isTertiary
                  ? [
                      'NRC / Passport Copy',
                      'Grade 12 Certificate / Results Transcript',
                      'Passport Photograph',
                      'Other Supporting Document',
                    ]
                  : isEce
                    ? [
                        'Birth Certificate',
                        'Child Photograph',
                        'Parent / Guardian ID',
                        'Immunisation / Medical Record',
                      ]
                    : [
                        'Birth Certificate',
                        'Previous School Report / Results',
                        'Transfer Letter',
                        'Student Photograph',
                      ]
                ).map((slotLabel) => {
                  const doc = wizardDocs.find((d) => d.label === slotLabel);
                  return (
                    <div
                      key={slotLabel}
                      className="rounded-lg border border-dashed border-slate-300 bg-white p-3"
                    >
                      <p className="text-xs font-semibold text-[#172033]">{slotLabel}</p>
                      {doc ? (
                        <div className="mt-1.5 flex items-center justify-between gap-2 rounded bg-emerald-50 px-2 py-1 text-[11px] text-emerald-900">
                          <span className="truncate">{doc.fileName}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setWizardDocs((prev) => prev.filter((d) => d.label !== slotLabel))
                            }
                            className="text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p className="mt-1 text-[11px] text-[#64748B]">No file selected</p>
                      )}
                      <label className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100">
                        <FileUp className="h-3 w-3" />
                        {doc ? 'Replace' : 'Upload File'}
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.webp,.docx"
                          className="hidden"
                          onChange={(e) => {
                            void handleWizardFile(slotLabel, e.target.files?.[0] ?? null);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {wizardStep === 6 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <CreditCard className="h-4 w-4 text-[#173B65]" />
                <span>
                  Application fee payment details are recorded as{' '}
                  <strong>PENDING VERIFICATION</strong> until confirmed by Finance.
                </span>
              </div>
              <PaymentProviderPicker
                value={newForm.paymentMethod}
                onChange={(method) => setNewForm({ ...newForm, paymentMethod: method })}
                compact
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Application Fee Amount"
                  value={newForm.admissionFeeAmount}
                  onChange={(e) => setNewForm({ ...newForm, admissionFeeAmount: e.target.value })}
                />
                <Input
                  label="Transaction Reference (Optional)"
                  placeholder="e.g. MM261228XYZ"
                  value={newForm.paymentReference}
                  onChange={(e) => setNewForm({ ...newForm, paymentReference: e.target.value })}
                />
                <Input
                  label="Payer Phone (Optional)"
                  value={newForm.payerPhone}
                  onChange={(e) => setNewForm({ ...newForm, payerPhone: e.target.value })}
                />
              </div>
              <div className="rounded-lg border border-dashed border-slate-300 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    <strong>Proof of Payment:</strong>{' '}
                    {wizardProofDoc ? wizardProofDoc.fileName : 'None attached (optional)'}
                  </span>
                  <div className="flex gap-2">
                    {wizardProofDoc && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setWizardProofDoc(null)}
                      >
                        Remove
                      </Button>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100">
                      <FileUp className="h-3 w-3" />
                      {wizardProofDoc ? 'Replace Receipt' : 'Upload Receipt'}
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp,.docx"
                        className="hidden"
                        onChange={(e) => {
                          void handleWizardFile('Proof of Payment', e.target.files?.[0] ?? null, true);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={wizardStep === 1}
              onClick={() => setWizardStep((s) => Math.max(1, s - 1))}
            >
              Previous
            </Button>
            <div className="flex gap-2">
              {wizardStep === 6 ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    isLoading={createMut.isPending}
                    onClick={() => createMut.mutate(true)}
                  >
                    Save Draft
                  </Button>
                  <Button
                    type="button"
                    variant="teal"
                    isLoading={createMut.isPending}
                    onClick={() => createMut.mutate(false)}
                  >
                    Submit Application
                  </Button>
                </>
              ) : (
                <Button type="button" onClick={() => setWizardStep((s) => Math.min(6, s + 1))}>
                  Next Step
                </Button>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {/* Application Detail, Reviews, Decisions & Offers Modal */}
      <Modal
        open={Boolean(detailAppId)}
        onClose={() => setDetailAppId(null)}
        title={activeDetail ? `${activeDetail.applicationNumber} — ${activeDetail.firstName} ${activeDetail.lastName}` : 'Application Details'}
        maxWidth="max-w-3xl"
      >
        {detailQuery.isLoading || !activeDetail ? (
          <LoadingState label="Loading application..." />
        ) : (
          <div className="space-y-4">
            {formError && <Alert variant="error">{formError}</Alert>}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-xs">
              <div>
                <Badge variant={badgeVariant(activeDetail.status)}>
                  {activeDetail.status.replace(/_/g, ' ')}
                </Badge>{' '}
                <span className="ml-2 text-[#64748B]">
                  {terminology.contactSingular}: {activeDetail.guardianName} ({activeDetail.guardianPhone})
                </span>
              </div>
              <span className="text-[#64748B]">
                Submitted {activeDetail.submittedAt ? formatDateTime(activeDetail.submittedAt) : 'Draft'}
              </span>
            </div>

            {/* Record Review / Assessment */}
            {canReviewApp && (
              <Card className="space-y-3 p-4">
                <h4 className="text-xs font-semibold uppercase text-[#64748B]">
                  1. Document Check / Interview / Entrance Assessment
                </h4>
                <div className="grid gap-2 sm:grid-cols-4">
                  <Select value={reviewEntry.stage} onChange={(e) => setReviewEntry({ ...reviewEntry, stage: e.target.value })}>
                    <option value="DOCUMENT_CHECK">Document Check</option>
                    <option value="INTERVIEW">Interview</option>
                    <option value="ENTRANCE_EXAM">Entrance Exam</option>
                    <option value="ELIGIBILITY">Eligibility</option>
                  </Select>
                  <Select value={reviewEntry.outcome} onChange={(e) => setReviewEntry({ ...reviewEntry, outcome: e.target.value })}>
                    <option value="PASS">Pass</option>
                    <option value="RECOMMENDED">Recommended</option>
                    <option value="WAITLIST">Waitlist</option>
                    <option value="FAIL">Fail</option>
                  </Select>
                  <Input placeholder="Score" value={reviewEntry.score} onChange={(e) => setReviewEntry({ ...reviewEntry, score: e.target.value })} />
                  <Button size="sm" onClick={() => addReviewMut.mutate()} isLoading={addReviewMut.isPending}>
                    Add Review
                  </Button>
                </div>
                {(activeDetail.reviews?.length ?? 0) > 0 && (
                  <div className="space-y-1 text-xs text-[#64748B]">
                    {activeDetail.reviews?.map((rv) => (
                      <div key={rv.id}>
                        <strong>{rv.stage}</strong>: {rv.outcome}
                        {rv.score ? ` (${rv.score}/${rv.maxScore ?? 100})` : ''} — {rv.notes || 'Recorded'}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}

            {/* Admission Decision */}
            {canDecideApp && activeDetail.status !== AdmissionStatus.ENROLLED && (
              <Card className="space-y-3 p-4">
                <h4 className="text-xs font-semibold uppercase text-[#64748B]">
                  2. Admission Decision (Validated Lifecycle)
                </h4>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Select value={decisionStatus} onChange={(e) => setDecisionStatus(e.target.value as AdmissionStatus)}>
                    {canReviewApp && (
                      <>
                        <option value={AdmissionStatus.UNDER_REVIEW}>Under Review</option>
                        <option value={AdmissionStatus.DOCUMENTS_PENDING}>Documents Pending</option>
                        <option value={AdmissionStatus.ASSESSMENT_PENDING}>Assessment Pending</option>
                      </>
                    )}
                    {canApproveApp && <option value={AdmissionStatus.APPROVED}>Approved</option>}
                    {canRejectApp && (
                      <>
                        <option value={AdmissionStatus.REJECTED}>Rejected</option>
                        <option value={AdmissionStatus.DEFERRED}>Deferred</option>
                        <option value={AdmissionStatus.WITHDRAWN}>Withdrawn</option>
                      </>
                    )}
                  </Select>
                  <Input placeholder="Decision notes..." value={decisionNotes} onChange={(e) => setDecisionNotes(e.target.value)} />
                  <Button size="sm" onClick={() => decisionMut.mutate()} isLoading={decisionMut.isPending}>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Record Decision
                  </Button>
                </div>
              </Card>
            )}

            {/* Offer Letter Management */}
            <Card className="space-y-3 p-4">
              <h4 className="text-xs font-semibold uppercase text-[#64748B]">
                3. Offer Letters (Accepting starts Student Registration separately)
              </h4>
              {canApproveApp &&
                (activeDetail.status === AdmissionStatus.APPROVED ||
                  activeDetail.status === AdmissionStatus.OFFER_ISSUED) && (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Conditions (optional)..."
                      value={offerConditions}
                      onChange={(e) => setOfferConditions(e.target.value)}
                    />
                    <Button size="sm" variant="teal" onClick={() => issueOfferMut.mutate()} isLoading={issueOfferMut.isPending}>
                      Issue Offer Letter
                    </Button>
                  </div>
                )}
              {(activeDetail.offers ?? []).map((offer) => (
                <div key={offer.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3 text-xs">
                  <div>
                    <p className="font-mono font-semibold text-[#172033]">
                      {offer.offerNumber} · <Badge variant="info">{offer.status}</Badge>
                    </p>
                    <p className="text-[#64748B]">{offer.conditions || 'Standard admission terms'}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <a
                      href={`/api/v1/admissions/${activeDetail.id}/offers/${offer.id}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"
                    >
                      <FileDown className="h-3 w-3" />
                      PDF
                    </a>
                    {offer.status === 'ISSUED' && (
                      <>
                        <Button size="sm" variant="teal" onClick={() => respondOfferMut.mutate({ offerId: offer.id, response: 'ACCEPT' })}>
                          Accept Offer
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => respondOfferMut.mutate({ offerId: offer.id, response: 'DECLINE' })}>
                          Decline
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </Card>
          </div>
        )}
      </Modal>

      {/* Legacy Quick Convert Modal */}
      <Modal
        open={Boolean(convertApp)}
        onClose={() => setConvertApp(null)}
        title={`Quick Enrol ${terminology.learnerSingular}`}
        description="Creates Student, Guardian, Registration record, and optional Enrollment."
      >
        {convertApp && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              convertMut.mutate();
            }}
            className="space-y-4"
          >
            <Alert variant="info">
              {convertApp.firstName} {convertApp.lastName} ({convertApp.applicationNumber})
            </Alert>
            <Select
              label="Assign Class Group (Optional)"
              value={convertForm.classGroupId}
              onChange={(e) => setConvertForm({ classGroupId: e.target.value, streamId: '' })}
            >
              <option value="">No class assignment yet</option>
              {(classesQuery.data ?? []).map((cg) => (
                <option key={cg.id} value={cg.id}>
                  {cg.name}
                </option>
              ))}
            </Select>
            {selectedClassObj && (selectedClassObj.streams?.length ?? 0) > 0 && (
              <Select
                label="Assign Stream"
                value={convertForm.streamId}
                onChange={(e) => setConvertForm({ ...convertForm, streamId: e.target.value })}
              >
                <option value="">None</option>
                {selectedClassObj.streams?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConvertApp(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="teal" isLoading={convertMut.isPending}>
                Confirm Quick Enrol
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
