import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookMarked, CalendarClock, GraduationCap, Plus, UserCheck } from 'lucide-react';
import { DayOfWeek, StaffType } from '@zamedu/types';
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

type Tab = 'curricula' | 'programs' | 'staff' | 'timetable';
const DAYS = [
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
];

export function CurriculumTimetablePage() {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<Tab>('timetable');
  const [institutionId, setInstitutionId] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);

  // Modals
  const [currOpen, setCurrOpen] = useState(false);
  const [progOpen, setProgOpen] = useState(false);
  const [staffOpen, setStaffOpen] = useState(false);
  const [allocOpen, setAllocOpen] = useState(false);
  const [slotOpen, setSlotOpen] = useState(false);

  const [currForm, setCurrForm] = useState({ name: '', code: '', description: '' });
  const [progForm, setProgForm] = useState({
    name: '',
    code: '',
    awardLevel: 'Diploma',
    durationYears: 3,
  });
  const [staffForm, setStaffForm] = useState({
    employeeNumber: '',
    firstName: '',
    lastName: '',
    email: '',
    staffType: StaffType.TEACHER,
    department: '',
    specialization: '',
  });
  const [allocForm, setAllocForm] = useState({
    academicYearId: '',
    classGroupId: '',
    subjectId: '',
    teacherId: '',
    periodsPerWeek: 4,
  });
  const [slotForm, setSlotForm] = useState({
    classSubjectId: '',
    dayOfWeek: DayOfWeek.MONDAY,
    startTime: '08:00',
    endTime: '08:45',
    room: 'Room 101',
  });

  const institutionsQuery = useQuery({
    queryKey: ['institutions-picker'],
    queryFn: () => api.listInstitutions({ limit: 100 }),
  });
  const institutions = institutionsQuery.data?.data ?? [];
  useEffect(() => {
    if (!institutionId && institutions.length > 0) setInstitutionId(institutions[0].id);
  }, [institutions, institutionId]);

  const curriculaQuery = useQuery({
    queryKey: ['curricula', institutionId],
    queryFn: () => api.listCurricula(institutionId),
    enabled: Boolean(institutionId),
  });
  const programsQuery = useQuery({
    queryKey: ['programs', institutionId],
    queryFn: () => api.listPrograms(institutionId),
    enabled: Boolean(institutionId),
  });
  const staffQuery = useQuery({
    queryKey: ['staff', institutionId],
    queryFn: () => api.listStaff(institutionId),
    enabled: Boolean(institutionId),
  });
  const allocQuery = useQuery({
    queryKey: ['class-subjects', institutionId],
    queryFn: () => api.listClassSubjects({ institutionId }),
    enabled: Boolean(institutionId),
  });
  const slotsQuery = useQuery({
    queryKey: ['timetable-slots', institutionId],
    queryFn: () => api.listTimetableSlots({ institutionId }),
    enabled: Boolean(institutionId),
  });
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
  const subjectsQuery = useQuery({
    queryKey: ['subjects', institutionId],
    queryFn: () => api.listSubjects(institutionId),
    enabled: Boolean(institutionId),
  });

  const createCurrMut = useMutation({
    mutationFn: () => api.createCurriculum({ institutionId, ...currForm }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['curricula'] });
      setCurrOpen(false);
      setCurrForm({ name: '', code: '', description: '' });
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed'),
  });

  const createProgMut = useMutation({
    mutationFn: () => api.createProgram({ institutionId, ...progForm }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['programs'] });
      setProgOpen(false);
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed'),
  });

  const createStaffMut = useMutation({
    mutationFn: () => api.createStaff({ institutionId, ...staffForm }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      setStaffOpen(false);
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed'),
  });

  const createAllocMut = useMutation({
    mutationFn: () =>
      api.createClassSubject({
        ...allocForm,
        teacherId: allocForm.teacherId || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['class-subjects'] });
      setAllocOpen(false);
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed'),
  });

  const createSlotMut = useMutation({
    mutationFn: () => api.createTimetableSlot(slotForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timetable-slots'] });
      setSlotOpen(false);
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Timetable conflict'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Curriculum, Staff Allocation & Timetables
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Configure curricula, tertiary programmes, teacher allocations, and conflict-checked
            weekly timetables.
          </p>
        </div>
        <div className="w-full sm:w-72">
          <Select
            aria-label="Institution"
            value={institutionId}
            onChange={(e) => setInstitutionId(e.target.value)}
          >
            {institutions.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'timetable', label: 'Weekly Timetable', icon: CalendarClock },
          { id: 'staff', label: 'Staff & Teacher Allocation', icon: UserCheck },
          { id: 'curricula', label: 'Curricula & Versions', icon: BookMarked },
          { id: 'programs', label: 'Programmes & Courses', icon: GraduationCap },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as Tab)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium',
                tab === t.id
                  ? 'bg-[#173B65] text-white'
                  : 'bg-white text-[#64748B] ring-1 ring-slate-200 hover:text-[#172033]',
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'timetable' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              onClick={() => {
                setModalError(null);
                setSlotForm((f) => ({
                  ...f,
                  classSubjectId: allocQuery.data?.[0]?.id ?? '',
                }));
                setSlotOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Timetable Slot
            </Button>
          </div>
          {slotsQuery.isLoading ? (
            <LoadingState label="Loading weekly schedule..." />
          ) : (
            <div className="grid gap-4 md:grid-cols-5">
              {DAYS.map((day) => {
                const daySlots = (slotsQuery.data ?? []).filter((s) => s.dayOfWeek === day);
                return (
                  <Card key={day} className="overflow-hidden">
                    <div className="bg-[#173B65] px-4 py-2.5 text-xs font-semibold tracking-wider text-white">
                      {day}
                    </div>
                    <div className="space-y-2.5 p-3">
                      {daySlots.length === 0 ? (
                        <p className="py-4 text-center text-xs text-slate-400">No periods</p>
                      ) : (
                        daySlots.map((slot) => (
                          <div
                            key={slot.id}
                            className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                          >
                            <p className="font-mono text-[11px] font-semibold text-[#0D9488]">
                              {slot.startTime} – {slot.endTime}
                            </p>
                            <p className="mt-1 font-semibold text-[#172033]">
                              {slot.classSubject?.subject?.name}
                            </p>
                            <p className="text-[#64748B]">
                              {slot.classSubject?.classGroup?.name}
                              {slot.classSubject?.stream
                                ? ` (${slot.classSubject.stream.code})`
                                : ''}
                            </p>
                            {slot.classSubject?.teacher && (
                              <p className="mt-1 text-[11px] text-[#173B65]">
                                {slot.classSubject.teacher.firstName}{' '}
                                {slot.classSubject.teacher.lastName}
                              </p>
                            )}
                            {slot.room && (
                              <Badge variant="default" className="mt-1.5">
                                {slot.room}
                              </Badge>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'staff' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Teaching & Academic Staff"
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    setModalError(null);
                    setStaffOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Staff
                </Button>
              }
            />
            <div className="divide-y divide-slate-100">
              {(staffQuery.data ?? []).length === 0 ? (
                <p className="p-6 text-xs text-[#64748B]">No staff profiles added yet.</p>
              ) : (
                staffQuery.data?.map((st) => (
                  <div key={st.id} className="flex items-center justify-between px-6 py-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#172033]">
                        {st.firstName} {st.lastName}{' '}
                        <span className="font-mono text-[#64748B]">({st.employeeNumber})</span>
                      </p>
                      <p className="text-[#64748B]">
                        {st.department ?? 'General'} · {st.specialization ?? st.staffType}
                      </p>
                    </div>
                    <Badge variant="navy">{st.staffType}</Badge>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Class-Subject Teacher Allocations"
              action={
                <Button
                  size="sm"
                  variant="teal"
                  onClick={() => {
                    setModalError(null);
                    setAllocForm({
                      academicYearId: yearsQuery.data?.[0]?.id ?? '',
                      classGroupId: classesQuery.data?.[0]?.id ?? '',
                      subjectId: subjectsQuery.data?.[0]?.id ?? '',
                      teacherId: staffQuery.data?.[0]?.id ?? '',
                      periodsPerWeek: 4,
                    });
                    setAllocOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Allocate Teacher
                </Button>
              }
            />
            <div className="divide-y divide-slate-100">
              {(allocQuery.data ?? []).length === 0 ? (
                <p className="p-6 text-xs text-[#64748B]">No allocations created yet.</p>
              ) : (
                allocQuery.data?.map((a) => (
                  <div key={a.id} className="flex items-center justify-between px-6 py-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#172033]">
                        {a.subject?.name} — {a.classGroup?.name}
                        {a.stream ? ` (${a.stream.code})` : ''}
                      </p>
                      <p className="text-[#64748B]">
                        Teacher:{' '}
                        {a.teacher
                          ? `${a.teacher.firstName} ${a.teacher.lastName}`
                          : 'Unassigned'}
                      </p>
                    </div>
                    <Badge variant="info">{a.periodsPerWeek} periods/wk</Badge>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === 'curricula' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              onClick={() => {
                setModalError(null);
                setCurrOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Curriculum
            </Button>
          </div>
          {(curriculaQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={BookMarked}
              title="No curricula configured"
              description="Define institutional curricula and versioned learning outcomes."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {curriculaQuery.data?.map((c) => (
                <Card key={c.id} className="p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-[#172033]">{c.name}</h3>
                    <Badge variant="navy">{c.code}</Badge>
                  </div>
                  {c.description && <p className="mt-1 text-xs text-[#64748B]">{c.description}</p>}
                  <div className="mt-4 space-y-2">
                    {(c.versions ?? []).map((v) => (
                      <div key={v.id} className="rounded-lg bg-slate-50 p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#173B65]">{v.versionLabel}</span>
                          <Badge variant="success">Active</Badge>
                        </div>
                        {Array.isArray(v.learningAreas) && v.learningAreas.length > 0 && (
                          <p className="mt-1 text-[#64748B]">
                            Areas: {v.learningAreas.join(', ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'programs' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              onClick={() => {
                setModalError(null);
                setProgOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Programme
            </Button>
          </div>
          {(programsQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No tertiary programmes configured"
              description="Configure certificate, diploma, and degree programmes for colleges and universities."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {programsQuery.data?.map((p) => (
                <Card key={p.id} className="p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-[#172033]">{p.name}</h3>
                      <p className="text-xs text-[#64748B]">
                        {p.awardLevel} · {p.durationYears} year(s)
                      </p>
                    </div>
                    <Badge variant="navy">{p.code}</Badge>
                  </div>
                  <div className="mt-3 space-y-1.5">
                    {(p.courses ?? []).map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between rounded bg-slate-50 px-3 py-1.5 text-xs"
                      >
                        <span>
                          <strong className="font-mono">{c.code}</strong> {c.name}
                        </span>
                        <span className="text-[#64748B]">{c.creditValue} credits</span>
                      </div>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <Modal open={currOpen} onClose={() => setCurrOpen(false)} title="Create Curriculum">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createCurrMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Input
            label="Curriculum Name *"
            value={currForm.name}
            onChange={(e) => setCurrForm({ ...currForm, name: e.target.value })}
            required
          />
          <Input
            label="Code *"
            value={currForm.code}
            onChange={(e) => setCurrForm({ ...currForm, code: e.target.value.toUpperCase() })}
            required
          />
          <Input
            label="Description"
            value={currForm.description}
            onChange={(e) => setCurrForm({ ...currForm, description: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCurrOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createCurrMut.isPending}>
              Create
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={progOpen} onClose={() => setProgOpen(false)} title="Create Programme">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createProgMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Input
            label="Programme Name *"
            value={progForm.name}
            onChange={(e) => setProgForm({ ...progForm, name: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Code *"
              value={progForm.code}
              onChange={(e) => setProgForm({ ...progForm, code: e.target.value.toUpperCase() })}
              required
            />
            <Input
              label="Award Level *"
              value={progForm.awardLevel}
              onChange={(e) => setProgForm({ ...progForm, awardLevel: e.target.value })}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setProgOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createProgMut.isPending}>
              Create
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={staffOpen} onClose={() => setStaffOpen(false)} title="Register Staff Profile">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createStaffMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Employee Number *"
              placeholder="STF-003"
              value={staffForm.employeeNumber}
              onChange={(e) =>
                setStaffForm({ ...staffForm, employeeNumber: e.target.value.toUpperCase() })
              }
              required
            />
            <Select
              label="Staff Type"
              value={staffForm.staffType}
              onChange={(e) =>
                setStaffForm({ ...staffForm, staffType: e.target.value as StaffType })
              }
            >
              <option value={StaffType.TEACHER}>Teacher</option>
              <option value={StaffType.LECTURER}>Lecturer</option>
              <option value={StaffType.ADMINISTRATOR}>Administrator</option>
              <option value={StaffType.SUPPORT}>Support</option>
            </Select>
            <Input
              label="First Name *"
              value={staffForm.firstName}
              onChange={(e) => setStaffForm({ ...staffForm, firstName: e.target.value })}
              required
            />
            <Input
              label="Last Name *"
              value={staffForm.lastName}
              onChange={(e) => setStaffForm({ ...staffForm, lastName: e.target.value })}
              required
            />
            <Input
              label="Department"
              value={staffForm.department}
              onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })}
            />
            <Input
              label="Specialization"
              value={staffForm.specialization}
              onChange={(e) => setStaffForm({ ...staffForm, specialization: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setStaffOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createStaffMut.isPending}>
              Register Staff
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={allocOpen} onClose={() => setAllocOpen(false)} title="Allocate Teacher to Subject">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createAllocMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Select
            label="Academic Year *"
            value={allocForm.academicYearId}
            onChange={(e) => setAllocForm({ ...allocForm, academicYearId: e.target.value })}
            required
          >
            {(yearsQuery.data ?? []).map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </Select>
          <Select
            label="Class Group *"
            value={allocForm.classGroupId}
            onChange={(e) => setAllocForm({ ...allocForm, classGroupId: e.target.value })}
            required
          >
            {(classesQuery.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            label="Subject *"
            value={allocForm.subjectId}
            onChange={(e) => setAllocForm({ ...allocForm, subjectId: e.target.value })}
            required
          >
            {(subjectsQuery.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </Select>
          <Select
            label="Assigned Teacher"
            value={allocForm.teacherId}
            onChange={(e) => setAllocForm({ ...allocForm, teacherId: e.target.value })}
          >
            <option value="">Unassigned</option>
            {(staffQuery.data ?? []).map((st) => (
              <option key={st.id} value={st.id}>
                {st.firstName} {st.lastName} ({st.employeeNumber})
              </option>
            ))}
          </Select>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAllocOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createAllocMut.isPending}>
              Save Allocation
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={slotOpen}
        onClose={() => setSlotOpen(false)}
        title="Add Timetable Slot (Conflict Checked)"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSlotMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Select
            label="Class Subject Allocation *"
            value={slotForm.classSubjectId}
            onChange={(e) => setSlotForm({ ...slotForm, classSubjectId: e.target.value })}
            required
          >
            <option value="">Select allocation</option>
            {(allocQuery.data ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.classGroup?.name} — {a.subject?.name} (
                {a.teacher ? `${a.teacher.firstName} ${a.teacher.lastName}` : 'No teacher'})
              </option>
            ))}
          </Select>
          <Select
            label="Day of Week *"
            value={slotForm.dayOfWeek}
            onChange={(e) => setSlotForm({ ...slotForm, dayOfWeek: e.target.value as DayOfWeek })}
          >
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Start Time (HH:MM) *"
              value={slotForm.startTime}
              onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })}
              required
            />
            <Input
              label="End Time (HH:MM) *"
              value={slotForm.endTime}
              onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })}
              required
            />
          </div>
          <Input
            label="Room / Lab"
            value={slotForm.room}
            onChange={(e) => setSlotForm({ ...slotForm, room: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSlotOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createSlotMut.isPending}>
              Schedule Slot
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
