import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Banknote,
  CalendarCheck2,
  Download,
  FileText,
  GraduationCap,
  Megaphone,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { formatCurrency } from '@zamedu/utils';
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
} from '@/components/ui/primitives';

export function ParentPortalPage() {
  const { api, user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [messageForm, setMessageForm] = useState({ subject: '', body: '' });

  const linkedStudentsQuery = useQuery({
    queryKey: ['parent-linked-students'],
    queryFn: () => api.getParentLinkedStudents(),
  });

  const linkedStudents = linkedStudentsQuery.data ?? [];

  useEffect(() => {
    if (!selectedStudentId && linkedStudents.length > 0) {
      setSelectedStudentId(linkedStudents[0].studentId);
    }
  }, [linkedStudents, selectedStudentId]);

  const overviewQuery = useQuery({
    queryKey: ['parent-student-overview', selectedStudentId],
    queryFn: () => api.getParentStudentOverview(selectedStudentId),
    enabled: Boolean(selectedStudentId),
  });

  const messagesQuery = useQuery({
    queryKey: ['parent-messages'],
    queryFn: () => api.listParentMessages(),
  });

  const sendMessageMutation = useMutation({
    mutationFn: () =>
      api.sendParentMessage({
        studentId: selectedStudentId || undefined,
        subject: messageForm.subject.trim(),
        body: messageForm.body.trim(),
      }),
    onSuccess: () => {
      setMessageForm({ subject: '', body: '' });
      queryClient.invalidateQueries({ queryKey: ['parent-messages'] });
      setNotice({
        type: 'success',
        msg: 'Message sent to school administration. Authorised staff have been notified.',
      });
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Unable to send message',
      });
    },
  });

  async function handleDownloadReportCard(reportCardId: string, label: string) {
    if (!selectedStudentId) return;
    setDownloadingId(reportCardId);
    setNotice(null);
    try {
      const blob = await api.downloadParentReportCardPdf(selectedStudentId, reportCardId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ZAMEDU-ReportCard-${label}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setNotice({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Failed to download report card PDF',
      });
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDownloadReceipt(paymentId: string, receiptNumber: string) {
    if (!selectedStudentId) return;
    setDownloadingId(paymentId);
    setNotice(null);
    try {
      const blob = await api.downloadParentReceiptPdf(selectedStudentId, paymentId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ZAMEDU-Receipt-${receiptNumber}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setNotice({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Failed to download receipt PDF',
      });
    } finally {
      setDownloadingId(null);
    }
  }

  const overview = overviewQuery.data;
  const messages = messagesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
              Parent & Guardian Portal
            </h1>
            <Badge variant="success">
              <ShieldCheck className="mr-1 h-3 w-3" />
              Guardian-Verified · Unlimited Account
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#64748B]">
            Welcome, {user?.firstName} {user?.lastName}. View your linked children&apos;s
            attendance, published exam results, report cards, fee balances, and school notices.
          </p>
        </div>

        {linkedStudents.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="child-select" className="text-xs font-medium text-[#64748B]">
              Linked Child:
            </label>
            <select
              id="child-select"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-[#173B65]"
            >
              {linkedStudents.map((s) => (
                <option key={s.studentId} value={s.studentId}>
                  {s.firstName} {s.lastName} ({s.admissionNumber}) — {s.relationship}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {notice && (
        <Alert variant={notice.type === 'success' ? 'success' : 'error'}>
          <div className="flex items-center justify-between gap-2">
            <span>{notice.msg}</span>
            <button
              type="button"
              className="text-xs font-semibold underline"
              onClick={() => setNotice(null)}
            >
              Dismiss
            </button>
          </div>
        </Alert>
      )}

      {linkedStudentsQuery.isLoading ? (
        <LoadingState label="Verifying guardian links..." />
      ) : linkedStudents.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={GraduationCap}
            title="No linked students found for this account"
            description="Sign in with a Guardian account linked to a student (for example, demo Parent grace.banda@example.zm) to inspect attendance, exam results, report cards, and fee receipts."
          />
        </Card>
      ) : overviewQuery.isLoading || !overview ? (
        <LoadingState label="Loading student overview..." />
      ) : (
        <>
          {/* KPI Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Student</span>
                <GraduationCap className="h-4 w-4 text-[#173B65]" />
              </div>
              <p className="mt-2 text-lg font-bold text-[#172033]">
                {overview.student.firstName} {overview.student.lastName}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {overview.student.admissionNumber} · {overview.student.currentGrade ?? 'Enrolled'}{' '}
                {overview.student.currentClass ? `(${overview.student.currentClass})` : ''}
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Attendance Rate</span>
                <CalendarCheck2 className="h-4 w-4 text-[#0D9488]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#172033]">
                {overview.attendanceSummary.attendanceRate}%
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {overview.attendanceSummary.present} present · {overview.attendanceSummary.late}{' '}
                late · {overview.attendanceSummary.absent} absent
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Published Results</span>
                <Award className="h-4 w-4 text-[#2563EB]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#172033]">
                {overview.publishedResults.length}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {overview.reportCards.length} report card(s) available
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Outstanding Fee Balance</span>
                <Banknote className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#172033]">
                {formatCurrency(
                  Number(overview.financeSummary.outstandingBalance),
                  overview.financeSummary.currency,
                )}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Paid:{' '}
                {formatCurrency(
                  Number(overview.financeSummary.totalPaid),
                  overview.financeSummary.currency,
                )}{' '}
                of{' '}
                {formatCurrency(
                  Number(overview.financeSummary.totalInvoiced),
                  overview.financeSummary.currency,
                )}
              </p>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Published Exam Results & Report Cards */}
            <Card>
              <CardHeader
                title="Examination Results & Report Cards"
                description="Only verified and published academic results are displayed."
              />
              <div className="space-y-5 p-6">
                {overview.reportCards.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                      Downloadable Report Cards (PDF)
                    </h4>
                    {overview.reportCards.map((rc) => (
                      <div
                        key={rc.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#172033]">
                            {rc.academicYear?.name ?? 'Academic Year'} — {rc.term?.name ?? 'Term'}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            Average: {rc.overallAverage}% · Grade: {rc.overallGrade ?? '—'}
                            {rc.classRank ? ` · Rank ${rc.classRank}/${rc.totalStudents}` : ''}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="teal"
                          isLoading={downloadingId === rc.id}
                          onClick={() =>
                            handleDownloadReportCard(rc.id, overview.student.admissionNumber)
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    Subject Assessment Marks
                  </h4>
                  {overview.publishedResults.length === 0 ? (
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
                          {overview.publishedResults.map((r) => (
                            <tr key={r.id}>
                              <td className="py-2.5 pr-3 font-medium text-[#172033]">
                                {r.subjectName}
                              </td>
                              <td className="py-2.5 pr-3 text-xs text-[#64748B]">
                                {r.assessmentName} ({r.termName})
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
              </div>
            </Card>

            {/* School Fees, Invoices & Receipts */}
            <Card>
              <CardHeader
                title="Fee Invoices & Payment Receipts"
                description="Real-time ledger balances and verifiable payment receipts."
              />
              <div className="space-y-5 p-6">
                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    Invoices
                  </h4>
                  {overview.invoices.length === 0 ? (
                    <p className="text-sm text-[#64748B]">No fee invoices issued yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {overview.invoices.map((inv) => (
                        <div
                          key={inv.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm"
                        >
                          <div>
                            <p className="font-semibold text-[#172033]">{inv.invoiceNumber}</p>
                            <p className="text-xs text-[#64748B]">
                              Total: {formatCurrency(Number(inv.totalAmount), inv.currency)} · Paid:{' '}
                              {formatCurrency(Number(inv.paidAmount), inv.currency)}
                            </p>
                          </div>
                          <div className="text-right">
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
                            <p className="mt-1 text-xs font-semibold text-[#172033]">
                              Bal: {formatCurrency(Number(inv.balance), inv.currency)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    Payment History & PDF Receipts
                  </h4>
                  {overview.payments.length === 0 ? (
                    <p className="text-sm text-[#64748B]">No payments recorded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {overview.payments.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm"
                        >
                          <div>
                            <p className="font-semibold text-[#172033]">
                              {p.receiptNumber} · {formatCurrency(Number(p.amount), p.currency)}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {p.providerName} · {p.settlementStatus}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            isLoading={downloadingId === p.id}
                            onClick={() => handleDownloadReceipt(p.id, p.receiptNumber)}
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Receipt
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </div>

          {/* Attendance Log + Announcements + School Communication */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader title="Recent Attendance" description="Latest daily & class registers" />
              <div className="p-6">
                {overview.recentAttendance.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No attendance records logged yet.</p>
                ) : (
                  <div className="space-y-2">
                    {overview.recentAttendance.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-[#172033]">
                            {new Date(a.sessionDate).toLocaleDateString()}
                          </p>
                          <p className="text-[#64748B]">{a.sessionType}</p>
                        </div>
                        <Badge
                          variant={
                            a.status === 'PRESENT'
                              ? 'success'
                              : a.status === 'LATE'
                                ? 'warning'
                                : a.status === 'ABSENT'
                                  ? 'danger'
                                  : 'info'
                          }
                        >
                          {a.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader
                title="School Announcements"
                description="Notices for parents & entire school"
              />
              <div className="space-y-3 p-6">
                {overview.announcements.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No school announcements at this time.</p>
                ) : (
                  overview.announcements.map((a) => (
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

            <Card>
              <CardHeader
                title="Message School Administration"
                description="Audited parent-to-school communication channel"
              />
              <div className="space-y-4 p-6">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMessageMutation.mutate();
                  }}
                  className="space-y-3"
                >
                  <Input
                    label="Subject"
                    value={messageForm.subject}
                    onChange={(e) => setMessageForm((f) => ({ ...f, subject: e.target.value }))}
                    placeholder="e.g. Medical note / Fee query"
                    required
                  />
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#172033]">Message</label>
                    <textarea
                      rows={3}
                      required
                      value={messageForm.body}
                      onChange={(e) => setMessageForm((f) => ({ ...f, body: e.target.value }))}
                      placeholder="Write to the class teacher or school office..."
                      className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full"
                    isLoading={sendMessageMutation.isPending}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send to School Office
                  </Button>
                </form>

                {messages.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#64748B]">
                      <MessageSquare className="h-3.5 w-3.5" />
                      Recent Sent Messages
                    </h4>
                    <div className="space-y-2">
                      {messages.slice(0, 4).map((m) => (
                        <div key={m.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                          <p className="font-semibold text-[#172033]">{m.subject}</p>
                          <p className="mt-0.5 text-[#64748B]">{m.body}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
