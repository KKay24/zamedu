import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpenCheck, Plus, Trash2 } from 'lucide-react';
import { EnrollmentStatus } from '@zamedu/types';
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

export function EnrolmentConsolePage() {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');
  const [enrolOpen, setEnrolOpen] = useState(false);
  const [offeringOpen, setOfferingOpen] = useState(false);
  const [courseModalEnrollId, setCourseModalEnrollId] = useState<string | null>(null);
  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [enrolForm, setEnrolForm] = useState({
    studentId: '',
    academicYearId: '',
    termId: '',
    campusId: '',
    gradeLevelId: '',
    programId: '',
    classGroupId: '',
    studyMode: 'FULL_TIME',
  });

  const [offeringForm, setOfferingForm] = useState({
    courseId: '',
    academicYearId: '',
    termId: '',
    campusId: '',
    capacity: '60',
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
  const studentsQuery = useQuery({
    queryKey: ['students-picker', selectedInstitutionId],
    queryFn: () => api.listStudents({ institutionId: selectedInstitutionId, limit: 100 }),
    enabled: Boolean(selectedInstitutionId),
  });
  const enrollmentsQuery = useQuery({
    queryKey: ['enrollments', selectedInstitutionId],
    queryFn: () => api.listEnrollments({ institutionId: selectedInstitutionId || undefined }),
    enabled: Boolean(selectedInstitutionId),
  });
  const offeringsQuery = useQuery({
    queryKey: ['course-offerings', selectedInstitutionId],
    queryFn: () => api.listCourseOfferings({ institutionId: selectedInstitutionId || undefined }),
    enabled: Boolean(selectedInstitutionId),
  });

  const allGrades = (levelsQuery.data ?? []).flatMap((l) => l.gradeLevels ?? []);
  const allCourses = (programsQuery.data ?? []).flatMap((p) =>
    (p.courses ?? []).map((c) => ({ ...c, programName: p.name })),
  );
  const selectedYear = (yearsQuery.data ?? []).find((y) => y.id === enrolForm.academicYearId);
  const offeringYear = (yearsQuery.data ?? []).find((y) => y.id === offeringForm.academicYearId);

  const enrolMut = useMutation({
    mutationFn: () =>
      api.createAcademicEnrollment({
        studentId: enrolForm.studentId,
        academicYearId: enrolForm.academicYearId,
        termId: enrolForm.termId || undefined,
        campusId: enrolForm.campusId || activeInst?.campuses?.[0]?.id,
        gradeLevelId: enrolForm.gradeLevelId,
        programId: enrolForm.programId || undefined,
        classGroupId: enrolForm.classGroupId || undefined,
        studyMode: enrolForm.studyMode || undefined,
        status: EnrollmentStatus.ACTIVE,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['enrollments'] });
      setEnrolOpen(false);
      setBanner({ type: 'success', msg: 'Academic enrolment created.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const offeringMut = useMutation({
    mutationFn: () =>
      api.createCourseOffering({
        institutionId: selectedInstitutionId,
        courseId: offeringForm.courseId,
        academicYearId: offeringForm.academicYearId,
        termId: offeringForm.termId || undefined,
        campusId: offeringForm.campusId || undefined,
        capacity: Number(offeringForm.capacity) || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['course-offerings'] });
      setOfferingOpen(false);
      setBanner({ type: 'success', msg: 'Course offering created for semester registration.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const registerCourseMut = useMutation({
    mutationFn: () =>
      api.registerCourse(courseModalEnrollId!, { courseOfferingId: selectedOfferingId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['enrollments'] });
      setSelectedOfferingId('');
      setBanner({ type: 'success', msg: 'Student registered for course module.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const dropCourseMut = useMutation({
    mutationFn: (p: { enrollmentId: string; regId: string }) =>
      api.dropCourse(p.enrollmentId, p.regId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['enrollments'] });
      setBanner({ type: 'success', msg: 'Course marked as dropped (history preserved).' });
    },
  });

  const rows = enrollmentsQuery.data ?? [];
  const activeEnroll = rows.find((e) => e.id === courseModalEnrollId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Academic & Semester Enrolment
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Manage annual class placements, tertiary semester enrolments, course offerings, and
            module registrations independently from admissions and student registration.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-56">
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
          {allCourses.length > 0 && (
            <Button
              variant="outline"
              onClick={() => {
                setOfferingForm((f) => ({
                  ...f,
                  courseId: allCourses[0]?.id ?? '',
                  academicYearId: yearsQuery.data?.[0]?.id ?? '',
                  campusId: activeInst?.campuses?.[0]?.id ?? '',
                }));
                setOfferingOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Course Offering
            </Button>
          )}
          <Button
            onClick={() => {
              setEnrolForm((f) => ({
                ...f,
                academicYearId: yearsQuery.data?.[0]?.id ?? '',
                campusId: activeInst?.campuses?.[0]?.id ?? '',
                gradeLevelId: allGrades[0]?.id ?? '',
              }));
              setEnrolOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Enrol Student
          </Button>
        </div>
      </div>

      {banner && <Alert variant={banner.type}>{banner.msg}</Alert>}

      {enrollmentsQuery.isLoading ? (
        <LoadingState label="Loading academic enrolments..." />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={BookOpenCheck}
          title="No enrolments yet"
          description="Create an annual or semester enrolment for registered students."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                <tr>
                  <th className="px-6 py-3 font-medium">Student</th>
                  <th className="px-6 py-3 font-medium">Academic Period</th>
                  <th className="px-6 py-3 font-medium">Placement</th>
                  <th className="px-6 py-3 font-medium">Courses</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((e: any) => (
                  <tr key={e.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-[#172033]">
                        {e.student ? `${e.student.firstName} ${e.student.lastName}` : 'Student'}
                      </p>
                      <p className="font-mono text-xs text-[#64748B]">
                        {e.student?.admissionNumber}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-xs">
                      {e.academicYear?.name}
                      {e.term ? <div className="text-[#64748B]">{e.term.name}</div> : <div className="text-[#64748B]">Annual</div>}
                    </td>
                    <td className="px-6 py-4 text-xs">
                      {e.program?.name ?? e.gradeLevel?.name}
                      <div className="text-[#64748B]">{e.classGroup?.name ?? e.campus?.name}</div>
                    </td>
                    <td className="px-6 py-4 text-xs">
                      {(e.courseRegistrations ?? []).filter((c: any) => c.status !== 'DROPPED').length} active
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant={e.status === EnrollmentStatus.ACTIVE ? 'success' : 'default'}>
                        {e.status}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      <Button size="sm" variant="outline" onClick={() => setCourseModalEnrollId(e.id)}>
                        Courses / Modules
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Enrol Student Modal */}
      <Modal open={enrolOpen} onClose={() => setEnrolOpen(false)} title="Create Academic / Semester Enrolment">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            enrolMut.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Registered Student *"
            value={enrolForm.studentId}
            onChange={(e) => setEnrolForm({ ...enrolForm, studentId: e.target.value })}
            required
          >
            <option value="">Choose student...</option>
            {(studentsQuery.data?.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.firstName} {s.lastName} ({s.admissionNumber})
              </option>
            ))}
          </Select>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Academic Year *"
              value={enrolForm.academicYearId}
              onChange={(e) => setEnrolForm({ ...enrolForm, academicYearId: e.target.value, termId: '' })}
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
              label="Semester / Term (Optional)"
              value={enrolForm.termId}
              onChange={(e) => setEnrolForm({ ...enrolForm, termId: e.target.value })}
            >
              <option value="">Annual Enrolment</option>
              {selectedYear?.terms?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
            <Select
              label="Grade / Year Level *"
              value={enrolForm.gradeLevelId}
              onChange={(e) => setEnrolForm({ ...enrolForm, gradeLevelId: e.target.value })}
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
              value={enrolForm.classGroupId}
              onChange={(e) => setEnrolForm({ ...enrolForm, classGroupId: e.target.value })}
            >
              <option value="">None</option>
              {(classesQuery.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          {(programsQuery.data?.length ?? 0) > 0 && (
            <Select
              label="Programme (Tertiary)"
              value={enrolForm.programId}
              onChange={(e) => setEnrolForm({ ...enrolForm, programId: e.target.value })}
            >
              <option value="">None</option>
              {programsQuery.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEnrolOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={enrolMut.isPending}>
              Create Enrolment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Course Offering Modal */}
      <Modal open={offeringOpen} onClose={() => setOfferingOpen(false)} title="Create Semester Course Offering">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            offeringMut.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Course / Module *"
            value={offeringForm.courseId}
            onChange={(e) => setOfferingForm({ ...offeringForm, courseId: e.target.value })}
            required
          >
            {allCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name} ({c.programName})
              </option>
            ))}
          </Select>
          <Select
            label="Academic Year *"
            value={offeringForm.academicYearId}
            onChange={(e) => setOfferingForm({ ...offeringForm, academicYearId: e.target.value, termId: '' })}
            required
          >
            {(yearsQuery.data ?? []).map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </Select>
          {(offeringYear?.terms?.length ?? 0) > 0 && (
            <Select
              label="Semester / Term"
              value={offeringForm.termId}
              onChange={(e) => setOfferingForm({ ...offeringForm, termId: e.target.value })}
            >
              <option value="">All terms</option>
              {offeringYear?.terms?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOfferingOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={offeringMut.isPending}>
              Create Offering
            </Button>
          </div>
        </form>
      </Modal>

      {/* Course Registration Modal */}
      <Modal
        open={Boolean(courseModalEnrollId)}
        onClose={() => setCourseModalEnrollId(null)}
        title="Course / Module Registration"
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <div className="flex-1">
              <Select
                label="Add Course Offering"
                value={selectedOfferingId}
                onChange={(e) => setSelectedOfferingId(e.target.value)}
              >
                <option value="">Select course...</option>
                {(offeringsQuery.data ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.course?.code} — {o.course?.name} ({o.term?.name ?? o.academicYear?.name})
                  </option>
                ))}
              </Select>
            </div>
            <Button
              size="sm"
              className="mt-6"
              disabled={!selectedOfferingId}
              onClick={() => registerCourseMut.mutate()}
              isLoading={registerCourseMut.isPending}
            >
              Register
            </Button>
          </div>
          <div className="space-y-2 text-xs">
            {((activeEnroll as any)?.courseRegistrations ?? []).length === 0 ? (
              <p className="text-[#64748B]">No courses registered for this enrolment yet.</p>
            ) : (
              ((activeEnroll as any)?.courseRegistrations ?? []).map((cr: any) => (
                <div
                  key={cr.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2"
                >
                  <div>
                    <p className="font-semibold text-[#172033]">
                      {cr.courseOffering?.course?.code} — {cr.courseOffering?.course?.name}
                    </p>
                    <p className="text-[#64748B]">
                      {cr.creditValue} credits · {cr.status}
                    </p>
                  </div>
                  {cr.status !== 'DROPPED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => dropCourseMut.mutate({ enrollmentId: courseModalEnrollId!, regId: cr.id })}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      Drop
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
