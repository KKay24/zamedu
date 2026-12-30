import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Calendar, GraduationCap, Layers, Plus, School } from 'lucide-react';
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

type Tab = 'years' | 'levels' | 'classes' | 'subjects' | 'programs';

export function AcademicsPage() {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<Tab>('years');
  const [selectedInstitutionId, setSelectedInstitutionId] = useState<string>('');
  const [modalError, setModalError] = useState<string | null>(null);

  // Modals
  const [yearModalOpen, setYearModalOpen] = useState(false);
  const [termTargetYearId, setTermTargetYearId] = useState<string | null>(null);
  const [levelModalOpen, setLevelModalOpen] = useState(false);
  const [gradeTargetLevelId, setGradeTargetLevelId] = useState<string | null>(null);
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [streamTargetClassId, setStreamTargetClassId] = useState<string | null>(null);
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [programModalOpen, setProgramModalOpen] = useState(false);
  const [moduleTargetProgramId, setModuleTargetProgramId] = useState<string | null>(null);

  // Forms
  const [yearForm, setYearForm] = useState({
    name: '2027 Academic Year',
    code: 'AY-2027',
    startDate: '2027-01-11',
    endDate: '2027-12-03',
    isCurrent: false,
  });
  const [termForm, setTermForm] = useState({
    name: '',
    code: '',
    sequence: 1,
    startDate: '2026-01-12',
    endDate: '2026-04-10',
    isCurrent: false,
  });
  const [levelForm, setLevelForm] = useState({ name: '', code: '', sequence: 1, description: '' });
  const [gradeForm, setGradeForm] = useState({ name: '', code: '', sequence: 1 });
  const [classForm, setClassForm] = useState({
    campusId: '',
    academicYearId: '',
    gradeLevelId: '',
    name: '',
    code: '',
    capacity: '40',
  });
  const [streamForm, setStreamForm] = useState({ name: '', code: '', capacity: '35' });
  const [subjectForm, setSubjectForm] = useState({
    name: '',
    code: '',
    department: '',
    educationLevelId: '',
    isCore: true,
    creditValue: '',
  });
  const [programForm, setProgramForm] = useState({
    name: '',
    code: '',
    awardLevel: 'Diploma',
    durationYears: '3',
  });
  const [moduleForm, setModuleForm] = useState({
    name: '',
    code: '',
    creditValue: '3',
    semesterNumber: '1',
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

  const subjectsQuery = useQuery({
    queryKey: ['subjects', selectedInstitutionId],
    queryFn: () => api.listSubjects(selectedInstitutionId || undefined),
    enabled: Boolean(selectedInstitutionId),
  });

  const programsQuery = useQuery({
    queryKey: ['programs', selectedInstitutionId],
    queryFn: () => api.listPrograms(selectedInstitutionId || undefined),
    enabled: Boolean(selectedInstitutionId),
  });

  const allGrades = (levelsQuery.data ?? []).flatMap((lvl) =>
    (lvl.gradeLevels ?? []).map((g) => ({ ...g, levelName: lvl.name })),
  );

  const createYearMut = useMutation({
    mutationFn: () =>
      api.createAcademicYear({
        institutionId: selectedInstitutionId,
        ...yearForm,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['academic-years'] });
      setYearModalOpen(false);
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed to create year'),
  });

  const createTermMut = useMutation({
    mutationFn: () => api.createTerm(termTargetYearId!, termForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['academic-years'] });
      setTermTargetYearId(null);
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed to create term'),
  });

  const createLevelMut = useMutation({
    mutationFn: () =>
      api.createEducationLevel({
        institutionId: selectedInstitutionId,
        name: levelForm.name,
        code: levelForm.code,
        sequence: Number(levelForm.sequence),
        description: levelForm.description || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['education-levels'] });
      setLevelModalOpen(false);
      setLevelForm({ name: '', code: '', sequence: 1, description: '' });
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed to create level'),
  });

  const createGradeMut = useMutation({
    mutationFn: () =>
      api.createGradeLevel({
        educationLevelId: gradeTargetLevelId!,
        name: gradeForm.name,
        code: gradeForm.code,
        sequence: Number(gradeForm.sequence),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['education-levels'] });
      setGradeTargetLevelId(null);
      setGradeForm({ name: '', code: '', sequence: 1 });
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed to create grade'),
  });

  const createClassMut = useMutation({
    mutationFn: () =>
      api.createClassGroup({
        institutionId: selectedInstitutionId,
        campusId: classForm.campusId,
        academicYearId: classForm.academicYearId,
        gradeLevelId: classForm.gradeLevelId,
        name: classForm.name,
        code: classForm.code,
        capacity: classForm.capacity ? Number(classForm.capacity) : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['class-groups'] });
      setClassModalOpen(false);
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed to create class'),
  });

  const createStreamMut = useMutation({
    mutationFn: () =>
      api.createStream(streamTargetClassId!, {
        name: streamForm.name,
        code: streamForm.code,
        capacity: streamForm.capacity ? Number(streamForm.capacity) : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['class-groups'] });
      setStreamTargetClassId(null);
      setStreamForm({ name: '', code: '', capacity: '35' });
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed to create stream'),
  });

  const createSubjectMut = useMutation({
    mutationFn: () =>
      api.createSubject({
        institutionId: selectedInstitutionId,
        name: subjectForm.name,
        code: subjectForm.code,
        department: subjectForm.department || undefined,
        educationLevelId: subjectForm.educationLevelId || undefined,
        isCore: subjectForm.isCore,
        creditValue: subjectForm.creditValue ? Number(subjectForm.creditValue) : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
      setSubjectModalOpen(false);
      setSubjectForm({
        name: '',
        code: '',
        department: '',
        educationLevelId: '',
        isCore: true,
        creditValue: '',
      });
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed to create subject'),
  });

  const createProgramMut = useMutation({
    mutationFn: () =>
      api.createProgram({
        institutionId: selectedInstitutionId,
        name: programForm.name.trim(),
        code: programForm.code.trim().toUpperCase(),
        awardLevel: programForm.awardLevel.trim(),
        durationYears: programForm.durationYears ? Number(programForm.durationYears) : 3,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['programs'] });
      setProgramModalOpen(false);
      setProgramForm({ name: '', code: '', awardLevel: 'Diploma', durationYears: '3' });
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed to create programme'),
  });

  const createModuleMut = useMutation({
    mutationFn: () =>
      api.createCourse(moduleTargetProgramId!, {
        name: moduleForm.name.trim(),
        code: moduleForm.code.trim().toUpperCase(),
        creditValue: moduleForm.creditValue ? Number(moduleForm.creditValue) : 3,
        semesterNumber: moduleForm.semesterNumber ? Number(moduleForm.semesterNumber) : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['programs'] });
      setModuleTargetProgramId(null);
      setModuleForm({ name: '', code: '', creditValue: '3', semesterNumber: '1' });
      setModalError(null);
    },
    onError: (e) => setModalError(e instanceof Error ? e.message : 'Failed to add module'),
  });

  const tabs: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'years', label: 'Academic Years & Terms', icon: Calendar },
    { id: 'levels', label: 'Education & Grade Levels', icon: Layers },
    { id: 'classes', label: 'Classes & Streams', icon: School },
    { id: 'subjects', label: 'Subjects', icon: BookOpen },
    { id: 'programs', label: 'Programmes & Modules', icon: GraduationCap },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Configurable Academic Structure
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Define institutional academic years, terms/semesters, education levels, grades,
            classes, streams, and subjects without hardcoded curricula.
          </p>
        </div>
        <div className="w-full sm:w-72">
          <Select
            aria-label="Select institution"
            value={selectedInstitutionId}
            onChange={(e) => setSelectedInstitutionId(e.target.value)}
          >
            {institutions.map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.name} ({inst.code})
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-[#173B65] text-white shadow-xs'
                  : 'bg-white text-[#64748B] ring-1 ring-slate-200 hover:bg-slate-50 hover:text-[#172033]',
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ACADEMIC YEARS & TERMS */}
      {tab === 'years' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              onClick={() => {
                setModalError(null);
                setYearModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Academic Year
            </Button>
          </div>
          {yearsQuery.isLoading ? (
            <LoadingState label="Loading academic years..." />
          ) : (yearsQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="No academic years configured"
              description="Create your first academic year and add terms or semesters."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {(yearsQuery.data ?? []).map((ay) => (
                <Card key={ay.id}>
                  <CardHeader
                    title={ay.name}
                    description={`${ay.code} · ${ay.startDate.slice(0, 10)} → ${ay.endDate.slice(0, 10)}`}
                    action={
                      <div className="flex items-center gap-2">
                        {ay.isCurrent && <Badge variant="success">Current</Badge>}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setModalError(null);
                            setTermTargetYearId(ay.id);
                            setTermForm({
                              name: `Term ${(ay.terms?.length ?? 0) + 1}`,
                              code: `T${(ay.terms?.length ?? 0) + 1}-${ay.code}`,
                              sequence: (ay.terms?.length ?? 0) + 1,
                              startDate: ay.startDate.slice(0, 10),
                              endDate: ay.endDate.slice(0, 10),
                              isCurrent: false,
                            });
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Term
                        </Button>
                      </div>
                    }
                  />
                  <div className="divide-y divide-slate-100 px-6 py-2">
                    {(ay.terms ?? []).length === 0 ? (
                      <p className="py-4 text-xs text-[#64748B]">
                        No terms or semesters configured yet.
                      </p>
                    ) : (
                      ay.terms?.map((term) => (
                        <div
                          key={term.id}
                          className="flex items-center justify-between py-2.5 text-sm"
                        >
                          <div>
                            <span className="font-medium text-[#172033]">{term.name}</span>
                            <span className="ml-2 font-mono text-xs text-[#64748B]">
                              {term.code}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-[#64748B]">
                            <span>
                              {term.startDate.slice(0, 10)} → {term.endDate.slice(0, 10)}
                            </span>
                            {term.isCurrent && <Badge variant="info">Active</Badge>}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EDUCATION LEVELS & GRADE LEVELS */}
      {tab === 'levels' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              onClick={() => {
                setModalError(null);
                setLevelModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Education Level
            </Button>
          </div>
          {levelsQuery.isLoading ? (
            <LoadingState label="Loading education levels..." />
          ) : (levelsQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No education levels defined"
              description="Define levels such as ECE, Primary, Secondary, Diploma, or Undergraduate."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {(levelsQuery.data ?? []).map((lvl) => (
                <Card key={lvl.id}>
                  <CardHeader
                    title={lvl.name}
                    description={lvl.description ?? `Code: ${lvl.code}`}
                    action={
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setModalError(null);
                          setGradeTargetLevelId(lvl.id);
                          setGradeForm({
                            name: '',
                            code: '',
                            sequence: (lvl.gradeLevels?.length ?? 0) + 1,
                          });
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Grade
                      </Button>
                    }
                  />
                  <div className="flex flex-wrap gap-2 p-5">
                    {(lvl.gradeLevels ?? []).length === 0 ? (
                      <p className="text-xs text-[#64748B]">No grade levels added yet.</p>
                    ) : (
                      lvl.gradeLevels?.map((g) => (
                        <Badge key={g.id} variant="navy" className="px-3 py-1">
                          {g.name} ({g.code})
                        </Badge>
                      ))
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CLASSES & STREAMS */}
      {tab === 'classes' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              onClick={() => {
                setModalError(null);
                setClassForm({
                  campusId: activeInst?.campuses?.[0]?.id ?? '',
                  academicYearId: yearsQuery.data?.[0]?.id ?? '',
                  gradeLevelId: allGrades[0]?.id ?? '',
                  name: '',
                  code: '',
                  capacity: '45',
                });
                setClassModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Class Group
            </Button>
          </div>
          {classesQuery.isLoading ? (
            <LoadingState label="Loading classes & streams..." />
          ) : (classesQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={School}
              title="No classes configured"
              description="Create class groups and streams linked to an academic year, campus, and grade level."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {(classesQuery.data ?? []).map((cg) => (
                <Card key={cg.id}>
                  <CardHeader
                    title={cg.name}
                    description={`${cg.gradeLevel?.name ?? ''} · ${cg.campus?.name ?? ''} · ${cg.academicYear?.name ?? ''}`}
                    action={
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setModalError(null);
                          setStreamTargetClassId(cg.id);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Stream
                      </Button>
                    }
                  />
                  <div className="space-y-3 p-5">
                    <div className="flex items-center justify-between text-xs text-[#64748B]">
                      <span>Code: {cg.code}</span>
                      <span>
                        Enrolled: <strong className="text-[#172033]">{cg._count?.enrollments ?? 0}</strong>
                        {cg.capacity ? ` / ${cg.capacity}` : ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(cg.streams ?? []).length === 0 ? (
                        <span className="text-xs text-[#64748B]">No streams created</span>
                      ) : (
                        cg.streams?.map((s) => (
                          <Badge key={s.id} variant="info">
                            {s.name} ({s.code})
                          </Badge>
                        ))
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SUBJECTS */}
      {tab === 'subjects' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              onClick={() => {
                setModalError(null);
                setSubjectModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Subject
            </Button>
          </div>
          {subjectsQuery.isLoading ? (
            <LoadingState label="Loading subjects..." />
          ) : (subjectsQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No subjects configured"
              description="Add subjects or courses for this institution."
            />
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                    <tr>
                      <th className="px-6 py-3 font-medium">Subject</th>
                      <th className="px-6 py-3 font-medium">Code</th>
                      <th className="px-6 py-3 font-medium">Department</th>
                      <th className="px-6 py-3 font-medium">Education Level</th>
                      <th className="px-6 py-3 font-medium">Type</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(subjectsQuery.data ?? []).map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-medium text-[#172033]">{s.name}</td>
                        <td className="px-6 py-3.5 font-mono text-xs text-[#64748B]">{s.code}</td>
                        <td className="px-6 py-3.5 text-xs text-[#64748B]">{s.department ?? '—'}</td>
                        <td className="px-6 py-3.5 text-xs text-[#64748B]">
                          {s.educationLevel?.name ?? 'All Levels'}
                        </td>
                        <td className="px-6 py-3.5">
                          <Badge variant={s.isCore ? 'navy' : 'default'}>
                            {s.isCore ? 'Core' : 'Elective'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 5: PROGRAMMES & MODULES */}
      {tab === 'programs' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              onClick={() => {
                setModalError(null);
                setProgramModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Programme
            </Button>
          </div>
          {programsQuery.isLoading ? (
            <LoadingState label="Loading programmes & modules..." />
          ) : (programsQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No programmes configured"
              description="Create a programme (Diploma, Certificate, Degree, etc.) and add its modules or courses."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {(programsQuery.data ?? []).map((prog) => {
                const modules = prog.courses ?? [];
                return (
                  <Card key={prog.id}>
                    <CardHeader
                      title={prog.name}
                      description={`${prog.code} · ${prog.awardLevel} · ${prog.durationYears} yr(s)`}
                      action={
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setModalError(null);
                            setModuleTargetProgramId(prog.id);
                            setModuleForm({
                              name: '',
                              code: '',
                              creditValue: '3',
                              semesterNumber: '1',
                            });
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Module
                        </Button>
                      }
                    />
                    <div className="divide-y divide-slate-100 px-6 py-2">
                      {modules.length === 0 ? (
                        <p className="py-4 text-xs text-[#64748B]">
                          No modules added to this programme yet.
                        </p>
                      ) : (
                        modules.map((mod) => (
                          <div
                            key={mod.id}
                            className="flex items-center justify-between gap-2 py-2.5 text-sm"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-[#172033]">{mod.name}</span>
                              <span className="ml-2 font-mono text-xs text-[#64748B]">
                                {mod.code}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-2 text-xs text-[#64748B]">
                              {mod.semesterNumber && (
                                <Badge variant="info">Sem/Term {mod.semesterNumber}</Badge>
                              )}
                              <span>{Number(mod.creditValue ?? 0)} cr</span>
                            </div>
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

      {/* MODALS */}
      <Modal
        open={yearModalOpen}
        onClose={() => setYearModalOpen(false)}
        title="Create Academic Year"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createYearMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Input
            label="Academic Year Name *"
            value={yearForm.name}
            onChange={(e) => setYearForm({ ...yearForm, name: e.target.value })}
            required
          />
          <Input
            label="Code *"
            value={yearForm.code}
            onChange={(e) => setYearForm({ ...yearForm, code: e.target.value.toUpperCase() })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Start Date *"
              type="date"
              value={yearForm.startDate}
              onChange={(e) => setYearForm({ ...yearForm, startDate: e.target.value })}
              required
            />
            <Input
              label="End Date *"
              type="date"
              value={yearForm.endDate}
              onChange={(e) => setYearForm({ ...yearForm, endDate: e.target.value })}
              required
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[#172033]">
            <input
              type="checkbox"
              checked={yearForm.isCurrent}
              onChange={(e) => setYearForm({ ...yearForm, isCurrent: e.target.checked })}
            />
            Set as current academic year
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setYearModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createYearMut.isPending}>
              Create Year
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(termTargetYearId)}
        onClose={() => setTermTargetYearId(null)}
        title="Add Term / Semester"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createTermMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Input
            label="Term / Semester Name *"
            value={termForm.name}
            onChange={(e) => setTermForm({ ...termForm, name: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Code *"
              value={termForm.code}
              onChange={(e) => setTermForm({ ...termForm, code: e.target.value.toUpperCase() })}
              required
            />
            <Input
              label="Sequence"
              type="number"
              min={1}
              value={termForm.sequence}
              onChange={(e) => setTermForm({ ...termForm, sequence: Number(e.target.value) })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Start Date *"
              type="date"
              value={termForm.startDate}
              onChange={(e) => setTermForm({ ...termForm, startDate: e.target.value })}
              required
            />
            <Input
              label="End Date *"
              type="date"
              value={termForm.endDate}
              onChange={(e) => setTermForm({ ...termForm, endDate: e.target.value })}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTermTargetYearId(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createTermMut.isPending}>
              Add Term
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={levelModalOpen}
        onClose={() => setLevelModalOpen(false)}
        title="Create Education Level"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createLevelMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Input
            label="Level Name *"
            placeholder="e.g. Early Childhood Education"
            value={levelForm.name}
            onChange={(e) => setLevelForm({ ...levelForm, name: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Code *"
              placeholder="ECE"
              value={levelForm.code}
              onChange={(e) => setLevelForm({ ...levelForm, code: e.target.value.toUpperCase() })}
              required
            />
            <Input
              label="Order"
              type="number"
              min={1}
              value={levelForm.sequence}
              onChange={(e) => setLevelForm({ ...levelForm, sequence: Number(e.target.value) })}
            />
          </div>
          <Input
            label="Description"
            value={levelForm.description}
            onChange={(e) => setLevelForm({ ...levelForm, description: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLevelModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createLevelMut.isPending}>
              Create Level
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(gradeTargetLevelId)}
        onClose={() => setGradeTargetLevelId(null)}
        title="Add Grade / Year Level"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createGradeMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Input
            label="Grade Name *"
            placeholder="e.g. Grade 9 or Year 1"
            value={gradeForm.name}
            onChange={(e) => setGradeForm({ ...gradeForm, name: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Code *"
              placeholder="G9"
              value={gradeForm.code}
              onChange={(e) => setGradeForm({ ...gradeForm, code: e.target.value.toUpperCase() })}
              required
            />
            <Input
              label="Order"
              type="number"
              min={1}
              value={gradeForm.sequence}
              onChange={(e) => setGradeForm({ ...gradeForm, sequence: Number(e.target.value) })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setGradeTargetLevelId(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createGradeMut.isPending}>
              Add Grade
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={classModalOpen}
        onClose={() => setClassModalOpen(false)}
        title="Create Class Group"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createClassMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Select
            label="Campus *"
            value={classForm.campusId}
            onChange={(e) => setClassForm({ ...classForm, campusId: e.target.value })}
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
            label="Academic Year *"
            value={classForm.academicYearId}
            onChange={(e) => setClassForm({ ...classForm, academicYearId: e.target.value })}
            required
          >
            <option value="">Select academic year</option>
            {(yearsQuery.data ?? []).map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </Select>
          <Select
            label="Grade Level *"
            value={classForm.gradeLevelId}
            onChange={(e) => setClassForm({ ...classForm, gradeLevelId: e.target.value })}
            required
          >
            <option value="">Select grade level</option>
            {allGrades.map((g) => (
              <option key={g.id} value={g.id}>
                {g.levelName} — {g.name}
              </option>
            ))}
          </Select>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Class Name *"
              placeholder="e.g. Grade 10 (2026)"
              value={classForm.name}
              onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
              required
            />
            <Input
              label="Class Code *"
              placeholder="G10-2026"
              value={classForm.code}
              onChange={(e) => setClassForm({ ...classForm, code: e.target.value.toUpperCase() })}
              required
            />
          </div>
          <Input
            label="Capacity"
            type="number"
            min={1}
            value={classForm.capacity}
            onChange={(e) => setClassForm({ ...classForm, capacity: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setClassModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createClassMut.isPending}>
              Create Class
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(streamTargetClassId)}
        onClose={() => setStreamTargetClassId(null)}
        title="Add Stream to Class"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createStreamMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Input
            label="Stream Name *"
            placeholder="e.g. Stream 10A (Science)"
            value={streamForm.name}
            onChange={(e) => setStreamForm({ ...streamForm, name: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Stream Code *"
              placeholder="10A"
              value={streamForm.code}
              onChange={(e) => setStreamForm({ ...streamForm, code: e.target.value.toUpperCase() })}
              required
            />
            <Input
              label="Capacity"
              type="number"
              min={1}
              value={streamForm.capacity}
              onChange={(e) => setStreamForm({ ...streamForm, capacity: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setStreamTargetClassId(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createStreamMut.isPending}>
              Add Stream
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        title="Create Subject"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSubjectMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Input
            label="Subject Name *"
            placeholder="e.g. Agricultural Science"
            value={subjectForm.name}
            onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Subject Code *"
              placeholder="AGRI"
              value={subjectForm.code}
              onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value.toUpperCase() })}
              required
            />
            <Input
              label="Department"
              placeholder="Sciences"
              value={subjectForm.department}
              onChange={(e) => setSubjectForm({ ...subjectForm, department: e.target.value })}
            />
          </div>
          <Select
            label="Education Level (Optional)"
            value={subjectForm.educationLevelId}
            onChange={(e) => setSubjectForm({ ...subjectForm, educationLevelId: e.target.value })}
          >
            <option value="">All Levels</option>
            {(levelsQuery.data ?? []).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
          <Input
            label="Credit Value (Optional)"
            type="number"
            min="0"
            step="0.5"
            placeholder="e.g. 3"
            value={subjectForm.creditValue}
            onChange={(e) => setSubjectForm({ ...subjectForm, creditValue: e.target.value })}
          />
          <label className="flex items-center gap-2 text-xs text-[#172033]">
            <input
              type="checkbox"
              checked={subjectForm.isCore}
              onChange={(e) => setSubjectForm({ ...subjectForm, isCore: e.target.checked })}
            />
            Core / compulsory subject
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSubjectModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createSubjectMut.isPending}>
              Create Subject
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={programModalOpen}
        onClose={() => setProgramModalOpen(false)}
        title="Create Programme"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createProgramMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Input
            label="Programme Name *"
            placeholder="e.g. Diploma in Business Administration"
            value={programForm.name}
            onChange={(e) => setProgramForm({ ...programForm, name: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Programme Code *"
              placeholder="DIP-BUS"
              value={programForm.code}
              onChange={(e) => setProgramForm({ ...programForm, code: e.target.value.toUpperCase() })}
              required
            />
            <Input
              label="Award Level *"
              placeholder="Diploma / Certificate / Degree"
              value={programForm.awardLevel}
              onChange={(e) => setProgramForm({ ...programForm, awardLevel: e.target.value })}
              required
            />
          </div>
          <Input
            label="Duration (Years)"
            type="number"
            min="1"
            value={programForm.durationYears}
            onChange={(e) => setProgramForm({ ...programForm, durationYears: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setProgramModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createProgramMut.isPending}>
              Create Programme
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(moduleTargetProgramId)}
        onClose={() => setModuleTargetProgramId(null)}
        title="Add Module / Course"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createModuleMut.mutate();
          }}
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}
          <Input
            label="Module Name *"
            placeholder="e.g. Principles of Management"
            value={moduleForm.name}
            onChange={(e) => setModuleForm({ ...moduleForm, name: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Module Code *"
              placeholder="BUS-101"
              value={moduleForm.code}
              onChange={(e) => setModuleForm({ ...moduleForm, code: e.target.value.toUpperCase() })}
              required
            />
            <Input
              label="Credits"
              type="number"
              min="0"
              step="0.5"
              value={moduleForm.creditValue}
              onChange={(e) => setModuleForm({ ...moduleForm, creditValue: e.target.value })}
            />
            <Input
              label="Semester / Term"
              type="number"
              min="1"
              value={moduleForm.semesterNumber}
              onChange={(e) => setModuleForm({ ...moduleForm, semesterNumber: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModuleTargetProgramId(null)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={createModuleMut.isPending}>
              Add Module
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
