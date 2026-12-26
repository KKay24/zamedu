import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Download, FileText, Sparkles } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingState,
  Modal,
  Select,
} from '@/components/ui/primitives';

export function ReportCardsPage() {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [institutionId, setInstitutionId] = useState('');
  const [academicYearId, setAcademicYearId] = useState('');
  const [termId, setTermId] = useState('');
  const [classGroupId, setClassGroupId] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteForm, setPromoteForm] = useState({
    targetAcademicYearId: '',
    targetCampusId: '',
    targetGradeLevelId: '',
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
  const levelsQuery = useQuery({
    queryKey: ['education-levels', institutionId],
    queryFn: () => api.listEducationLevels(institutionId),
    enabled: Boolean(institutionId),
  });
  const classesQuery = useQuery({
    queryKey: ['class-groups', institutionId],
    queryFn: () => api.listClassGroups({ institutionId }),
    enabled: Boolean(institutionId),
  });

  useEffect(() => {
    const firstYear = yearsQuery.data?.[0];
    if (firstYear && !academicYearId) {
      setAcademicYearId(firstYear.id);
      if (firstYear.terms && firstYear.terms.length > 0) {
        const current = firstYear.terms.find((t) => t.isCurrent) ?? firstYear.terms[0];
        setTermId(current.id);
      }
    }
  }, [yearsQuery.data, academicYearId]);

  useEffect(() => {
    const firstClass = classesQuery.data?.[0];
    if (firstClass && !classGroupId) setClassGroupId(firstClass.id);
  }, [classesQuery.data, classGroupId]);

  const cardsQuery = useQuery({
    queryKey: ['report-cards', institutionId, academicYearId, termId, classGroupId],
    queryFn: () =>
      api.listReportCards({
        institutionId: institutionId || undefined,
        academicYearId: academicYearId || undefined,
        termId: termId || undefined,
        classGroupId: classGroupId || undefined,
      }),
    enabled: Boolean(institutionId),
  });

  const generateMut = useMutation({
    mutationFn: () =>
      api.generateReportCards({
        academicYearId,
        termId,
        classGroupId,
      }),
    onSuccess: (list) => {
      queryClient.invalidateQueries({ queryKey: ['report-cards'] });
      setNotice({
        type: 'success',
        msg: `Generated ${list.length} official report card(s) with class rankings and attendance summaries.`,
      });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const promoteMut = useMutation({
    mutationFn: () =>
      api.promoteStudents({
        sourceAcademicYearId: academicYearId,
        targetAcademicYearId: promoteForm.targetAcademicYearId,
        targetCampusId: promoteForm.targetCampusId,
        targetGradeLevelId: promoteForm.targetGradeLevelId,
        studentIds: (cardsQuery.data ?? []).map((c) => c.studentId),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['report-cards'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      setPromoteOpen(false);
      setNotice({
        type: 'success',
        msg: `Promoted ${res.promotedCount} student(s) to the target academic year.`,
      });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  async function handleDownloadPdf(cardId: string, admissionNumber: string) {
    try {
      const blob = await api.downloadReportCardPdf(cardId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ZAMEDU-ReportCard-${admissionNumber}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'PDF download failed' });
    }
  }

  const selectedYear = (yearsQuery.data ?? []).find((y) => y.id === academicYearId);
  const allGrades = (levelsQuery.data ?? []).flatMap((l) => l.gradeLevels ?? []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Report Cards (PDF) & Student Promotion
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Generate term report cards from published assessments, export branded PDFs, and promote
            students to the next academic year.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="teal"
            disabled={!academicYearId || !termId || !classGroupId}
            isLoading={generateMut.isPending}
            onClick={() => generateMut.mutate()}
          >
            <Sparkles className="h-4 w-4" />
            Generate Report Cards
          </Button>
          {(cardsQuery.data ?? []).length > 0 && (
            <Button
              variant="outline"
              onClick={() => {
                setPromoteForm({
                  targetAcademicYearId:
                    (yearsQuery.data ?? []).find((y) => y.id !== academicYearId)?.id ?? '',
                  targetCampusId: activeInst?.campuses?.[0]?.id ?? '',
                  targetGradeLevelId: allGrades[0]?.id ?? '',
                });
                setPromoteOpen(true);
              }}
            >
              <ArrowUpRight className="h-4 w-4" />
              Promote Class
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <Card className="grid gap-3 p-4 sm:grid-cols-4">
        <Select
          label="Institution"
          value={institutionId}
          onChange={(e) => {
            setInstitutionId(e.target.value);
            setAcademicYearId('');
            setTermId('');
            setClassGroupId('');
          }}
        >
          {institutions.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </Select>
        <Select
          label="Academic Year"
          value={academicYearId}
          onChange={(e) => setAcademicYearId(e.target.value)}
        >
          {(yearsQuery.data ?? []).map((y) => (
            <option key={y.id} value={y.id}>
              {y.name}
            </option>
          ))}
        </Select>
        <Select label="Term / Semester" value={termId} onChange={(e) => setTermId(e.target.value)}>
          {(selectedYear?.terms ?? []).map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
        <Select
          label="Class Group"
          value={classGroupId}
          onChange={(e) => setClassGroupId(e.target.value)}
        >
          {(classesQuery.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Card>

      {notice && <Alert variant={notice.type === 'success' ? 'success' : 'error'}>{notice.msg}</Alert>}

      {cardsQuery.isLoading ? (
        <LoadingState label="Loading report cards..." />
      ) : (cardsQuery.data ?? []).length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No report cards generated yet"
          description="Click 'Generate Report Cards' to compile all published assessments and attendance for this class and term."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                <tr>
                  <th className="px-6 py-3 font-medium">Rank</th>
                  <th className="px-6 py-3 font-medium">Student</th>
                  <th className="px-6 py-3 font-medium">Subjects</th>
                  <th className="px-6 py-3 font-medium">Overall Average</th>
                  <th className="px-6 py-3 font-medium">Attendance</th>
                  <th className="px-6 py-3 font-medium">Promotion</th>
                  <th className="px-6 py-3 font-medium">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cardsQuery.data?.map((card) => (
                  <tr key={card.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4 font-bold text-[#173B65]">
                      #{card.classRank ?? '—'} / {card.totalStudents ?? '—'}
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-semibold text-[#172033]">
                        {card.student?.firstName} {card.student?.lastName}
                      </p>
                      <p className="font-mono text-xs text-[#64748B]">
                        {card.student?.admissionNumber}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-xs text-[#64748B]">
                      {Array.isArray(card.subjectsSnapshot) ? card.subjectsSnapshot.length : 0}{' '}
                      subject(s)
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-semibold text-[#172033]">
                        {Number(card.overallAverage).toFixed(1)}%
                      </span>{' '}
                      <Badge variant="navy">{card.overallGrade}</Badge>
                    </td>
                    <td className="px-6 py-4 text-xs text-[#64748B]">
                      {card.attendancePresent} / {card.attendanceTotal}
                    </td>
                    <td className="px-6 py-4">
                      <Badge
                        variant={card.promotionStatus === 'PROMOTED' ? 'success' : 'default'}
                      >
                        {card.promotionStatus}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleDownloadPdf(card.id, card.student?.admissionNumber ?? 'student')
                        }
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PDF
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Promote Class Modal */}
      <Modal
        open={promoteOpen}
        onClose={() => setPromoteOpen(false)}
        title="Promote Students to Next Academic Year"
        description="Marks source enrolments as PROMOTED and creates active enrolments in the target academic year."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            promoteMut.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Target Academic Year *"
            value={promoteForm.targetAcademicYearId}
            onChange={(e) =>
              setPromoteForm({ ...promoteForm, targetAcademicYearId: e.target.value })
            }
            required
          >
            <option value="">Select next academic year</option>
            {(yearsQuery.data ?? [])
              .filter((y) => y.id !== academicYearId)
              .map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
          </Select>
          <Select
            label="Target Campus *"
            value={promoteForm.targetCampusId}
            onChange={(e) => setPromoteForm({ ...promoteForm, targetCampusId: e.target.value })}
            required
          >
            {(activeInst?.campuses ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            label="Target Grade Level *"
            value={promoteForm.targetGradeLevelId}
            onChange={(e) =>
              setPromoteForm({ ...promoteForm, targetGradeLevelId: e.target.value })
            }
            required
          >
            {allGrades.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPromoteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="teal" isLoading={promoteMut.isPending}>
              Promote {(cardsQuery.data ?? []).length} Student(s)
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
