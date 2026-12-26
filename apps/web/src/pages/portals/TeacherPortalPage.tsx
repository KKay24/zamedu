import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  Megaphone,
  Users,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  LoadingState,
} from '@/components/ui/primitives';

export function TeacherPortalPage() {
  const { api, user } = useAuth();

  const overviewQuery = useQuery({
    queryKey: ['teacher-portal-overview'],
    queryFn: () => api.getTeacherPortalOverview(),
  });

  const data = overviewQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">Teacher Portal</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Assigned classes, allocated subjects, student rosters, weekly teaching timetable, and
            quick academic actions.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/attendance">
            <Button variant="teal" size="sm">
              <CalendarCheck2 className="h-4 w-4" />
              Take Attendance
            </Button>
          </Link>
          <Link to="/exams-grading">
            <Button variant="primary" size="sm">
              <Award className="h-4 w-4" />
              Enter Marks & Comments
            </Button>
          </Link>
        </div>
      </div>

      {overviewQuery.isLoading ? (
        <LoadingState label="Loading teacher workspace..." />
      ) : !data || !data.staffProfile ? (
        <Card className="p-8">
          <EmptyState
            icon={Users}
            title="No Teacher / Staff Profile linked to this account"
            description={`Signed in as ${user?.email}. Sign in with a Teacher account (e.g. demo teacher k.mwila@lusakaheritage.edu.zm) or link a StaffProfile to view assigned classes and teaching timetable.`}
          />
        </Card>
      ) : (
        <>
          {/* Summary Stats */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <span className="text-xs font-medium text-[#64748B]">Faculty Profile</span>
              <p className="mt-2 text-lg font-bold text-[#172033]">
                {data.staffProfile.firstName} {data.staffProfile.lastName}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {data.staffProfile.employeeNumber} ·{' '}
                {data.staffProfile.department ?? data.staffProfile.staffType}
              </p>
            </Card>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Subject Allocations</span>
                <BookOpen className="h-4 w-4 text-[#173B65]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#172033]">{data.allocations.length}</p>
              <p className="mt-0.5 text-xs text-[#64748B]">Active class-subject assignments</p>
            </Card>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Weekly Lessons</span>
                <CalendarClock className="h-4 w-4 text-[#0D9488]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#172033]">{data.timetableSlots.length}</p>
              <p className="mt-0.5 text-xs text-[#64748B]">Scheduled timetable slots</p>
            </Card>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Assigned Students</span>
                <Users className="h-4 w-4 text-[#2563EB]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#172033]">
                {data.assignedStudents.reduce((acc, g) => acc + g.students.length, 0)}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Across {data.assignedStudents.length} class(es)
              </p>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Teaching Timetable */}
            <Card>
              <CardHeader
                title="My Teaching Timetable"
                description="Conflict-verified weekly class schedule"
              />
              <div className="p-6">
                {data.timetableSlots.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No timetable slots assigned yet.</p>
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
                            {slot.classSubject?.subject?.name ?? 'Subject'} ·{' '}
                            {slot.classSubject?.classGroup?.name ?? 'Class'}
                          </p>
                        </div>
                        <Badge variant="default">{slot.room ?? 'Room TBA'}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            {/* Subject Allocations & Recent Assessments */}
            <Card>
              <CardHeader
                title="Allocated Classes & Assessments"
                description="Subjects you teach and active gradebooks"
              />
              <div className="space-y-4 p-6">
                {data.allocations.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No subject allocations assigned.</p>
                ) : (
                  <div className="space-y-2">
                    {data.allocations.map((alloc) => (
                      <div
                        key={alloc.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-[#172033]">
                            {alloc.subject?.name} ({alloc.subject?.code})
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {alloc.classGroup?.name} · {alloc.periodsPerWeek} periods/week
                          </p>
                        </div>
                        <Badge variant="info">{alloc.periodsPerWeek} periods/wk</Badge>
                      </div>
                    ))}
                  </div>
                )}

                {data.recentAssessments.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                      Recent Class Assessments
                    </h4>
                    <div className="space-y-2">
                      {data.recentAssessments.map((asmt) => (
                        <div
                          key={asmt.id}
                          className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[#172033]">{asmt.name}</p>
                            <p className="text-[#64748B]">
                              {asmt.subject?.name} · {asmt.classGroup?.name}
                            </p>
                          </div>
                          <Badge
                            variant={
                              asmt.status === 'PUBLISHED'
                                ? 'success'
                                : asmt.status === 'DRAFT'
                                  ? 'default'
                                  : 'warning'
                            }
                          >
                            {asmt.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Student Rosters & Announcements */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Enrolled Student Rosters"
                description="Students enrolled in your assigned classes"
              />
              <div className="space-y-4 p-6">
                {data.assignedStudents.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No enrolled students found.</p>
                ) : (
                  data.assignedStudents.map((group) => (
                    <div key={group.classGroupId}>
                      <h4 className="mb-2 text-sm font-semibold text-[#173B65]">
                        {group.classGroupName} ({group.students.length} students)
                      </h4>
                      <div className="overflow-x-auto rounded-lg border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs text-[#64748B]">
                            <tr>
                              <th className="px-3 py-2">Admission No.</th>
                              <th className="px-3 py-2">Student Name</th>
                              <th className="px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {group.students.map((st) => (
                              <tr key={st.id}>
                                <td className="px-3 py-2 font-mono text-xs text-[#173B65]">
                                  {st.admissionNumber}
                                </td>
                                <td className="px-3 py-2 font-medium text-[#172033]">
                                  {st.firstName} {st.lastName}
                                </td>
                                <td className="px-3 py-2">
                                  <Badge variant="success">{st.status}</Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="Staff & Teacher Notices" description="School announcements" />
              <div className="space-y-3 p-6">
                {data.announcements.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No active announcements.</p>
                ) : (
                  data.announcements.map((a) => (
                    <div key={a.id} className="rounded-lg border border-slate-200 p-3">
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
