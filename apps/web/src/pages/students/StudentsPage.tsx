import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreditCard,
  Download,
  GraduationCap,
  HeartPulse,
  Plus,
  Printer,
  Search,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Gender,
  StudentStatus,
  type BulkStudentImportResult,
  type StudentDto,
} from '@zamedu/types';
import { useAuth } from '@/lib/auth-context';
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
import { cn } from '@/lib/cn';
import { getLearnerTerminology } from '@/lib/institution-terminology';
import { PhotoCapturePicker } from '@/components/ui/PhotoCapturePicker';

const CSV_TEMPLATE =
  'firstName,middleName,lastName,gender,dateOfBirth,email,phone,address,previousSchool\n' +
  'Mulenga,,Chilufya,FEMALE,2012-05-14,,+260977100200,"Plot 10 Kabulonga, Lusaka",Kabulonga Primary\n' +
  'Dalitso,James,Phiri,MALE,2012-09-20,,+260966300400,"Plot 22 Woodlands, Lusaka",Woodlands Primary';

export function StudentsPage() {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [registerOpen, setRegisterOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'profile' | 'guardians' | 'enrollments' | 'idcard'>(
    'profile',
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [csvResult, setCsvResult] = useState<BulkStudentImportResult | null>(null);

  // Forms
  const [studentForm, setStudentForm] = useState({
    campusId: '',
    admissionNumber: '',
    firstName: '',
    middleName: '',
    lastName: '',
    dateOfBirth: '',
    gender: Gender.UNSPECIFIED,
    email: '',
    phone: '',
    address: '',
    previousSchool: '',
    bloodGroup: '',
    allergies: '',
    medicalNotes: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactRelation: '',
    photoUrl: null as string | null,
  });

  const [csvText, setCsvText] = useState(CSV_TEMPLATE);
  const [guardianForm, setGuardianForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    relationship: 'Mother',
    isPrimary: true,
  });
  const [enrollForm, setEnrollForm] = useState({
    academicYearId: '',
    campusId: '',
    gradeLevelId: '',
    classGroupId: '',
    streamId: '',
  });
  const [statusForm, setStatusForm] = useState({
    status: StudentStatus.TRANSFERRED,
    reason: '',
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

  useEffect(() => {
    setGuardianForm((prev) =>
      prev.relationship === 'Mother' ||
      prev.relationship === 'Parent' ||
      prev.relationship === 'Next of Kin'
        ? { ...prev, relationship: terminology.defaultRelationship }
        : prev,
    );
  }, [terminology.defaultRelationship]);

  const studentsQuery = useQuery({
    queryKey: ['students', selectedInstitutionId, search, statusFilter, page],
    queryFn: () =>
      api.listStudents({
        institutionId: selectedInstitutionId || undefined,
        search: search || undefined,
        status: statusFilter || undefined,
        page,
        limit: 20,
      }),
    enabled: Boolean(selectedInstitutionId),
  });

  const studentDetailQuery = useQuery({
    queryKey: ['student-detail', selectedStudentId],
    queryFn: () => api.getStudent(selectedStudentId!),
    enabled: Boolean(selectedStudentId),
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

  const classesQuery = useQuery({
    queryKey: ['class-groups', selectedInstitutionId],
    queryFn: () => api.listClassGroups({ institutionId: selectedInstitutionId || undefined }),
    enabled: Boolean(selectedInstitutionId),
  });

  const allGrades = (levelsQuery.data ?? []).flatMap((l) => l.gradeLevels ?? []);
  const selectedClassObj = (classesQuery.data ?? []).find((c) => c.id === enrollForm.classGroupId);

  const createStudentMut = useMutation({
    mutationFn: () =>
      api.createStudent({
        institutionId: selectedInstitutionId,
        campusId: studentForm.campusId || undefined,
        admissionNumber: studentForm.admissionNumber || undefined,
        firstName: studentForm.firstName,
        middleName: studentForm.middleName || undefined,
        lastName: studentForm.lastName,
        dateOfBirth: studentForm.dateOfBirth || undefined,
        gender: studentForm.gender,
        email: studentForm.email || undefined,
        phone: studentForm.phone || undefined,
        address: studentForm.address || undefined,
        previousSchool: studentForm.previousSchool || undefined,
        bloodGroup: studentForm.bloodGroup || undefined,
        allergies: studentForm.allergies || undefined,
        medicalNotes: studentForm.medicalNotes || undefined,
        emergencyContactName: studentForm.emergencyContactName || undefined,
        emergencyContactPhone: studentForm.emergencyContactPhone || undefined,
        emergencyContactRelation: studentForm.emergencyContactRelation || undefined,
        photoUrl: studentForm.photoUrl ?? undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      setRegisterOpen(false);
      setStudentForm((f) => ({ ...f, photoUrl: null }));
      setFormError(null);
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'Unable to register student'),
  });

  const updatePhotoMut = useMutation({
    mutationFn: (photoUrl: string | null) =>
      api.updateStudent(selectedStudentId!, { photoUrl }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student-detail', selectedStudentId] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      setFormError(null);
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'Unable to save ID photo'),
  });

  const importCsvMut = useMutation({
    mutationFn: () =>
      api.importStudentsCsv({
        institutionId: selectedInstitutionId,
        campusId: activeInst?.campuses?.[0]?.id,
        csvContent: csvText,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      setCsvResult(res);
      setFormError(null);
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'CSV import failed'),
  });

  const linkGuardianMut = useMutation({
    mutationFn: () =>
      api.linkGuardianToStudent(selectedStudentId!, {
        firstName: guardianForm.firstName,
        lastName: guardianForm.lastName,
        phone: guardianForm.phone,
        email: guardianForm.email || undefined,
        relationship: guardianForm.relationship,
        isPrimary: guardianForm.isPrimary,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student-detail', selectedStudentId] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      setGuardianForm({
        firstName: '',
        lastName: '',
        phone: '',
        email: '',
        relationship: 'Mother',
        isPrimary: false,
      });
      setFormError(null);
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'Unable to link guardian'),
  });

  const enrollMut = useMutation({
    mutationFn: () =>
      api.enrollStudent(selectedStudentId!, {
        academicYearId: enrollForm.academicYearId,
        campusId: enrollForm.campusId,
        gradeLevelId: enrollForm.gradeLevelId,
        classGroupId: enrollForm.classGroupId || undefined,
        streamId: enrollForm.streamId || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student-detail', selectedStudentId] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      setFormError(null);
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'Unable to enrol student'),
  });

  const transitionMut = useMutation({
    mutationFn: () => api.transitionStudentStatus(selectedStudentId!, statusForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student-detail', selectedStudentId] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      setStatusForm({ status: StudentStatus.TRANSFERRED, reason: '' });
      setFormError(null);
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : 'Status update failed'),
  });

  function downloadTemplate() {
    const blob = new Blob([CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zamedu-students-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleCsvFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  }

  function statusBadgeVariant(status: StudentStatus) {
    switch (status) {
      case StudentStatus.ACTIVE:
        return 'success';
      case StudentStatus.GRADUATED:
        return 'info';
      case StudentStatus.TRANSFERRED:
      case StudentStatus.SUSPENDED:
        return 'warning';
      default:
        return 'danger';
    }
  }

  const detailStudent: StudentDto | undefined = studentDetailQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            {terminology.directoryTitle}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">{terminology.directoryDescription}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-56">
            <Select
              aria-label="Institution"
              value={selectedInstitutionId}
              onChange={(e) => {
                setSelectedInstitutionId(e.target.value);
                setPage(1);
              }}
            >
              {institutions.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              setFormError(null);
              setCsvResult(null);
              setCsvOpen(true);
            }}
          >
            <Upload className="h-4 w-4" />
            Bulk CSV Import
          </Button>
          <Button
            onClick={() => {
              setFormError(null);
              setStudentForm((f) => ({
                ...f,
                campusId: activeInst?.campuses?.[0]?.id ?? '',
              }));
              setRegisterOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Register {terminology.learnerSingular}
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search students by name, admission number, or email..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#172033]"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="TRANSFERRED">Transferred</option>
            <option value="WITHDRAWN">Withdrawn</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="GRADUATED">Graduated</option>
          </select>
        </div>
      </Card>

      {studentsQuery.isLoading ? (
        <LoadingState label="Loading students..." />
      ) : (studentsQuery.data?.data ?? []).length === 0 ? (
        <EmptyState
          icon={Users}
          title="No students registered yet"
          description="Register an individual student, bulk import via CSV, or convert an approved admission application."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                <tr>
                  <th className="px-6 py-3 font-medium">{terminology.learnerSingular}</th>
                  <th className="px-6 py-3 font-medium">Admission #</th>
                  <th className="px-6 py-3 font-medium">Current Enrolment</th>
                  <th className="px-6 py-3 font-medium">Primary {terminology.contactSingular}</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {studentsQuery.data?.data.map((st) => {
                  const latestEnroll = st.enrollments?.[0];
                  const primaryGuard = st.guardians?.[0];
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-xs font-bold text-[#173B65] ring-1 ring-slate-200">
                            {st.photoUrl ? (
                              <img
                                src={st.photoUrl}
                                alt={`${st.firstName} ${st.lastName}`}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <>
                                {st.firstName[0]}
                                {st.lastName[0]}
                              </>
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-[#172033]">
                              {st.firstName} {st.middleName ? `${st.middleName} ` : ''}
                              {st.lastName}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {st.gender} {st.campus ? `· ${st.campus.name}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono text-xs font-medium text-[#173B65]">
                        {st.admissionNumber}
                      </td>
                      <td className="px-6 py-4 text-xs text-[#172033]">
                        {latestEnroll ? (
                          <>
                            <span className="font-medium">
                              {latestEnroll.gradeLevel?.name}
                              {latestEnroll.stream ? ` · ${latestEnroll.stream.name}` : ''}
                            </span>
                            <div className="text-[#64748B]">
                              {latestEnroll.academicYear?.name}
                            </div>
                          </>
                        ) : (
                          <span className="text-[#64748B]">Not enrolled</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-xs text-[#172033]">
                        {primaryGuard ? (
                          <>
                            {primaryGuard.guardian.firstName} {primaryGuard.guardian.lastName} (
                            {primaryGuard.relationship})
                            <div className="text-[#64748B]">{primaryGuard.guardian.phone}</div>
                          </>
                        ) : (
                          <span className="text-[#64748B]">Unlinked</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <Badge variant={statusBadgeVariant(st.status)}>{st.status}</Badge>
                      </td>
                      <td className="px-6 py-4">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setFormError(null);
                            setSelectedStudentId(st.id);
                            setDetailTab('profile');
                            setEnrollForm({
                              academicYearId: yearsQuery.data?.[0]?.id ?? '',
                              campusId: activeInst?.campuses?.[0]?.id ?? '',
                              gradeLevelId: allGrades[0]?.id ?? '',
                              classGroupId: '',
                              streamId: '',
                            });
                          }}
                        >
                          Open Profile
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

      {/* Register Student Modal */}
      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register New Student"
        description="Admission number is auto-generated if left blank."
        maxWidth="max-w-2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createStudentMut.mutate();
          }}
          className="space-y-4"
        >
          {formError && <Alert variant="error">{formError}</Alert>}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <PhotoCapturePicker
              compact
              label={`${terminology.learnerSingular} Photo (Optional — Select or Camera)`}
              value={studentForm.photoUrl}
              initials={
                `${studentForm.firstName[0] ?? ''}${studentForm.lastName[0] ?? ''}`.toUpperCase() ||
                '?'
              }
              onChange={(photoUrl) => setStudentForm((f) => ({ ...f, photoUrl }))}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="First Name *"
              value={studentForm.firstName}
              onChange={(e) => setStudentForm({ ...studentForm, firstName: e.target.value })}
              required
            />
            <Input
              label="Middle Name"
              value={studentForm.middleName}
              onChange={(e) => setStudentForm({ ...studentForm, middleName: e.target.value })}
            />
            <Input
              label="Last Name *"
              value={studentForm.lastName}
              onChange={(e) => setStudentForm({ ...studentForm, lastName: e.target.value })}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Admission # (Optional)"
              placeholder="Auto-generated"
              value={studentForm.admissionNumber}
              onChange={(e) => setStudentForm({ ...studentForm, admissionNumber: e.target.value })}
            />
            <Input
              label="Date of Birth"
              type="date"
              value={studentForm.dateOfBirth}
              onChange={(e) => setStudentForm({ ...studentForm, dateOfBirth: e.target.value })}
            />
            <Select
              label="Gender"
              value={studentForm.gender}
              onChange={(e) => setStudentForm({ ...studentForm, gender: e.target.value as Gender })}
            >
              <option value={Gender.UNSPECIFIED}>Unspecified</option>
              <option value={Gender.FEMALE}>Female</option>
              <option value={Gender.MALE}>Male</option>
              <option value={Gender.OTHER}>Other</option>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Campus"
              value={studentForm.campusId}
              onChange={(e) => setStudentForm({ ...studentForm, campusId: e.target.value })}
            >
              <option value="">Select campus</option>
              {(activeInst?.campuses ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Input
              label="Previous School"
              value={studentForm.previousSchool}
              onChange={(e) => setStudentForm({ ...studentForm, previousSchool: e.target.value })}
            />
            <Input
              label="Address"
              value={studentForm.address}
              onChange={(e) => setStudentForm({ ...studentForm, address: e.target.value })}
            />
            <Input
              label="Phone"
              value={studentForm.phone}
              onChange={(e) => setStudentForm({ ...studentForm, phone: e.target.value })}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-[#173B65]">
              <HeartPulse className="h-4 w-4 text-[#0D9488]" />
              Restricted Medical & Emergency Information (RBAC Protected)
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                label="Blood Group"
                placeholder="O+"
                value={studentForm.bloodGroup}
                onChange={(e) => setStudentForm({ ...studentForm, bloodGroup: e.target.value })}
              />
              <Input
                label="Allergies"
                placeholder="None / Peanuts"
                value={studentForm.allergies}
                onChange={(e) => setStudentForm({ ...studentForm, allergies: e.target.value })}
              />
              <Input
                label={terminology.emergencyNameLabel}
                value={studentForm.emergencyContactName}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, emergencyContactName: e.target.value })
                }
              />
              <Input
                label={terminology.emergencyPhoneLabel}
                value={studentForm.emergencyContactPhone}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, emergencyContactPhone: e.target.value })
                }
              />
              <Input
                label={terminology.emergencyRelationLabel}
                placeholder={terminology.relationshipPlaceholder}
                value={studentForm.emergencyContactRelation}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, emergencyContactRelation: e.target.value })
                }
              />
              <Input
                label="Medical Notes"
                value={studentForm.medicalNotes}
                onChange={(e) => setStudentForm({ ...studentForm, medicalNotes: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRegisterOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createStudentMut.isPending}>
              Register {terminology.learnerSingular}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bulk CSV Import Modal */}
      <Modal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Bulk Student Import (CSV)"
        description="Upload a CSV file or paste rows below. Admission numbers are auto-generated when omitted."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}
          {csvResult && (
            <Alert variant={csvResult.failedCount === 0 ? 'success' : 'warning'}>
              Imported <strong>{csvResult.importedCount}</strong> of {csvResult.totalRows} row(s).
              {csvResult.failedCount > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs">
                  {csvResult.errors.map((err, i) => (
                    <li key={i}>
                      Row {err.row}: {err.message}
                    </li>
                  ))}
                </ul>
              )}
            </Alert>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" size="sm" variant="outline" onClick={downloadTemplate}>
              <Download className="h-3.5 w-3.5" />
              Download CSV Template
            </Button>
            <label className="cursor-pointer text-xs font-medium text-[#2563EB] hover:underline">
              Upload .csv file
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvFileUpload} />
            </label>
          </div>
          <textarea
            rows={8}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-[#172033] focus:border-[#2563EB] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCsvOpen(false)}>
              Close
            </Button>
            <Button
              type="button"
              variant="teal"
              isLoading={importCsvMut.isPending}
              onClick={() => importCsvMut.mutate()}
            >
              <Upload className="h-4 w-4" />
              Import Students
            </Button>
          </div>
        </div>
      </Modal>

      {/* Student Detail / Profile / Guardians / Enrolment / ID Card Modal */}
      <Modal
        open={Boolean(selectedStudentId)}
        onClose={() => setSelectedStudentId(null)}
        title={
          detailStudent
            ? `${detailStudent.firstName} ${detailStudent.lastName} (${detailStudent.admissionNumber})`
            : 'Student Profile'
        }
        maxWidth="max-w-3xl"
      >
        {studentDetailQuery.isLoading || !detailStudent ? (
          <LoadingState label="Loading student record..." />
        ) : (
          <div className="space-y-5">
            {formError && <Alert variant="error">{formError}</Alert>}

            <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-3">
              {[
                { id: 'profile', label: 'Profile & Medical' },
                {
                  id: 'guardians',
                  label: `${terminology.contactPlural} (${detailStudent.guardians?.length ?? 0})`,
                },
                { id: 'enrollments', label: `Enrolments (${detailStudent.enrollments?.length ?? 0})` },
                { id: 'idcard', label: 'ID Card & Status' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDetailTab(t.id as any)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium',
                    detailTab === t.id
                      ? 'bg-[#173B65] text-white'
                      : 'bg-slate-100 text-[#64748B] hover:text-[#172033]',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {detailTab === 'profile' && (
              <div className="space-y-4">
                <div className="grid gap-3 rounded-lg bg-slate-50 p-4 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-[#64748B]">Full Name</span>
                    <p className="font-semibold text-[#172033]">
                      {detailStudent.firstName} {detailStudent.middleName ?? ''}{' '}
                      {detailStudent.lastName}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Status</span>
                    <div className="mt-0.5">
                      <Badge variant={statusBadgeVariant(detailStudent.status)}>
                        {detailStudent.status}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Gender / DOB</span>
                    <p className="font-medium text-[#172033]">
                      {detailStudent.gender} ·{' '}
                      {detailStudent.dateOfBirth ? detailStudent.dateOfBirth.slice(0, 10) : '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Campus / Previous School</span>
                    <p className="font-medium text-[#172033]">
                      {detailStudent.campus?.name ?? '—'} · {detailStudent.previousSchool ?? '—'}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[#64748B]">Address</span>
                    <p className="font-medium text-[#172033]">{detailStudent.address ?? '—'}</p>
                  </div>
                </div>

                {'medicalNotes' in detailStudent || 'bloodGroup' in detailStudent ? (
                  <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-4 text-xs">
                    <p className="font-semibold text-[#173B65]">Medical & Emergency Details</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <div>Blood Group: {detailStudent.bloodGroup ?? '—'}</div>
                      <div>Allergies: {detailStudent.allergies ?? 'None'}</div>
                      <div>
                        Emergency Contact: {detailStudent.emergencyContactName ?? '—'} (
                        {detailStudent.emergencyContactRelation ?? '—'})
                      </div>
                      <div>Emergency Phone: {detailStudent.emergencyContactPhone ?? '—'}</div>
                      <div className="sm:col-span-2">
                        Notes: {detailStudent.medicalNotes ?? '—'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <Alert variant="info">
                    Medical & emergency records are restricted to authorised staff holding{' '}
                    <code className="font-mono">student.medical.read</code>.
                  </Alert>
                )}
              </div>
            )}

            {detailTab === 'guardians' && (
              <div className="space-y-4">
                {(detailStudent.guardians ?? []).length === 0 ? (
                  <p className="text-xs text-[#64748B]">{terminology.noContactsMessage}</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {detailStudent.guardians?.map((link) => (
                      <div key={link.id} className="flex items-center justify-between p-3 text-xs">
                        <div>
                          <p className="font-semibold text-[#172033]">
                            {link.guardian.firstName} {link.guardian.lastName} ({link.relationship})
                          </p>
                          <p className="text-[#64748B]">
                            {link.guardian.phone}{' '}
                            {link.guardian.email ? `· ${link.guardian.email}` : ''}
                          </p>
                        </div>
                        <div className="flex gap-1.5">
                          {link.isPrimary && <Badge variant="success">Primary</Badge>}
                          {link.isFinanciallyResponsible && <Badge variant="navy">Billing</Badge>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    linkGuardianMut.mutate();
                  }}
                  className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
                >
                  <p className="text-xs font-semibold text-[#172033]">
                    {terminology.addContactHeading}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="First Name *"
                      value={guardianForm.firstName}
                      onChange={(e) =>
                        setGuardianForm({ ...guardianForm, firstName: e.target.value })
                      }
                      required
                    />
                    <Input
                      label="Last Name *"
                      value={guardianForm.lastName}
                      onChange={(e) =>
                        setGuardianForm({ ...guardianForm, lastName: e.target.value })
                      }
                      required
                    />
                    <Input
                      label="Phone *"
                      value={guardianForm.phone}
                      onChange={(e) => setGuardianForm({ ...guardianForm, phone: e.target.value })}
                      required
                    />
                    <Input
                      label="Relationship *"
                      value={guardianForm.relationship}
                      onChange={(e) =>
                        setGuardianForm({ ...guardianForm, relationship: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" isLoading={linkGuardianMut.isPending}>
                      <UserCheck className="h-3.5 w-3.5" />
                      {terminology.addContactButton}
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {detailTab === 'enrollments' && (
              <div className="space-y-4">
                {(detailStudent.enrollments ?? []).length === 0 ? (
                  <p className="text-xs text-[#64748B]">No enrolment records yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {detailStudent.enrollments?.map((en) => (
                      <div key={en.id} className="flex items-center justify-between p-3 text-xs">
                        <div>
                          <p className="font-semibold text-[#172033]">
                            {en.academicYear?.name} — {en.gradeLevel?.name}
                            {en.classGroup ? ` (${en.classGroup.name})` : ''}
                            {en.stream ? ` · ${en.stream.name}` : ''}
                          </p>
                          <p className="text-[#64748B]">Campus: {en.campus?.name}</p>
                        </div>
                        <Badge variant={en.status === 'ACTIVE' ? 'success' : 'warning'}>
                          {en.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    enrollMut.mutate();
                  }}
                  className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
                >
                  <p className="text-xs font-semibold text-[#172033]">Enrol Student</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Select
                      label="Academic Year *"
                      value={enrollForm.academicYearId}
                      onChange={(e) =>
                        setEnrollForm({ ...enrollForm, academicYearId: e.target.value })
                      }
                      required
                    >
                      <option value="">Select year</option>
                      {(yearsQuery.data ?? []).map((y) => (
                        <option key={y.id} value={y.id}>
                          {y.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      label="Campus *"
                      value={enrollForm.campusId}
                      onChange={(e) => setEnrollForm({ ...enrollForm, campusId: e.target.value })}
                      required
                    >
                      <option value="">Select campus</option>
                      {(activeInst?.campuses ?? []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      label="Grade Level *"
                      value={enrollForm.gradeLevelId}
                      onChange={(e) =>
                        setEnrollForm({ ...enrollForm, gradeLevelId: e.target.value })
                      }
                      required
                    >
                      <option value="">Select grade</option>
                      {allGrades.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      label="Class Group (Optional)"
                      value={enrollForm.classGroupId}
                      onChange={(e) =>
                        setEnrollForm({
                          ...enrollForm,
                          classGroupId: e.target.value,
                          streamId: '',
                        })
                      }
                    >
                      <option value="">None</option>
                      {(classesQuery.data ?? []).map((cg) => (
                        <option key={cg.id} value={cg.id}>
                          {cg.name}
                        </option>
                      ))}
                    </Select>
                    {selectedClassObj && (selectedClassObj.streams?.length ?? 0) > 0 && (
                      <Select
                        label="Stream"
                        value={enrollForm.streamId}
                        onChange={(e) =>
                          setEnrollForm({ ...enrollForm, streamId: e.target.value })
                        }
                      >
                        <option value="">None</option>
                        {selectedClassObj.streams?.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                    )}
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" variant="teal" isLoading={enrollMut.isPending}>
                      Save Enrolment
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {detailTab === 'idcard' && (
              <div className="space-y-6">
                {/* Printable Student ID Card */}
                <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
                  <div
                    className="flex items-center justify-between px-5 py-4 text-white"
                    style={{
                      background: `linear-gradient(120deg, ${detailStudent.institution?.primaryColor ?? '#173B65'}, ${detailStudent.institution?.secondaryColor ?? '#2563EB'})`,
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <GraduationCap className="h-6 w-6" />
                      <div>
                        <p className="text-sm font-bold leading-tight">
                          {detailStudent.institution?.name ?? 'ZAMEDU Institution'}
                        </p>
                        <p className="text-[10px] text-white/80">OFFICIAL STUDENT IDENTITY CARD</p>
                      </div>
                    </div>
                    <CreditCard className="h-5 w-5 text-white/70" />
                  </div>
                  <div className="flex gap-4 p-5">
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-xl font-bold text-[#173B65] ring-2 ring-slate-200">
                      {detailStudent.photoUrl ? (
                        <img
                          src={detailStudent.photoUrl}
                          alt={`${detailStudent.firstName} ${detailStudent.lastName}`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <>
                          {detailStudent.firstName[0]}
                          {detailStudent.lastName[0]}
                        </>
                      )}
                    </div>
                    <div className="min-w-0 space-y-1 text-xs">
                      <p className="text-base font-bold text-[#172033]">
                        {detailStudent.firstName} {detailStudent.lastName}
                      </p>
                      <p className="font-mono font-semibold text-[#173B65]">
                        ID: {detailStudent.admissionNumber}
                      </p>
                      <p className="text-[#64748B]">
                        Grade:{' '}
                        {detailStudent.enrollments?.[0]?.gradeLevel?.name ?? 'Unassigned'}
                        {detailStudent.enrollments?.[0]?.stream
                          ? ` (${detailStudent.enrollments[0].stream.code})`
                          : ''}
                      </p>
                      <p className="text-[#64748B]">
                        Campus: {detailStudent.campus?.name ?? 'Main Campus'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-5 py-2.5 text-[11px] text-[#64748B]">
                    <span>{detailStudent.institution?.motto ?? 'Powered by ZAMEDU'}</span>
                    <Badge variant={statusBadgeVariant(detailStudent.status)}>
                      {detailStudent.status}
                    </Badge>
                  </div>
                </div>

                {/* Upload / Camera Photo Controls */}
                <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-slate-50/70 p-4 print:hidden">
                  <PhotoCapturePicker
                    label={`Update ${terminology.learnerSingular} ID Photo (Select Image or Camera)`}
                    value={detailStudent.photoUrl ?? null}
                    initials={`${detailStudent.firstName[0]}${detailStudent.lastName[0]}`}
                    isSaving={updatePhotoMut.isPending}
                    onChange={(photoUrl) => updatePhotoMut.mutate(photoUrl)}
                  />
                </div>

                <div className="flex justify-center print:hidden">
                  <Button type="button" variant="outline" onClick={() => window.print()}>
                    <Printer className="h-4 w-4" />
                    Print {terminology.learnerSingular} ID Card
                  </Button>
                </div>

                {/* Transfer / Withdrawal Workflow */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    transitionMut.mutate();
                  }}
                  className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-4"
                >
                  <p className="text-xs font-semibold text-[#172033]">
                    Transfer / Withdrawal / Status Workflow (Audited)
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Select
                      label="New Status"
                      value={statusForm.status}
                      onChange={(e) =>
                        setStatusForm({ ...statusForm, status: e.target.value as StudentStatus })
                      }
                    >
                      <option value={StudentStatus.TRANSFERRED}>Transfer Out</option>
                      <option value={StudentStatus.WITHDRAWN}>Withdraw Student</option>
                      <option value={StudentStatus.SUSPENDED}>Suspend</option>
                      <option value={StudentStatus.GRADUATED}>Mark Graduated</option>
                      <option value={StudentStatus.ACTIVE}>Reactivate</option>
                    </Select>
                    <Input
                      label="Reason / Destination School *"
                      placeholder="e.g. Transferred to Ndola Boys Secondary"
                      value={statusForm.reason}
                      onChange={(e) => setStatusForm({ ...statusForm, reason: e.target.value })}
                      required
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" isLoading={transitionMut.isPending}>
                      Update Student Status
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
