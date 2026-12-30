import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  Banknote,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  ClipboardList,
  Download,
  GraduationCap,
  Library,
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
import { libraryApi } from '@/pages/library/library-api';

type StudentSection =
  | 'dashboard'
  | 'academics'
  | 'assignments'
  | 'timetable'
  | 'attendance'
  | 'results'
  | 'finance';

const DAY_ORDER = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

export function StudentPortalPage() {
  const { api, user, activeTenantId } = useAuth();
  const [searchParams] = useSearchParams();
  const rawSection = (searchParams.get('section') || 'dashboard').toLowerCase();
  const section: StudentSection = (
    ['dashboard', 'academics', 'assignments', 'timetable', 'attendance', 'results', 'finance'].includes(
      rawSection,
    )
      ? rawSection
      : 'dashboard'
  ) as StudentSection;

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeMembership =
    user?.memberships.find((m) => m.tenantId === activeTenantId) ?? user?.memberships[0] ?? null;
  const isTertiary = isTertiaryInstitutionType(activeMembership?.institutionType);

  const overviewQuery = useQuery({
    queryKey: ['student-portal-overview', activeTenantId],
    queryFn: () => api.getStudentPortalOverview(),
    retry: false,
  });

  const readingListsQuery = useQuery({
    queryKey: ['student-reading-lists', activeTenantId],
    queryFn: () => libraryApi.listReadingLists(),
    enabled: section === 'academics' || section === 'assignments' || section === 'dashboard',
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
  const readingLists = readingListsQuery.data ?? [];

  const sectionMeta: Record<StudentSection, { title: string; subtitle: string }> = {
    dashboard: {
      title: 'Student Dashboard',
      subtitle: 'Overview of your classes, attendance, results, library assignments, and fee balance.',
    },
    academics: {
      title: 'My Academics',
      subtitle: isTertiary
        ? 'Your enrolled programme, active curricula, syllabi, and assigned reading materials.'
        : 'Your current grade, class, subjects, and curriculum learning resources.',
    },
    assignments: {
      title: 'Assignments & Homework',
      subtitle: 'Reading lists and coursework assigned by your teachers and lecturers.',
    },
    timetable: {
      title: 'Timetable & Calendar',
      subtitle: 'Your weekly scheduled classes, lectures, rooms, and upcoming notices.',
    },
    attendance: {
      title: 'Attendance',
      subtitle: 'Your attendance rate, status breakdown, and recent class session history.',
    },
    results: {
      title: 'Examinations & Results',
      subtitle: 'Published assessment marks, grades, teacher comments, and downloadable PDF report cards.',
    },
    finance: {
      title: 'Fees & Finance',
      subtitle: 'Your tuition invoices, payments made, due dates, and current balance.',
    },
  };

  const orderedSlots = [...(data?.timetableSlots ?? [])].sort((a, b) => {
    const da = DAY_ORDER.indexOf(a.dayOfWeek);
    const db = DAY_ORDER.indexOf(b.dayOfWeek);
    if (da !== db) return da - db;
    return a.startTime.localeCompare(b.startTime);
  });

  const feeSummary = data?.feeSummary ?? {
    currency: 'ZMW',
    totalBilled: 0,
    totalPaid: 0,
    outstandingBalance: 0,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
              {sectionMeta[section].title}
            </h1>
            {isTertiary && <Badge variant="info">Tertiary</Badge>}
          </div>
          <p className="mt-1 text-sm text-[#64748B]">{sectionMeta[section].subtitle}</p>
        </div>
        <Link
          to="/library"
          className="inline-flex items-center gap-2 rounded-lg bg-[#173B65] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1e4a7d]"
        >
          <Library className="h-4 w-4" />
          Open E-Library
        </Link>
      </div>

      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {overviewQuery.isLoading ? (
        <LoadingState label="Loading your student workspace..." />
      ) : overviewQuery.isError || !data ? (
        <Card className="p-8">
          <EmptyState
            icon={GraduationCap}
            title="No Student Record linked to this user account"
            description={`Signed in as ${user?.email}. Sign in with a Student account to access your personal academic portal.`}
          />
        </Card>
      ) : (
        <>
          {/* DASHBOARD */}
          {section === 'dashboard' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Profile</span>
                    <GraduationCap className="h-4 w-4 text-[#173B65]" />
                  </div>
                  <p className="mt-2 truncate text-base font-bold text-[#172033]">
                    {data.student.firstName} {data.student.lastName}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {data.student.admissionNumber}
                  </p>
                </Card>

                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Attendance</span>
                    <CalendarCheck2 className="h-4 w-4 text-[#0D9488]" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#172033]">
                    {data.attendanceSummary.attendanceRate}%
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {data.attendanceSummary.present}/{data.attendanceSummary.total} sessions
                  </p>
                </Card>

                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Weekly Classes</span>
                    <CalendarClock className="h-4 w-4 text-[#2563EB]" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#172033]">
                    {data.timetableSlots.length}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#64748B]">
                    {data.student.currentClass ?? data.student.currentGrade ?? 'Enrolled'}
                  </p>
                </Card>

                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Results</span>
                    <Award className="h-4 w-4 text-amber-600" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#172033]">
                    {data.publishedResults.length}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {data.reportCards.length} report card(s)
                  </p>
                </Card>

                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Fee Balance</span>
                    <Banknote className="h-4 w-4 text-rose-600" />
                  </div>
                  <p className="mt-2 text-xl font-bold text-[#172033]">
                    {feeSummary.currency} {feeSummary.outstandingBalance.toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    <Link to="/portal/student?section=finance" className="text-[#173B65] hover:underline">
                      View invoices →
                    </Link>
                  </p>
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader
                    title="Upcoming Schedule"
                    description="Quick look at your timetable"
                    action={
                      <Link to="/portal/student?section=timetable" className="text-xs font-semibold text-[#173B65] hover:underline">
                        Full timetable →
                      </Link>
                    }
                  />
                  <div className="space-y-2.5 p-6">
                    {orderedSlots.length === 0 ? (
                      <p className="text-sm text-[#64748B]">No timetable slots published yet.</p>
                    ) : (
                      orderedSlots.slice(0, 4).map((slot) => (
                        <div
                          key={slot.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-2.5"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <Badge variant="navy">{slot.dayOfWeek}</Badge>
                              <span className="text-sm font-semibold text-[#172033]">
                                {slot.startTime} – {slot.endTime}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[#64748B]">
                              {slot.classSubject?.subject?.name ?? 'Subject'}
                            </p>
                          </div>
                          <Badge variant="default">{slot.room ?? 'TBA'}</Badge>
                        </div>
                      ))
                    )}
                  </div>
                </Card>

                <Card>
                  <CardHeader title="Announcements" description="Latest notices from school" />
                  <div className="space-y-3 p-6">
                    {data.announcements.length === 0 ? (
                      <p className="text-sm text-[#64748B]">No student announcements at this time.</p>
                    ) : (
                      data.announcements.slice(0, 4).map((a) => (
                        <div key={a.id} className="rounded-lg border border-slate-200 p-3.5">
                          <div className="flex items-center gap-1.5 text-sm font-semibold text-[#172033]">
                            <Megaphone className="h-3.5 w-3.5 text-[#0D9488]" />
                            {a.title}
                          </div>
                          <p className="mt-1 line-clamp-3 text-xs text-[#64748B]">{a.body}</p>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              </div>
            </>
          )}

          {/* MY ACADEMICS */}
          {section === 'academics' && (
            <div className="space-y-6">
              <Card className="p-6">
                <div className="grid gap-4 sm:grid-cols-4">
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">Student Name</p>
                    <p className="mt-1 text-sm font-bold text-[#172033]">
                      {data.student.firstName} {data.student.lastName}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">Student Number</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-[#172033]">
                      {data.student.admissionNumber}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">Grade / Year</p>
                    <p className="mt-1 text-sm font-semibold text-[#172033]">
                      {data.student.currentGrade ?? '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">Class / Cohort</p>
                    <p className="mt-1 text-sm font-semibold text-[#172033]">
                      {data.student.currentClass ?? '—'}
                    </p>
                  </div>
                </div>
              </Card>

              <Card>
                <CardHeader
                  title="Active Curricula & Syllabi"
                  description="Approved learning areas and outcomes for your institution"
                />
                <div className="space-y-3 p-6">
                  {data.curricula.length === 0 ? (
                    <p className="text-sm text-[#64748B]">No curriculum resources published yet.</p>
                  ) : (
                    data.curricula.map((c) => (
                      <div key={c.id} className="rounded-lg border border-slate-200 p-4">
                        <div className="flex items-center justify-between gap-2">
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
            </div>
          )}

          {/* ASSIGNMENTS & HOMEWORK */}
          {section === 'assignments' && (
            <Card>
              <CardHeader
                title="Assigned Reading Lists & Coursework"
                description="Materials assigned to your class or programme by teachers and lecturers"
              />
              <div className="space-y-4 p-6">
                {readingListsQuery.isLoading ? (
                  <LoadingState label="Loading assigned reading lists..." />
                ) : readingLists.length === 0 ? (
                  <EmptyState
                    icon={ClipboardList}
                    title="No assignments or reading lists yet"
                    description="When your teacher or lecturer assigns a reading list in the E-Library, it will appear here with due dates."
                    action={
                      <Link
                        to="/library"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#173B65] px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Library className="h-4 w-4" />
                        Browse E-Library
                      </Link>
                    }
                  />
                ) : (
                  readingLists.map((list) => (
                    <div key={list.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#172033]">{list.title}</h3>
                          {list.description && (
                            <p className="mt-0.5 text-xs text-[#64748B]">{list.description}</p>
                          )}
                        </div>
                        <Link
                          to="/library"
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#173B65] hover:bg-slate-50"
                        >
                          Open in E-Library
                        </Link>
                      </div>
                      <div className="mt-3 space-y-2">
                        {list.items.map((item) => (
                          <div
                            key={item.resource.id}
                            className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                          >
                            <span className="font-medium text-[#172033]">
                              {item.resource.title} ({item.resource.format})
                            </span>
                            <Badge variant={item.isRequired ? 'warning' : 'default'}>
                              {item.isRequired ? 'Required' : 'Recommended'}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          )}

          {/* TIMETABLE & CALENDAR */}
          {section === 'timetable' && (
            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader title="Weekly Class Timetable" description="All scheduled sessions" />
                <div className="space-y-2.5 p-6">
                  {orderedSlots.length === 0 ? (
                    <p className="text-sm text-[#64748B]">No timetable slots published yet.</p>
                  ) : (
                    orderedSlots.map((slot) => (
                      <div
                        key={slot.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-4 py-3"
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
                    ))
                  )}
                </div>
              </Card>

              <Card>
                <CardHeader title="Notices & Key Dates" description="School announcements" />
                <div className="space-y-3 p-6">
                  {data.announcements.length === 0 ? (
                    <p className="text-sm text-[#64748B]">No announcements posted.</p>
                  ) : (
                    data.announcements.map((a) => (
                      <div key={a.id} className="rounded-lg border border-slate-200 p-3">
                        <p className="text-xs font-bold text-[#172033]">{a.title}</p>
                        <p className="mt-1 text-xs text-[#64748B]">{a.body}</p>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </div>
          )}

          {/* ATTENDANCE */}
          {section === 'attendance' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Card className="p-4">
                  <p className="text-xs text-[#64748B]">Attendance Rate</p>
                  <p className="mt-1 text-2xl font-bold text-[#0D9488]">
                    {data.attendanceSummary.attendanceRate}%
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[#64748B]">Total Sessions</p>
                  <p className="mt-1 text-2xl font-bold text-[#172033]">
                    {data.attendanceSummary.total}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[#64748B]">Present</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700">
                    {data.attendanceSummary.present}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[#64748B]">Late</p>
                  <p className="mt-1 text-2xl font-bold text-amber-600">
                    {data.attendanceSummary.late}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[#64748B]">Absent / Excused</p>
                  <p className="mt-1 text-2xl font-bold text-rose-600">
                    {data.attendanceSummary.absent} / {data.attendanceSummary.excused}
                  </p>
                </Card>
              </div>

              <Card>
                <CardHeader title="Recent Attendance History" description="Recorded sessions" />
                <div className="overflow-x-auto p-6">
                  {(data.recentAttendance?.length ?? 0) === 0 ? (
                    <p className="text-sm text-[#64748B]">No attendance sessions recorded yet.</p>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 text-xs uppercase text-[#64748B]">
                        <tr>
                          <th className="py-2 pr-4">Date</th>
                          <th className="py-2 pr-4">Subject / Session</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.recentAttendance!.map((rec) => (
                          <tr key={rec.id}>
                            <td className="py-2.5 pr-4 text-xs text-[#172033]">
                              {rec.date ? new Date(rec.date).toLocaleDateString() : '—'}
                            </td>
                            <td className="py-2.5 pr-4 text-xs text-[#172033]">
                              {rec.subjectName ?? 'Daily Roll Call'}
                            </td>
                            <td className="py-2.5 pr-4">
                              <Badge
                                variant={
                                  rec.status === 'PRESENT'
                                    ? 'success'
                                    : rec.status === 'LATE'
                                      ? 'warning'
                                      : rec.status === 'ABSENT'
                                        ? 'danger'
                                        : 'info'
                                }
                              >
                                {rec.status}
                              </Badge>
                            </td>
                            <td className="py-2.5 text-xs text-[#64748B]">
                              {rec.remarks ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </Card>
            </div>
          )}

          {/* EXAMINATIONS & RESULTS */}
          {section === 'results' && (
            <Card>
              <CardHeader
                title="Published Results & Report Cards"
                description="Official grades and downloadable PDF report cards"
              />
              <div className="space-y-6 p-6">
                {data.reportCards.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                      Download Report Card (PDF)
                    </h4>
                    {data.reportCards.map((rc) => (
                      <div
                        key={rc.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3"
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
                          Download PDF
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
                      <thead className="border-b border-slate-200 text-xs uppercase text-[#64748B]">
                        <tr>
                          <th className="py-2 pr-3">Subject</th>
                          <th className="py-2 pr-3">Assessment</th>
                          <th className="py-2 pr-3">Term</th>
                          <th className="py-2 pr-3">Score</th>
                          <th className="py-2 pr-3">Grade</th>
                          <th className="py-2">Comment</th>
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
                            <td className="py-2.5 pr-3 text-xs text-[#64748B]">{r.termName}</td>
                            <td className="py-2.5 pr-3 font-semibold">{r.percentage}%</td>
                            <td className="py-2.5 pr-3">
                              <Badge variant="navy">{r.grade ?? '—'}</Badge>
                            </td>
                            <td className="py-2.5 text-xs text-[#64748B]">
                              {r.teacherComment ?? r.remark ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </Card>
          )}

          {/* FEES & FINANCE */}
          {section === 'finance' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <Card className="p-5">
                  <p className="text-xs font-medium text-[#64748B]">Total Billed</p>
                  <p className="mt-1 text-2xl font-bold text-[#172033]">
                    {feeSummary.currency} {feeSummary.totalBilled.toLocaleString()}
                  </p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs font-medium text-[#64748B]">Total Paid</p>
                  <p className="mt-1 text-2xl font-bold text-[#0D9488]">
                    {feeSummary.currency} {feeSummary.totalPaid.toLocaleString()}
                  </p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs font-medium text-[#64748B]">Outstanding Balance</p>
                  <p className="mt-1 text-2xl font-bold text-rose-600">
                    {feeSummary.currency} {feeSummary.outstandingBalance.toLocaleString()}
                  </p>
                </Card>
              </div>

              <Card>
                <CardHeader title="My Fee Invoices" description="Statements issued to your student account" />
                <div className="overflow-x-auto p-6">
                  {(data.invoices?.length ?? 0) === 0 ? (
                    <EmptyState
                      icon={Banknote}
                      title="No invoices issued yet"
                      description="Your tuition invoices and fee statements will appear here once issued by the Bursar."
                    />
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 text-xs uppercase text-[#64748B]">
                        <tr>
                          <th className="py-2 pr-4">Invoice #</th>
                          <th className="py-2 pr-4">Description</th>
                          <th className="py-2 pr-4">Total</th>
                          <th className="py-2 pr-4">Paid</th>
                          <th className="py-2 pr-4">Balance</th>
                          <th className="py-2 pr-4">Due Date</th>
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.invoices!.map((inv) => (
                          <tr key={inv.id}>
                            <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-[#172033]">
                              {inv.invoiceNumber}
                            </td>
                            <td className="py-2.5 pr-4 text-xs text-[#64748B]">
                              {inv.notes ?? 'Tuition / School Fees'}
                            </td>
                            <td className="py-2.5 pr-4 text-xs font-medium">
                              {inv.currency} {Number(inv.totalAmount).toLocaleString()}
                            </td>
                            <td className="py-2.5 pr-4 text-xs text-[#0D9488]">
                              {inv.currency} {Number(inv.paidAmount).toLocaleString()}
                            </td>
                            <td className="py-2.5 pr-4 text-xs font-bold text-rose-600">
                              {inv.currency} {Number(inv.balance).toLocaleString()}
                            </td>
                            <td className="py-2.5 pr-4 text-xs text-[#64748B]">
                              {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : '—'}
                            </td>
                            <td className="py-2.5">
                              <Badge
                                variant={
                                  inv.status === 'PAID'
                                    ? 'success'
                                    : inv.status === 'PARTIALLY_PAID'
                                      ? 'warning'
                                      : 'info'
                                }
                              >
                                {inv.status}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
