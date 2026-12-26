import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, CheckCircle2, ClipboardCheck, Lock, Plus, Save } from 'lucide-react';
import { AssessmentStatus } from '@zamedu/types';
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

export function ExamsGradingPage() {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [institutionId, setInstitutionId] = useState('');
  const [tab, setTab] = useState<'assessments' | 'scales'>('assessments');
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [scaleOpen, setScaleOpen] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Scores map: studentId -> { [componentId]: number }
  const [draftScores, setDraftScores] = useState<Record<string, Record<string, string>>>({});
  const [draftComments, setDraftComments] = useState<Record<string, string>>({});

  const [examForm, setExamForm] = useState({
    academicYearId: '',
    termId: '',
    classGroupId: '',
    subjectId: '',
    gradingScaleId: '',
    name: '',
    caMax: '30',
    caWeight: '30',
    examMax: '70',
    examWeight: '70',
  });

  const [scaleForm, setScaleForm] = useState({
    name: 'ECZ Secondary 1–9 Scale',
    code: 'ECZ-9',
    description: 'Zambian secondary grade band configuration',
  });

  const institutionsQuery = useQuery({
    queryKey: ['institutions-picker'],
    queryFn: () => api.listInstitutions({ limit: 100 }),
  });
  const institutions = institutionsQuery.data?.data ?? [];
  useEffect(() => {
    if (!institutionId && institutions.length > 0) setInstitutionId(institutions[0].id);
  }, [institutions, institutionId]);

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
  const scalesQuery = useQuery({
    queryKey: ['grading-scales', institutionId],
    queryFn: () => api.listGradingScales(institutionId),
    enabled: Boolean(institutionId),
  });
  const assessmentsQuery = useQuery({
    queryKey: ['assessments', institutionId],
    queryFn: () => api.listAssessments({ institutionId }),
    enabled: Boolean(institutionId),
  });

  const activeAssessmentQuery = useQuery({
    queryKey: ['assessment-detail', selectedAssessmentId],
    queryFn: () => api.getAssessment(selectedAssessmentId!),
    enabled: Boolean(selectedAssessmentId),
  });

  const classStudentsQuery = useQuery({
    queryKey: ['students-for-exam', institutionId, activeAssessmentQuery.data?.classGroupId],
    queryFn: () =>
      api.listStudents({
        institutionId,
        classGroupId: activeAssessmentQuery.data?.classGroupId,
        limit: 100,
      }),
    enabled: Boolean(institutionId && activeAssessmentQuery.data?.classGroupId),
  });

  useEffect(() => {
    const a = activeAssessmentQuery.data;
    if (!a) return;
    const scores: Record<string, Record<string, string>> = {};
    const comments: Record<string, string> = {};
    for (const st of classStudentsQuery.data?.data ?? []) {
      scores[st.id] = {};
      for (const comp of a.components ?? []) {
        scores[st.id][comp.id] = '';
      }
      comments[st.id] = '';
    }
    for (const r of a.results ?? []) {
      scores[r.studentId] = {};
      for (const comp of a.components ?? []) {
        scores[r.studentId][comp.id] = String(r.componentScores?.[comp.id] ?? '');
      }
      comments[r.studentId] = r.teacherComment ?? '';
    }
    setDraftScores(scores);
    setDraftComments(comments);
  }, [activeAssessmentQuery.data, classStudentsQuery.data]);

  const createExamMut = useMutation({
    mutationFn: () =>
      api.createAssessment({
        academicYearId: examForm.academicYearId,
        termId: examForm.termId,
        classGroupId: examForm.classGroupId,
        subjectId: examForm.subjectId,
        gradingScaleId: examForm.gradingScaleId,
        name: examForm.name,
        components: [
          {
            name: 'Continuous Assessment',
            category: 'CA',
            maxScore: Number(examForm.caMax),
            weight: Number(examForm.caWeight),
          },
          {
            name: 'End of Term Exam',
            category: 'EXAM',
            maxScore: Number(examForm.examMax),
            weight: Number(examForm.examWeight),
          },
        ],
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
      setCreateOpen(false);
      setSelectedAssessmentId(created.id);
      setNotice({ type: 'success', msg: 'Assessment created. Enter student marks below.' });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const createScaleMut = useMutation({
    mutationFn: () =>
      api.createGradingScale({
        institutionId,
        ...scaleForm,
        bands: [
          { grade: '1', minScore: 80, maxScore: 100, gradePoint: 4.0, remark: 'Distinction' },
          { grade: '2', minScore: 70, maxScore: 79.99, gradePoint: 3.5, remark: 'Distinction' },
          { grade: '3', minScore: 65, maxScore: 69.99, gradePoint: 3.0, remark: 'Merit' },
          { grade: '4', minScore: 60, maxScore: 64.99, gradePoint: 2.7, remark: 'Merit' },
          { grade: '5', minScore: 55, maxScore: 59.99, gradePoint: 2.3, remark: 'Credit' },
          { grade: '6', minScore: 50, maxScore: 54.99, gradePoint: 2.0, remark: 'Credit' },
          { grade: '7', minScore: 45, maxScore: 49.99, gradePoint: 1.5, remark: 'Satisfactory' },
          { grade: '8', minScore: 40, maxScore: 44.99, gradePoint: 1.0, remark: 'Satisfactory' },
          { grade: '9', minScore: 0, maxScore: 39.99, gradePoint: 0.0, remark: 'Unsatisfactory', isPassing: false },
        ],
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['grading-scales'] });
      setScaleOpen(false);
      setNotice({ type: 'success', msg: 'Grading scale created.' });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const saveMarksMut = useMutation({
    mutationFn: () => {
      const entries = Object.entries(draftScores)
        .filter(([, compMap]) => Object.values(compMap).some((v) => v !== ''))
        .map(([studentId, compMap]) => ({
          studentId,
          componentScores: Object.fromEntries(
            Object.entries(compMap).map(([cid, val]) => [cid, Number(val || 0)]),
          ),
          teacherComment: draftComments[studentId] || undefined,
        }));
      return api.submitAssessmentMarks(selectedAssessmentId!, entries);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assessment-detail', selectedAssessmentId] });
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
      setNotice({ type: 'success', msg: 'Marks validated, weighted grades computed, and saved.' });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Invalid mark' }),
  });

  const statusMut = useMutation({
    mutationFn: (nextStatus: AssessmentStatus) =>
      api.transitionAssessmentStatus(selectedAssessmentId!, nextStatus),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['assessment-detail', selectedAssessmentId] });
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
      setNotice({ type: 'success', msg: `Assessment status updated to ${res.status}.` });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const activeExam = activeAssessmentQuery.data;
  const selectedYear = (yearsQuery.data ?? []).find((y) => y.id === examForm.academicYearId);
  const isPublished = activeExam?.status === AssessmentStatus.PUBLISHED;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Examinations, Assessments & Grading
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Configure grading scales, enter weighted CA/exam marks with ceiling validation, and
            publish verified results.
          </p>
        </div>
        <div className="w-64">
          <Select
            aria-label="Institution"
            value={institutionId}
            onChange={(e) => {
              setInstitutionId(e.target.value);
              setSelectedAssessmentId(null);
            }}
          >
            {institutions.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('assessments')}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium',
              tab === 'assessments'
                ? 'bg-[#173B65] text-white'
                : 'bg-white text-[#64748B] ring-1 ring-slate-200',
            )}
          >
            <ClipboardCheck className="h-4 w-4" />
            Assessments & Marks
          </button>
          <button
            type="button"
            onClick={() => setTab('scales')}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium',
              tab === 'scales'
                ? 'bg-[#173B65] text-white'
                : 'bg-white text-[#64748B] ring-1 ring-slate-200',
            )}
          >
            <Award className="h-4 w-4" />
            Grading Scales
          </button>
        </div>

        {tab === 'assessments' ? (
          <Button
            onClick={() => {
              const fy = yearsQuery.data?.[0];
              setExamForm({
                academicYearId: fy?.id ?? '',
                termId: fy?.terms?.[0]?.id ?? '',
                classGroupId: classesQuery.data?.[0]?.id ?? '',
                subjectId: subjectsQuery.data?.[0]?.id ?? '',
                gradingScaleId: scalesQuery.data?.[0]?.id ?? '',
                name: '',
                caMax: '30',
                caWeight: '30',
                examMax: '70',
                examWeight: '70',
              });
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Assessment
          </Button>
        ) : (
          <Button onClick={() => setScaleOpen(true)}>
            <Plus className="h-4 w-4" />
            New Grading Scale
          </Button>
        )}
      </div>

      {notice && <Alert variant={notice.type === 'success' ? 'success' : 'error'}>{notice.msg}</Alert>}

      {tab === 'assessments' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-4">
            <CardHeader title="Assessments" description="Select an exam to enter or publish marks" />
            <div className="divide-y divide-slate-100">
              {assessmentsQuery.isLoading ? (
                <LoadingState label="Loading assessments..." />
              ) : (assessmentsQuery.data ?? []).length === 0 ? (
                <p className="p-6 text-xs text-[#64748B]">No assessments configured yet.</p>
              ) : (
                assessmentsQuery.data?.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setSelectedAssessmentId(a.id);
                      setNotice(null);
                    }}
                    className={cn(
                      'flex w-full items-start justify-between px-5 py-3.5 text-left text-xs',
                      selectedAssessmentId === a.id ? 'bg-[#173B65]/5' : 'hover:bg-slate-50',
                    )}
                  >
                    <div>
                      <p className="font-semibold text-[#172033]">{a.name}</p>
                      <p className="text-[#64748B]">
                        {a.subject?.name} · {a.classGroup?.name} · {a.term?.name}
                      </p>
                    </div>
                    <Badge
                      variant={
                        a.status === 'PUBLISHED'
                          ? 'success'
                          : a.status === 'APPROVED' || a.status === 'VERIFIED'
                            ? 'info'
                            : 'warning'
                      }
                    >
                      {a.status}
                    </Badge>
                  </button>
                ))
              )}
            </div>
          </Card>

          <Card className="lg:col-span-8">
            <CardHeader
              title={activeExam ? `${activeExam.name} — Marksheet` : 'Select an Assessment'}
              description={
                activeExam
                  ? `Scale: ${activeExam.gradingScale?.name} · Status: ${activeExam.status}`
                  : 'Weighted marks cannot exceed configured maximum scores.'
              }
              action={
                activeExam && !isPublished ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="teal"
                      isLoading={saveMarksMut.isPending}
                      onClick={() => saveMarksMut.mutate()}
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Marks
                    </Button>
                    {activeExam.status === AssessmentStatus.MARKS_ENTRY && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => statusMut.mutate(AssessmentStatus.VERIFIED)}
                      >
                        Verify
                      </Button>
                    )}
                    {activeExam.status === AssessmentStatus.VERIFIED && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => statusMut.mutate(AssessmentStatus.APPROVED)}
                      >
                        Approve
                      </Button>
                    )}
                    {activeExam.status === AssessmentStatus.APPROVED && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => statusMut.mutate(AssessmentStatus.PUBLISHED)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Publish Results
                      </Button>
                    )}
                  </div>
                ) : activeExam && isPublished ? (
                  <Badge variant="success" className="gap-1">
                    <Lock className="h-3 w-3" /> Published & Locked
                  </Badge>
                ) : null
              }
            />
            <div className="p-5">
              {!activeExam ? (
                <EmptyState
                  icon={ClipboardCheck}
                  title="No assessment selected"
                  description="Select an assessment on the left to enter marks, verify, approve, and publish."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-100 bg-slate-50 uppercase text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2.5">Student</th>
                        {(activeExam.components ?? []).map((c) => (
                          <th key={c.id} className="px-3 py-2.5">
                            {c.name} (/{Number(c.maxScore)})
                          </th>
                        ))}
                        <th className="px-3 py-2.5">Total %</th>
                        <th className="px-3 py-2.5">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(classStudentsQuery.data?.data ?? []).map((st) => {
                        const existing = (activeExam.results ?? []).find(
                          (r) => r.studentId === st.id,
                        );
                        return (
                          <tr key={st.id}>
                            <td className="px-3 py-2.5">
                              <p className="font-semibold text-[#172033]">
                                {st.firstName} {st.lastName}
                              </p>
                              <p className="font-mono text-[10px] text-[#64748B]">
                                {st.admissionNumber}
                              </p>
                            </td>
                            {(activeExam.components ?? []).map((c) => (
                              <td key={c.id} className="px-3 py-2.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={Number(c.maxScore)}
                                  step="0.5"
                                  disabled={isPublished}
                                  value={draftScores[st.id]?.[c.id] ?? ''}
                                  onChange={(e) =>
                                    setDraftScores((prev) => ({
                                      ...prev,
                                      [st.id]: {
                                        ...(prev[st.id] ?? {}),
                                        [c.id]: e.target.value,
                                      },
                                    }))
                                  }
                                  className="h-8 w-20 rounded border border-slate-300 px-2 text-xs disabled:bg-slate-100"
                                />
                              </td>
                            ))}
                            <td className="px-3 py-2.5 font-semibold text-[#172033]">
                              {existing ? `${Number(existing.percentage).toFixed(1)}%` : '—'}
                            </td>
                            <td className="px-3 py-2.5">
                              {existing ? <Badge variant="navy">{existing.grade}</Badge> : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === 'scales' && (
        <div className="grid gap-4 md:grid-cols-2">
          {(scalesQuery.data ?? []).map((scale) => (
            <Card key={scale.id}>
              <CardHeader
                title={scale.name}
                description={scale.description ?? scale.code}
                action={scale.isDefault ? <Badge variant="success">Default</Badge> : null}
              />
              <div className="p-4">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 text-[#64748B]">
                    <tr>
                      <th className="py-1.5">Grade</th>
                      <th className="py-1.5">Range</th>
                      <th className="py-1.5">GPA</th>
                      <th className="py-1.5">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scale.bands.map((b) => (
                      <tr key={b.id}>
                        <td className="py-1.5 font-semibold text-[#173B65]">{b.grade}</td>
                        <td className="py-1.5">
                          {Number(b.minScore)}% – {Number(b.maxScore)}%
                        </td>
                        <td className="py-1.5">{b.gradePoint ?? '—'}</td>
                        <td className="py-1.5 text-[#64748B]">{b.remark ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modals */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Assessment">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createExamMut.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Assessment Title *"
            placeholder="e.g. Term 3 English Examination"
            value={examForm.name}
            onChange={(e) => setExamForm({ ...examForm, name: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Academic Year *"
              value={examForm.academicYearId}
              onChange={(e) => setExamForm({ ...examForm, academicYearId: e.target.value })}
              required
            >
              {(yearsQuery.data ?? []).map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </Select>
            <Select
              label="Term *"
              value={examForm.termId}
              onChange={(e) => setExamForm({ ...examForm, termId: e.target.value })}
              required
            >
              {(selectedYear?.terms ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
            <Select
              label="Class Group *"
              value={examForm.classGroupId}
              onChange={(e) => setExamForm({ ...examForm, classGroupId: e.target.value })}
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
              value={examForm.subjectId}
              onChange={(e) => setExamForm({ ...examForm, subjectId: e.target.value })}
              required
            >
              {(subjectsQuery.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <Select
            label="Grading Scale *"
            value={examForm.gradingScaleId}
            onChange={(e) => setExamForm({ ...examForm, gradingScaleId: e.target.value })}
            required
          >
            {(scalesQuery.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <div className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
            <Input
              label="CA Max Score / Weight %"
              value={examForm.caMax}
              onChange={(e) =>
                setExamForm({ ...examForm, caMax: e.target.value, caWeight: e.target.value })
              }
            />
            <Input
              label="Exam Max Score / Weight %"
              value={examForm.examMax}
              onChange={(e) =>
                setExamForm({ ...examForm, examMax: e.target.value, examWeight: e.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createExamMut.isPending}>
              Create Assessment
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={scaleOpen} onClose={() => setScaleOpen(false)} title="Create Grading Scale">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createScaleMut.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Scale Name *"
            value={scaleForm.name}
            onChange={(e) => setScaleForm({ ...scaleForm, name: e.target.value })}
            required
          />
          <Input
            label="Scale Code *"
            value={scaleForm.code}
            onChange={(e) => setScaleForm({ ...scaleForm, code: e.target.value.toUpperCase() })}
            required
          />
          <Input
            label="Description"
            value={scaleForm.description}
            onChange={(e) => setScaleForm({ ...scaleForm, description: e.target.value })}
          />
          <Alert variant="info">
            Provisions a complete 9-band scale (Grades 1–9) ready for immediate use on exams.
          </Alert>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setScaleOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createScaleMut.isPending}>
              Create Scale
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
