import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck2, Check, Plus, Save } from 'lucide-react';
import { AttendanceSessionType, AttendanceStatus } from '@zamedu/types';
import { useAuth } from '@/lib/auth-context';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  Select,
} from '@/components/ui/primitives';
import { cn } from '@/lib/cn';

export function AttendancePage() {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [institutionId, setInstitutionId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [sessionForm, setSessionForm] = useState({
    campusId: '',
    academicYearId: '',
    termId: '',
    classGroupId: '',
    sessionDate: new Date().toISOString().slice(0, 10),
    sessionType: AttendanceSessionType.DAILY,
    notes: '',
  });

  const institutionsQuery = useQuery({
    queryKey: ['institutions-picker'],
    queryFn: () => api.listInstitutions({ limit: 100 }),
  });
  const institutions = institutionsQuery.data?.data ?? [];
  useEffect(() => {
    if (!institutionId && institutions.length > 0) setInstitutionId(institutions[0].id);
  }, [institutions, institutionId]);
  const activeInst = institutions.find((i) => i.id === institutionId) ?? null;

  const yearsQuery = useQuery({
    queryKey: ['academic-years', institutionId],
    queryFn: () => api.listAcademicYears(institutionId),
    enabled: Boolean(institutionId),
  });
  const classesQuery = useQuery({
    queryKey: ['class-groups', institutionId],
    queryFn: () => api.listClassGroups({ institutionId }),
    enabled: Boolean(institutionId),
  });
  const sessionsQuery = useQuery({
    queryKey: ['attendance-sessions', institutionId],
    queryFn: () => api.listAttendanceSessions({ institutionId }),
    enabled: Boolean(institutionId),
  });
  const summaryQuery = useQuery({
    queryKey: ['attendance-summary', institutionId],
    queryFn: () => api.getAttendanceReport({ institutionId }),
    enabled: Boolean(institutionId),
  });

  const activeSessionQuery = useQuery({
    queryKey: ['attendance-session', selectedSessionId],
    queryFn: () => api.getAttendanceSession(selectedSessionId!),
    enabled: Boolean(selectedSessionId),
  });

  const classStudentsQuery = useQuery({
    queryKey: ['students-for-attendance', institutionId, activeSessionQuery.data?.classGroupId],
    queryFn: () =>
      api.listStudents({
        institutionId,
        classGroupId: activeSessionQuery.data?.classGroupId ?? undefined,
        status: 'ACTIVE',
        limit: 100,
      }),
    enabled: Boolean(institutionId && selectedSessionId),
  });

  useEffect(() => {
    if (!activeSessionQuery.data) return;
    const map: Record<string, AttendanceStatus> = {};
    for (const st of classStudentsQuery.data?.data ?? []) {
      map[st.id] = AttendanceStatus.PRESENT;
    }
    for (const rec of activeSessionQuery.data.records ?? []) {
      map[rec.studentId] = rec.status;
    }
    setDraftStatuses(map);
  }, [activeSessionQuery.data, classStudentsQuery.data]);

  const createSessionMut = useMutation({
    mutationFn: () =>
      api.createAttendanceSession({
        ...sessionForm,
        termId: sessionForm.termId || undefined,
        classGroupId: sessionForm.classGroupId || undefined,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['attendance-sessions'] });
      setCreateOpen(false);
      setSelectedSessionId(created.id);
      setNotice({ type: 'success', msg: 'Attendance register opened. Mark learners and save.' });
    },
    onError: (e) =>
      setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed to create session' }),
  });

  const bulkSaveMut = useMutation({
    mutationFn: () => {
      const records = Object.entries(draftStatuses).map(([studentId, status]) => ({
        studentId,
        status,
      }));
      return api.submitBulkAttendance(selectedSessionId!, records);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance-sessions'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-session', selectedSessionId] });
      queryClient.invalidateQueries({ queryKey: ['attendance-summary'] });
      setNotice({ type: 'success', msg: 'Bulk attendance register saved and audited.' });
    },
    onError: (e) =>
      setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed to save register' }),
  });

  const selectedYear = (yearsQuery.data ?? []).find((y) => y.id === sessionForm.academicYearId);
  const summary = summaryQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Attendance Management
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Record daily, class, lecture, and practical attendance registers with bulk submission.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-60">
            <Select
              aria-label="Institution"
              value={institutionId}
              onChange={(e) => {
                setInstitutionId(e.target.value);
                setSelectedSessionId(null);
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
            onClick={() => {
              const firstYear = yearsQuery.data?.[0];
              setSessionForm({
                campusId: activeInst?.campuses?.[0]?.id ?? '',
                academicYearId: firstYear?.id ?? '',
                termId: firstYear?.terms?.[0]?.id ?? '',
                classGroupId: classesQuery.data?.[0]?.id ?? '',
                sessionDate: new Date().toISOString().slice(0, 10),
                sessionType: AttendanceSessionType.DAILY,
                notes: '',
              });
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Attendance Register
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Attendance Rate', value: `${summary.attendanceRate}%`, color: 'text-[#0D9488]' },
            { label: 'Present', value: summary.present, color: 'text-emerald-700' },
            { label: 'Late', value: summary.late, color: 'text-amber-600' },
            { label: 'Absent', value: summary.absent, color: 'text-red-600' },
            { label: 'Excused', value: summary.excused, color: 'text-[#2563EB]' },
          ].map((k) => (
            <Card key={k.label} className="p-4">
              <p className="text-xs text-[#64748B]">{k.label}</p>
              <p className={cn('mt-1 text-2xl font-bold', k.color)}>{k.value}</p>
            </Card>
          ))}
        </div>
      )}

      {notice && <Alert variant={notice.type === 'success' ? 'success' : 'error'}>{notice.msg}</Alert>}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Session list */}
        <Card className="lg:col-span-4">
          <CardHeader title="Attendance Registers" description="Select a session to mark learners" />
          <div className="divide-y divide-slate-100">
            {sessionsQuery.isLoading ? (
              <LoadingState label="Loading sessions..." />
            ) : (sessionsQuery.data ?? []).length === 0 ? (
              <p className="p-6 text-xs text-[#64748B]">No attendance registers recorded yet.</p>
            ) : (
              sessionsQuery.data?.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedSessionId(s.id);
                    setNotice(null);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between px-5 py-3.5 text-left text-xs transition-colors',
                    selectedSessionId === s.id ? 'bg-[#173B65]/5' : 'hover:bg-slate-50',
                  )}
                >
                  <div>
                    <p className="font-semibold text-[#172033]">
                      {s.sessionDate.slice(0, 10)} · {s.classGroup?.name ?? 'All Students'}
                    </p>
                    <p className="text-[#64748B]">
                      {s.sessionType} · {s._count?.records ?? 0} marked
                    </p>
                  </div>
                  <Badge variant={s.status === 'SUBMITTED' ? 'success' : 'warning'}>
                    {s.status}
                  </Badge>
                </button>
              ))
            )}
          </div>
        </Card>

        {/* Bulk Register Grid */}
        <Card className="lg:col-span-8">
          <CardHeader
            title={
              activeSessionQuery.data
                ? `Register: ${activeSessionQuery.data.sessionDate.slice(0, 10)} (${activeSessionQuery.data.classGroup?.name ?? 'General'})`
                : 'Select an Attendance Register'
            }
            action={
              selectedSessionId && Object.keys(draftStatuses).length > 0 ? (
                <Button
                  size="sm"
                  variant="teal"
                  isLoading={bulkSaveMut.isPending}
                  onClick={() => bulkSaveMut.mutate()}
                >
                  <Save className="h-4 w-4" />
                  Submit Bulk Register
                </Button>
              ) : null
            }
          />
          <div className="p-5">
            {!selectedSessionId ? (
              <EmptyState
                icon={CalendarCheck2}
                title="No register selected"
                description="Choose an existing attendance session on the left or create a new register."
              />
            ) : classStudentsQuery.isLoading ? (
              <LoadingState label="Loading enrolled students..." />
            ) : (classStudentsQuery.data?.data ?? []).length === 0 ? (
              <Alert variant="info">No active students enrolled in this class yet.</Alert>
            ) : (
              <div className="divide-y divide-slate-100">
                {classStudentsQuery.data?.data.map((st) => {
                  const current = draftStatuses[st.id] ?? AttendanceStatus.PRESENT;
                  return (
                    <div
                      key={st.id}
                      className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#172033]">
                          {st.firstName} {st.lastName}
                        </p>
                        <p className="font-mono text-xs text-[#64748B]">{st.admissionNumber}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { s: AttendanceStatus.PRESENT, cls: 'bg-emerald-600 text-white' },
                          { s: AttendanceStatus.LATE, cls: 'bg-amber-500 text-white' },
                          { s: AttendanceStatus.ABSENT, cls: 'bg-red-600 text-white' },
                          { s: AttendanceStatus.EXCUSED, cls: 'bg-blue-600 text-white' },
                        ].map((opt) => (
                          <button
                            key={opt.s}
                            type="button"
                            onClick={() =>
                              setDraftStatuses((prev) => ({ ...prev, [st.id]: opt.s }))
                            }
                            className={cn(
                              'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                              current === opt.s
                                ? opt.cls
                                : 'bg-slate-100 text-[#64748B] hover:bg-slate-200',
                            )}
                          >
                            {current === opt.s && <Check className="h-3 w-3" />}
                            {opt.s}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Create Session Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Open New Attendance Register"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSessionMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Session Date *"
              type="date"
              value={sessionForm.sessionDate}
              onChange={(e) => setSessionForm({ ...sessionForm, sessionDate: e.target.value })}
              required
            />
            <Select
              label="Session Type"
              value={sessionForm.sessionType}
              onChange={(e) =>
                setSessionForm({
                  ...sessionForm,
                  sessionType: e.target.value as AttendanceSessionType,
                })
              }
            >
              <option value={AttendanceSessionType.DAILY}>Daily Roll Call</option>
              <option value={AttendanceSessionType.CLASS}>Class Lesson</option>
              <option value={AttendanceSessionType.LECTURE}>Lecture</option>
              <option value={AttendanceSessionType.PRACTICAL}>Practical Session</option>
            </Select>
            <Select
              label="Campus *"
              value={sessionForm.campusId}
              onChange={(e) => setSessionForm({ ...sessionForm, campusId: e.target.value })}
              required
            >
              {(activeInst?.campuses ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              label="Academic Year *"
              value={sessionForm.academicYearId}
              onChange={(e) => setSessionForm({ ...sessionForm, academicYearId: e.target.value })}
              required
            >
              {(yearsQuery.data ?? []).map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </Select>
            <Select
              label="Term"
              value={sessionForm.termId}
              onChange={(e) => setSessionForm({ ...sessionForm, termId: e.target.value })}
            >
              <option value="">Optional</option>
              {(selectedYear?.terms ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
            <Select
              label="Class Group"
              value={sessionForm.classGroupId}
              onChange={(e) => setSessionForm({ ...sessionForm, classGroupId: e.target.value })}
            >
              <option value="">All Students</option>
              {(classesQuery.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createSessionMut.isPending}>
              Create Register
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
