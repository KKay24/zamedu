import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  Download,
  GraduationCap,
  Megaphone,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { isTertiaryInstitutionType } from '@/config/navigation/portal-navigation';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  LoadingState,
} from '@/components/ui/primitives';

export function StudentPortalPage() {
  const { api, user, activeTenantId } = useAuth();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeMembership =
    user?.memberships.find((m) => m.tenantId === activeTenantId) ?? user?.memberships[0] ?? null;
  const isTertiary = isTertiaryInstitutionType(activeMembership?.institutionType);

  const overviewQuery = useQuery({
    queryKey: ['student-portal-overview'],
    queryFn: () => api.getStudentPortalOverview(),
    retry: false,
  });

  async function handleDownloadReportCard(reportCardId: string, admissionNo: string) {
    setDownloadingId(reportCardId);
    setErrorMsg(null);
    try {
      const blob = await api.downloadStudentReportCardPdf(reportCardId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ZAMEDU-ReportCard-${admissionNo}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to download report card PDF');
    } finally {
      setDownloadingId(null);
    }
  }

  const data = overviewQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">Student Portal</h1>
          {isTertiary && <Badge variant="info">Tertiary — Courses & Semesters Enabled</Badge>}
        </div>
        <p className="mt-1 text-sm text-[#64748B]">
          Personal timetable, attendance record, published examination results, downloadable report
          cards, and {isTertiary ? 'semester course registration & learning resources.' : 'curriculum learning resources.'}
        </p>
      </div>

      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {overviewQuery.isLoading ? (
        <LoadingState label="Loading your student workspace..." />
      ) : overviewQuery.isError || !data ? (
        <Card className="p-8">
          <EmptyState
            icon={GraduationCap}
            title="No Student Record linked to this user account"
            description={`Signed in as ${user?.email}. Sign in with a Student account (e.g. demo student natasha.banda@student.lusakaheritage.edu.zm) to access your personal timetable, results, and report cards.`}
          />
        </Card>
      ) : (
        <>
          {/* Student Overview Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Student Profile</span>
                <GraduationCap className="h-4 w-4 text-[#173B65]" />
              </div>
              <p className="mt-2 text-lg font-bold text-[#172033]">
                {data.student.firstName} {data.student.lastName}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {data.student.admissionNumber} · {data.student.currentGrade ?? 'Enrolled'}{' '}
                {data.student.currentClass ? `(${data.student.currentClass})` : ''}
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Attendance Rate</span>
                <CalendarCheck2 className="h-4 w-4 text-[#0D9488]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#172033]">
                {data.attendanceSummary.attendanceRate}%
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {data.attendanceSummary.present} present · {data.attendanceSummary.late} late ·{' '}
                {data.attendanceSummary.absent} absent
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Weekly Classes</span>
                <CalendarClock className="h-4 w-4 text-[#2563EB]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#172033]">{data.timetableSlots.length}</p>
              <p className="mt-0.5 text-xs text-[#64748B]">{data.student.institutionName}</p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Published Results</span>
                <Award className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#172033]">
                {data.publishedResults.length}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {data.reportCards.length} report card(s) ready
              </p>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Timetable */}
            <Card>
              <CardHeader title="My Class Timetable" description="Weekly scheduled periods" />
              <div className="p-6">
                {data.timetableSlots.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No timetable slots published yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {data.timetableSlots.map((slot) => (
                      <div
                        key={slot.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge variant="navy">{slot.dayOfWeek}</Badge>
                            <span className="text-sm font-semibold text-[#172033]">
                              {slot.startTime} – {slot.endTime}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#64748B]">
                            {slot.classSubject?.subject?.name ?? 'Subject'}
                            {slot.classSubject?.teacher
                              ? ` · ${slot.classSubject.teacher.firstName} ${slot.classSubject.teacher.lastName}`
                              : ''}
                          </p>
                        </div>
                        <Badge variant="default">{slot.room ?? 'Room TBA'}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            {/* Results & Report Cards */}
            <Card>
              <CardHeader
                title="Examination Results & Report Cards"
                description="Published academic performance and printable report cards"
              />
              <div className="space-y-5 p-6">
                {data.reportCards.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                      Download Report Card (PDF)
                    </h4>
                    {data.reportCards.map((rc) => (
                      <div
                        key={rc.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#172033]">
                            {rc.academicYear?.name} — {rc.term?.name}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            Average: {rc.overallAverage}% · Grade: {rc.overallGrade ?? '—'}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="teal"
                          isLoading={downloadingId === rc.id}
                          onClick={() =>
                            handleDownloadReportCard(rc.id, data.student.admissionNumber)
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {data.publishedResults.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No published examination results yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 text-xs text-[#64748B]">
                        <tr>
                          <th className="py-2 pr-3">Subject</th>
                          <th className="py-2 pr-3">Assessment</th>
                          <th className="py-2 pr-3">Score</th>
                          <th className="py-2">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.publishedResults.map((r) => (
                          <tr key={r.id}>
                            <td className="py-2.5 pr-3 font-medium text-[#172033]">
                              {r.subjectName}
                            </td>
                            <td className="py-2.5 pr-3 text-xs text-[#64748B]">
                              {r.assessmentName}
                            </td>
                            <td className="py-2.5 pr-3 font-semibold">{r.percentage}%</td>
                            <td className="py-2.5">
                              <Badge variant="navy">{r.grade ?? '—'}</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Learning Resources & Announcements */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Curriculum & Learning Resources"
                description="Active syllabi and learning outcomes for your institution"
              />
              <div className="space-y-3 p-6">
                {data.curricula.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No curriculum resources published yet.</p>
                ) : (
                  data.curricula.map((c) => (
                    <div key={c.id} className="rounded-lg border border-slate-200 p-3.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm font-semibold text-[#172033]">
                          <BookOpen className="h-4 w-4 text-[#173B65]" />
                          {c.name}
                        </div>
                        <Badge variant="default">{c.code}</Badge>
                      </div>
                      {c.description && (
                        <p className="mt-1 text-xs text-[#64748B]">{c.description}</p>
                      )}
                      {c.versions && c.versions.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {c.versions.map((v) => (
                            <Badge key={v.id} variant="info">
                              {v.versionLabel}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="Student Announcements" description="Latest notices from school" />
              <div className="space-y-3 p-6">
                {data.announcements.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No student announcements at this time.</p>
                ) : (
                  data.announcements.map((a) => (
                    <div key={a.id} className="rounded-lg border border-slate-200 p-3.5">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-[#172033]">
                        <Megaphone className="h-3.5 w-3.5 text-[#0D9488]" />
                        {a.title}
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">{a.body}</p>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
