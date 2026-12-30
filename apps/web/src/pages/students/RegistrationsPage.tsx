import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  PERMISSIONS,
  RegistrationStatus,
  RegistrationType,
  SYSTEM_ROLE_CODES,
  type StudentRegistrationDto,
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

export function RegistrationsPage() {
  const { api, user, activeTenantId, activeInstitutionId } = useAuth();
  const queryClient = useQueryClient();
  const access = buildUserAccessProfile(user, activeTenantId, activeInstitutionId);

  const canInitiateReturning = access.hasAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_CREATE,
    PERMISSIONS.ADMISSIONS_MANAGE,
  );
  const canAssessFees = access.hasAnyPermission(
    PERMISSIONS.FINANCE_WRITE,
    PERMISSIONS.FINANCE_READ,
    PERMISSIONS.STUDENTS_REGISTRATION_APPROVE,
    PERMISSIONS.ADMISSIONS_MANAGE,
  );
  const canOverrideFees = access.hasAnyPermission(
    PERMISSIONS.FINANCE_REFUND_APPROVE,
    PERMISSIONS.STUDENTS_REGISTRATION_APPROVE,
    PERMISSIONS.ADMISSIONS_MANAGE,
  );
  const canVerifyReg = access.hasAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_VERIFY,
    PERMISSIONS.STUDENTS_REGISTRATION_CREATE,
    PERMISSIONS.ADMISSIONS_MANAGE,
  );
  const canApproveReg = access.hasAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_APPROVE,
    PERMISSIONS.ADMISSIONS_MANAGE,
  );
  const canCancelReg = access.hasAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_CANCEL,
    PERMISSIONS.ADMISSIONS_MANAGE,
  );
  const isFinanceOnly =
    !canApproveReg &&
    !canVerifyReg &&
    access.hasAnyPermission(PERMISSIONS.FINANCE_READ, PERMISSIONS.FINANCE_WRITE);
  const isParentView =
    !canApproveReg &&
    !canVerifyReg &&
    !isFinanceOnly &&
    access.hasAnyRole(SYSTEM_ROLE_CODES.PARENT, SYSTEM_ROLE_CODES.GUARDIAN);
  const isStudentView =
    !canApproveReg &&
    !canVerifyReg &&
    !isFinanceOnly &&
    !isParentView &&
    access.hasAnyRole(SYSTEM_ROLE_CODES.STUDENT);

  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [returningOpen, setReturningOpen] = useState(false);
  const [selectedRegId, setSelectedRegId] = useState<string | null>(null);
  const [feeAmount, setFeeAmount] = useState('500.00');
  const [overrideReason, setOverrideReason] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [returningForm, setReturningForm] = useState({
    studentId: '',
    academicYearId: '',
    termId: '',
    gradeLevelId: '',
    programId: '',
    progressionType: 'PROMOTED',
  });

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

  const registrationsQuery = useQuery({
    queryKey: ['registrations', selectedInstitutionId, statusFilter, typeFilter, search],
    queryFn: () =>
      api.listRegistrations({
        institutionId: selectedInstitutionId || undefined,
        status: statusFilter || undefined,
        registrationType: typeFilter || undefined,
        search: search || undefined,
        limit: 50,
      }),
    enabled: Boolean(selectedInstitutionId),
  });

  const detailQuery = useQuery({
    queryKey: ['registration-detail', selectedRegId],
    queryFn: () => api.getRegistration(selectedRegId!),
    enabled: Boolean(selectedRegId),
  });

  const studentsQuery = useQuery({
    queryKey: ['students-picker', selectedInstitutionId],
    queryFn: () => api.listStudents({ institutionId: selectedInstitutionId, limit: 100 }),
    enabled: Boolean(selectedInstitutionId) && returningOpen,
  });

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

  const allGrades = (levelsQuery.data ?? []).flatMap((l) => l.gradeLevels ?? []);
  const selectedYear = (yearsQuery.data ?? []).find((y) => y.id === returningForm.academicYearId);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['registrations'] });
    queryClient.invalidateQueries({ queryKey: ['registration-detail', selectedRegId] });
    queryClient.invalidateQueries({ queryKey: ['students'] });
  };

  const returningMut = useMutation({
    mutationFn: () =>
      api.initiateReturningRegistration({
        studentId: returningForm.studentId,
        academicYearId: returningForm.academicYearId,
        termId: returningForm.termId || undefined,
        gradeLevelId: returningForm.gradeLevelId || undefined,
        programId: returningForm.programId || undefined,
        progressionType: returningForm.progressionType,
      }),
    onSuccess: (res) => {
      refresh();
      setReturningOpen(false);
      setBanner({
        type: 'success',
        msg: `Returning registration started for ${res.registration.generatedStudentNumber}. Outstanding balance: ${res.outstandingBalance}.`,
      });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const assessFeeMut = useMutation({
    mutationFn: () =>
      api.assessRegistrationFees(selectedRegId!, {
        amount: feeAmount,
        description: `${terminology.learnerSingular} Registration Fee`,
      }),
    onSuccess: (res) => {
      refresh();
      setBanner({
        type: 'success',
        msg: res.invoice
          ? `Issued invoice ${res.invoice.invoiceNumber} (${res.invoice.currency} ${res.invoice.totalAmount}).`
          : 'Zero registration fee — marked cleared.',
      });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const overrideMut = useMutation({
    mutationFn: () => api.overrideRegistrationFee(selectedRegId!, overrideReason),
    onSuccess: () => {
      refresh();
      setOverrideReason('');
      setBanner({ type: 'success', msg: 'Authorised fee override recorded.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const submitMut = useMutation({
    mutationFn: () => api.submitRegistration(selectedRegId!),
    onSuccess: (res) => {
      refresh();
      setBanner({ type: 'success', msg: `Registration moved to ${res.status}.` });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const approveMut = useMutation({
    mutationFn: () => api.approveRegistration(selectedRegId!, { reason: 'Verified & approved' }),
    onSuccess: (res) => {
      refresh();
      setBanner({
        type: 'success',
        msg: `Registration approved! Official number: ${res.generatedStudentNumber}. Academic enrolment can now be created separately.`,
      });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const cancelMut = useMutation({
    mutationFn: () => api.cancelRegistration(selectedRegId!, cancelReason),
    onSuccess: () => {
      refresh();
      setCancelReason('');
      setBanner({ type: 'success', msg: 'Registration cancelled.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  function badgeVariant(status: RegistrationStatus) {
    switch (status) {
      case RegistrationStatus.REGISTERED:
        return 'success';
      case RegistrationStatus.PAYMENT_PENDING:
      case RegistrationStatus.DOCUMENT_VERIFICATION_PENDING:
        return 'warning';
      case RegistrationStatus.AWAITING_APPROVAL:
        return 'info';
      case RegistrationStatus.CANCELLED:
        return 'danger';
      default:
        return 'default';
    }
  }

  const rows = registrationsQuery.data?.data ?? [];
  const activeReg: StudentRegistrationDto | null = detailQuery.data ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            {isParentView
              ? `My Children's Registrations`
              : isStudentView
                ? 'My Registration Status'
                : isFinanceOnly
                  ? 'Registration Fee Clearance'
                  : `${terminology.learnerSingular} Registration`}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            {isParentView
              ? 'View your linked children’s registration status, fee clearance, and printable registration forms.'
              : isStudentView
                ? 'Track your registration status, student number, fee clearance, and printable registration form.'
                : isFinanceOnly
                  ? 'Assess registration invoices, verify fee clearance, and manage permitted fee overrides.'
                  : 'Verify documents, assess registration fees, issue permanent student numbers, and manage returning-student re-registration independently of admissions and academic enrolment.'}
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
          {canInitiateReturning && (
            <Button
              variant="teal"
              onClick={() => {
                setReturningForm((f) => ({
                  ...f,
                  academicYearId: yearsQuery.data?.[0]?.id ?? '',
                  gradeLevelId: allGrades[0]?.id ?? '',
                }));
                setReturningOpen(true);
              }}
            >
              <RefreshCw className="h-4 w-4" />
              Returning {terminology.learnerSingular}
            </Button>
          )}
        </div>
      </div>

      {banner && <Alert variant={banner.type}>{banner.msg}</Alert>}

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: 'Pending / Draft', count: rows.filter((r) => r.status === RegistrationStatus.REGISTRATION_PENDING).length },
          { label: 'Payment Pending', count: rows.filter((r) => r.status === RegistrationStatus.PAYMENT_PENDING).length },
          { label: 'Awaiting Approval', count: rows.filter((r) => r.status === RegistrationStatus.AWAITING_APPROVAL).length },
          { label: 'Registered', count: rows.filter((r) => r.status === RegistrationStatus.REGISTERED).length },
        ].map((kpi) => (
          <Card key={kpi.label} className="p-4">
            <p className="text-xs font-medium text-[#64748B]">{kpi.label}</p>
            <p className="mt-1 text-2xl font-bold text-[#172033]">{kpi.count}</p>
          </Card>
        ))}
      </div>

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name, application number, or student number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">All Types</option>
            <option value={RegistrationType.NEW_ADMISSION}>New Admission</option>
            <option value={RegistrationType.RETURNING_STUDENT}>Returning</option>
            <option value={RegistrationType.TRANSFER_IN}>Transfer In</option>
            <option value={RegistrationType.READMISSION}>Readmission</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">All Statuses</option>
            {Object.values(RegistrationStatus).map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {registrationsQuery.isLoading ? (
        <LoadingState label="Loading registration records..." />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No student registrations yet"
          description="Accept an admission offer or launch a Returning Student registration to begin."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                <tr>
                  <th className="px-6 py-3 font-medium">Person / ID</th>
                  <th className="px-6 py-3 font-medium">Type</th>
                  <th className="px-6 py-3 font-medium">Programme / Grade</th>
                  <th className="px-6 py-3 font-medium">Fees</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const fullName = r.student
                    ? `${r.student.firstName} ${r.student.lastName}`
                    : r.application
                      ? `${r.application.firstName} ${r.application.lastName}`
                      : 'Applicant';
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4">
                        <p className="font-semibold text-[#172033]">{fullName}</p>
                        <p className="font-mono text-xs text-[#64748B]">
                          {r.generatedStudentNumber ?? r.application?.applicationNumber ?? r.id.slice(0, 8)}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-xs text-[#172033]">
                        {r.registrationType.replace(/_/g, ' ')}
                      </td>
                      <td className="px-6 py-4 text-xs text-[#172033]">
                        {r.program?.name ?? r.gradeLevel?.name ?? '—'}
                        <div className="text-[#64748B]">{r.academicYear?.name ?? ''}</div>
                      </td>
                      <td className="px-6 py-4 text-xs">
                        <Badge variant={r.feeCleared ? 'success' : 'warning'}>
                          {r.feeCleared ? 'Cleared' : r.invoice ? `Bal ${r.invoice.balance}` : 'Unassessed'}
                        </Badge>
                      </td>
                      <td className="px-6 py-4">
                        <Badge variant={badgeVariant(r.status)}>{r.status.replace(/_/g, ' ')}</Badge>
                      </td>
                      <td className="px-6 py-4">
                        <Button size="sm" variant="outline" onClick={() => setSelectedRegId(r.id)}>
                          Open Workflow
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Returning Student Initiation Modal */}
      <Modal
        open={returningOpen}
        onClose={() => setReturningOpen(false)}
        title={`Returning ${terminology.learnerSingular} Registration`}
        description="Skips admissions completely and preserves the permanent student number."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            returningMut.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label={`Select Existing ${terminology.learnerSingular} *`}
            value={returningForm.studentId}
            onChange={(e) => setReturningForm({ ...returningForm, studentId: e.target.value })}
            required
          >
            <option value="">Choose student...</option>
            {(studentsQuery.data?.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.firstName} {s.lastName} ({s.admissionNumber})
              </option>
            ))}
          </Select>
          <Select
            label="Target Academic Year *"
            value={returningForm.academicYearId}
            onChange={(e) => setReturningForm({ ...returningForm, academicYearId: e.target.value, termId: '' })}
            required
          >
            <option value="">Select year</option>
            {(yearsQuery.data ?? []).map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </Select>
          {(selectedYear?.terms?.length ?? 0) > 0 && (
            <Select
              label="Target Semester / Term (Optional — tertiary)"
              value={returningForm.termId}
              onChange={(e) => setReturningForm({ ...returningForm, termId: e.target.value })}
            >
              <option value="">Annual Registration</option>
              {selectedYear?.terms?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Progression Type"
              value={returningForm.progressionType}
              onChange={(e) => setReturningForm({ ...returningForm, progressionType: e.target.value })}
            >
              <option value="PROMOTED">Promoted</option>
              <option value="REPEATED">Repetition</option>
              <option value="PROGRAM_CHANGE">Programme Change</option>
              <option value="READMISSION">Readmission</option>
            </Select>
            <Select
              label="Grade / Year Level"
              value={returningForm.gradeLevelId}
              onChange={(e) => setReturningForm({ ...returningForm, gradeLevelId: e.target.value })}
            >
              <option value="">Select grade</option>
              {allGrades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </div>
          {(programsQuery.data?.length ?? 0) > 0 && (
            <Select
              label="Programme (Tertiary)"
              value={returningForm.programId}
              onChange={(e) => setReturningForm({ ...returningForm, programId: e.target.value })}
            >
              <option value="">Keep current programme</option>
              {programsQuery.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </Select>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReturningOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="teal" isLoading={returningMut.isPending}>
              Start Re-Registration
            </Button>
          </div>
        </form>
      </Modal>

      {/* Registration Workflow Detail Modal */}
      <Modal
        open={Boolean(selectedRegId)}
        onClose={() => setSelectedRegId(null)}
        title={activeReg ? `Registration ${activeReg.generatedStudentNumber ?? activeReg.id.slice(0, 8)}` : 'Registration Details'}
        maxWidth="max-w-3xl"
      >
        {detailQuery.isLoading || !activeReg ? (
          <LoadingState label="Loading workflow..." />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-xs">
              <div>
                <p className="font-semibold text-[#172033]">
                  Status: <Badge variant={badgeVariant(activeReg.status)}>{activeReg.status.replace(/_/g, ' ')}</Badge>
                </p>
                <p className="mt-1 text-[#64748B]">
                  Student Number: <strong className="font-mono text-[#172033]">{activeReg.generatedStudentNumber ?? 'Assigned on approval'}</strong>
                </p>
              </div>
              <a
                href={`/api/v1/registrations/${activeReg.id}/form-pdf`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#172033] hover:bg-slate-100"
              >
                <FileDown className="h-3.5 w-3.5" />
                Printable Form PDF
              </a>
            </div>

            {activeReg.status !== RegistrationStatus.REGISTERED &&
              activeReg.status !== RegistrationStatus.CANCELLED &&
              (canAssessFees || canOverrideFees || canVerifyReg || canApproveReg || canCancelReg) && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {(canAssessFees || canOverrideFees) && (
                    <Card className="space-y-3 p-4">
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase text-[#64748B]">
                        <Receipt className="h-4 w-4" />
                        Fee Assessment &amp; Clearance
                      </h4>
                      {canAssessFees && (
                        <div className="flex gap-2">
                          <Input
                            label="Fee Amount"
                            value={feeAmount}
                            onChange={(e) => setFeeAmount(e.target.value)}
                          />
                          <Button
                            size="sm"
                            className="mt-6"
                            onClick={() => assessFeeMut.mutate()}
                            isLoading={assessFeeMut.isPending}
                          >
                            Assess Invoice
                          </Button>
                        </div>
                      )}
                      {canOverrideFees && (
                        <div className="flex gap-2">
                          <Input
                            label="Override Reason (Policy)"
                            placeholder="e.g. Scholarship / deferred payment"
                            value={overrideReason}
                            onChange={(e) => setOverrideReason(e.target.value)}
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-6"
                            disabled={!overrideReason.trim()}
                            onClick={() => overrideMut.mutate()}
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            Override
                          </Button>
                        </div>
                      )}
                    </Card>
                  )}

                  {(canVerifyReg || canApproveReg || canCancelReg) && (
                    <Card className="space-y-3 p-4">
                      <h4 className="text-xs font-semibold uppercase text-[#64748B]">
                        Verification &amp; Approval
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {canVerifyReg && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => submitMut.mutate()}
                            isLoading={submitMut.isPending}
                          >
                            Submit for Check
                          </Button>
                        )}
                        {canApproveReg && (
                          <Button
                            size="sm"
                            variant="teal"
                            onClick={() => approveMut.mutate()}
                            isLoading={approveMut.isPending}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve &amp; Issue Number
                          </Button>
                        )}
                      </div>
                      {canCancelReg && (
                        <div className="flex gap-2 pt-2">
                          <Input
                            label="Cancel Reason"
                            placeholder="Applicant withdrew..."
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-6 text-rose-600"
                            disabled={!cancelReason.trim()}
                            onClick={() => cancelMut.mutate()}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel
                          </Button>
                        </div>
                      )}
                    </Card>
                  )}
                </div>
              )}

            {(activeReg.history?.length ?? 0) > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase text-[#64748B]">
                  Audit Status History
                </h4>
                <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-slate-100 p-3 text-xs">
                  {activeReg.history?.map((h) => (
                    <div key={h.id} className="flex items-center justify-between gap-2">
                      <span>
                        <strong>{h.fromStatus ?? 'NEW'}</strong> → <strong>{h.toStatus}</strong>
                        {h.reason ? ` — ${h.reason}` : ''}
                      </span>
                      <span className="shrink-0 text-[#64748B]">{formatDateTime(h.createdAt)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
