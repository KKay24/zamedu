import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  Banknote,
  Download,
  FileSpreadsheet,
  Percent,
  Plus,
  Receipt,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DiscountType,
  FeeFrequency,
  InvoiceStatus,
  PaymentMethod,
  PERMISSIONS,
  SettlementStatus,
  type InvoiceDto,
  type PaymentDto,
} from '@zamedu/types';
import { SUPPORTED_CURRENCIES, formatCurrency } from '@zamedu/utils';
import { useAuth } from '@/lib/auth-context';
import { buildUserAccessProfile } from '@/lib/navigation-access';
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

type Tab = 'overview' | 'invoices' | 'payments' | 'structures' | 'refunds';

export function FinancePage() {
  const { api, user, activeTenantId, activeInstitutionId } = useAuth();
  const queryClient = useQueryClient();
  const access = buildUserAccessProfile(user, activeTenantId, activeInstitutionId);
  const canWriteFinance = access.hasAnyPermission(PERMISSIONS.FINANCE_WRITE);
  const canApproveRefunds = access.hasAnyPermission(PERMISSIONS.FINANCE_REFUND_APPROVE);

  const [institutionId, setInstitutionId] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Modals
  const [catOpen, setCatOpen] = useState(false);
  const [structOpen, setStructOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [discountTarget, setDiscountTarget] = useState<InvoiceDto | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [allocateTarget, setAllocateTarget] = useState<PaymentDto | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);

  // Forms
  const [catForm, setCatForm] = useState({ name: '', code: '', description: '' });
  const [structForm, setStructForm] = useState({
    academicYearId: '',
    termId: '',
    gradeLevelId: '',
    name: '',
    code: '',
    frequency: FeeFrequency.TERM,
    currency: 'ZMW',
    feeCategoryId: '',
    amount: '5000.00',
  });
  const [invoiceForm, setInvoiceForm] = useState({
    studentId: '',
    academicYearId: '',
    feeStructureId: '',
    dueDate: '',
  });
  const [discountForm, setDiscountForm] = useState({
    discountType: DiscountType.SCHOLARSHIP,
    description: 'Academic Merit Scholarship',
    percentage: '10',
    amount: '',
  });
  const [paymentForm, setPaymentForm] = useState({
    studentId: '',
    amount: '',
    currency: 'ZMW',
    method: PaymentMethod.MTN_MOMO,
    providerReference: '',
    payerName: '',
    payerPhone: '',
  });
  const [allocateForm, setAllocateForm] = useState({ invoiceId: '', amount: '' });
  const [refundForm, setRefundForm] = useState({ paymentId: '', amount: '', reason: '' });

  const institutionsQuery = useQuery({
    queryKey: ['institutions-picker'],
    queryFn: () => api.listInstitutions({ limit: 100 }),
  });
  const institutions = institutionsQuery.data?.data ?? [];
  useEffect(() => {
    if (!institutionId && institutions.length > 0) setInstitutionId(institutions[0].id);
  }, [institutions, institutionId]);
  const activeInst = institutions.find((i) => i.id === institutionId) ?? null;

  const summaryQuery = useQuery({
    queryKey: ['finance-summary', institutionId],
    queryFn: () => api.getFinanceSummary({ institutionId }),
    enabled: Boolean(institutionId),
  });
  const categoriesQuery = useQuery({
    queryKey: ['fee-categories', institutionId],
    queryFn: () => api.listFeeCategories(institutionId),
    enabled: Boolean(institutionId),
  });
  const structuresQuery = useQuery({
    queryKey: ['fee-structures', institutionId],
    queryFn: () => api.listFeeStructures(institutionId),
    enabled: Boolean(institutionId),
  });
  const invoicesQuery = useQuery({
    queryKey: ['invoices', institutionId],
    queryFn: () => api.listInvoices({ institutionId }),
    enabled: Boolean(institutionId),
  });
  const paymentsQuery = useQuery({
    queryKey: ['payments', institutionId],
    queryFn: () => api.listPayments({ institutionId }),
    enabled: Boolean(institutionId),
  });
  const refundsQuery = useQuery({
    queryKey: ['refunds', institutionId],
    queryFn: () => api.listRefunds(institutionId),
    enabled: Boolean(institutionId),
  });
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
  const studentsQuery = useQuery({
    queryKey: ['students-for-finance', institutionId],
    queryFn: () => api.listStudents({ institutionId, limit: 100 }),
    enabled: Boolean(institutionId),
  });

  const refreshFinance = () => {
    queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
    queryClient.invalidateQueries({ queryKey: ['invoices'] });
    queryClient.invalidateQueries({ queryKey: ['payments'] });
    queryClient.invalidateQueries({ queryKey: ['refunds'] });
    queryClient.invalidateQueries({ queryKey: ['fee-categories'] });
    queryClient.invalidateQueries({ queryKey: ['fee-structures'] });
  };

  const createCatMut = useMutation({
    mutationFn: () => api.createFeeCategory({ institutionId, ...catForm }),
    onSuccess: () => {
      refreshFinance();
      setCatOpen(false);
      setCatForm({ name: '', code: '', description: '' });
      setNotice({ type: 'success', msg: 'Fee category created.' });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const createStructMut = useMutation({
    mutationFn: () =>
      api.createFeeStructure({
        institutionId,
        academicYearId: structForm.academicYearId,
        termId: structForm.termId || undefined,
        gradeLevelId: structForm.gradeLevelId || undefined,
        name: structForm.name,
        code: structForm.code,
        frequency: structForm.frequency,
        currency: structForm.currency,
        items: [{ feeCategoryId: structForm.feeCategoryId, amount: structForm.amount }],
      }),
    onSuccess: () => {
      refreshFinance();
      setStructOpen(false);
      setNotice({ type: 'success', msg: 'Fee structure created.' });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const createInvoiceMut = useMutation({
    mutationFn: () =>
      api.createInvoice({
        studentId: invoiceForm.studentId,
        academicYearId: invoiceForm.academicYearId,
        feeStructureId: invoiceForm.feeStructureId,
        dueDate: invoiceForm.dueDate || undefined,
      }),
    onSuccess: (inv) => {
      refreshFinance();
      setInvoiceOpen(false);
      setNotice({ type: 'success', msg: `Issued invoice ${inv.invoiceNumber}.` });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const discountMut = useMutation({
    mutationFn: () =>
      api.applyInvoiceDiscount(discountTarget!.id, {
        discountType: discountForm.discountType,
        description: discountForm.description,
        amount: discountForm.amount || undefined,
        percentage: discountForm.amount ? undefined : Number(discountForm.percentage),
      }),
    onSuccess: () => {
      refreshFinance();
      setDiscountTarget(null);
      setNotice({ type: 'success', msg: 'Discount / Scholarship applied to invoice.' });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const recordPaymentMut = useMutation({
    mutationFn: () =>
      api.recordPayment({
        studentId: paymentForm.studentId,
        amount: paymentForm.amount,
        currency: paymentForm.currency,
        method: paymentForm.method,
        providerReference: paymentForm.providerReference || undefined,
        payerName: paymentForm.payerName || undefined,
        payerPhone: paymentForm.payerPhone || undefined,
      }),
    onSuccess: (p) => {
      refreshFinance();
      setPaymentOpen(false);
      setNotice({
        type: 'success',
        msg:
          p.settlementStatus === SettlementStatus.SETTLED
            ? `Payment ${p.receiptNumber} recorded and settled.`
            : `Payment ${p.receiptNumber} recorded as PENDING_VERIFICATION. Confirm server-side settlement before allocating.`,
      });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const verifyMut = useMutation({
    mutationFn: ({ id, settled }: { id: string; settled: boolean }) =>
      api.verifyPaymentSettlement(id, {
        settled,
        externalTransactionId: settled ? `VERIFIED-${Date.now()}` : undefined,
      }),
    onSuccess: (p) => {
      refreshFinance();
      setNotice({
        type: 'success',
        msg: `Payment ${p.receiptNumber} updated to ${p.settlementStatus}.`,
      });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const allocateMut = useMutation({
    mutationFn: () =>
      api.allocatePayment(allocateTarget!.id, [
        { invoiceId: allocateForm.invoiceId, amount: allocateForm.amount },
      ]),
    onSuccess: () => {
      refreshFinance();
      setAllocateTarget(null);
      setNotice({ type: 'success', msg: 'Payment funds allocated to invoice.' });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const requestRefundMut = useMutation({
    mutationFn: () => api.requestRefund(refundForm),
    onSuccess: () => {
      refreshFinance();
      setRefundOpen(false);
      setRefundForm({ paymentId: '', amount: '', reason: '' });
      setNotice({ type: 'success', msg: 'Refund request submitted for Bursar/Owner approval.' });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const decideRefundMut = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      api.decideRefund(id, { approve }),
    onSuccess: (r) => {
      refreshFinance();
      setNotice({ type: 'success', msg: `Refund ${r.status}.` });
    },
    onError: (e) => setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  async function handleReceiptPdf(payment: PaymentDto) {
    try {
      const blob = await api.downloadReceiptPdf(payment.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ZAMEDU-Receipt-${payment.receiptNumber}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setNotice({ type: 'error', msg: e instanceof Error ? e.message : 'PDF error' });
    }
  }

  const summary = summaryQuery.data;
  const currency = summary?.currency ?? activeInst?.currency ?? 'ZMW';
  const allGrades = (levelsQuery.data ?? []).flatMap((l) => l.gradeLevels ?? []);
  const studentInvoicesForAlloc = (invoicesQuery.data ?? []).filter(
    (inv) =>
      allocateTarget &&
      inv.studentId === allocateTarget.studentId &&
      Number(inv.balance) > 0 &&
      inv.status !== InvoiceStatus.VOID,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Finance & School Fees
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Exact decimal invoicing, scholarships, verified Mobile Money / Bank / Card settlement,
            allocations, PDF receipts, and two-step refunds.
          </p>
        </div>
        <div className="w-64">
          <Select
            aria-label="Institution"
            value={institutionId}
            onChange={(e) => setInstitutionId(e.target.value)}
          >
            {institutions.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} ({i.currency})
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* KPI Cards */}
      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card className="p-4">
            <p className="text-xs text-[#64748B]">Total Invoiced</p>
            <p className="mt-1 text-xl font-bold text-[#172033]">
              {formatCurrency(summary.totalInvoiced, currency)}
            </p>
            <p className="text-[11px] text-[#64748B]">{summary.invoiceCount} invoice(s)</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[#64748B]">Collected (Settled)</p>
            <p className="mt-1 text-xl font-bold text-emerald-700">
              {formatCurrency(summary.totalCollectedSettled, currency)}
            </p>
            <p className="text-[11px] text-[#64748B]">
              {summary.collectionRate}% collection rate
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[#64748B]">Outstanding Balance</p>
            <p className="mt-1 text-xl font-bold text-red-600">
              {formatCurrency(summary.totalOutstanding, currency)}
            </p>
            <p className="text-[11px] text-[#64748B]">
              Discounts: {formatCurrency(summary.totalDiscounts, currency)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[#64748B]">Pending Verification</p>
            <p className="mt-1 text-xl font-bold text-amber-600">
              {formatCurrency(summary.totalPendingVerification, currency)}
            </p>
            <p className="text-[11px] text-[#64748B]">
              {summary.pendingPaymentCount} unverified payment(s)
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[#64748B]">Processed Refunds</p>
            <p className="mt-1 text-xl font-bold text-[#173B65]">
              {formatCurrency(summary.totalRefunded, currency)}
            </p>
            <p className="text-[11px] text-[#64748B]">Audited refund ledger</p>
          </Card>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'overview', label: 'Financial Reports', icon: FileSpreadsheet },
          { id: 'invoices', label: 'Invoices & Discounts', icon: Receipt },
          { id: 'payments', label: 'Payments & Receipts', icon: Banknote },
          { id: 'structures', label: 'Fee Structures', icon: Wallet },
          { id: 'refunds', label: 'Refunds & Approvals', icon: RotateCcw },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id as Tab);
                setNotice(null);
              }}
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

      {notice && <Alert variant={notice.type === 'success' ? 'success' : 'error'}>{notice.msg}</Alert>}

      {/* TAB 1: OVERVIEW & FINANCIAL REPORTS */}
      {tab === 'overview' && summary && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardHeader
              title="Settled Collections by Payment Method"
              description="Only server-verified SETTLED transactions are counted in collected revenue"
            />
            <div className="h-72 p-5">
              {summary.byPaymentMethod.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-[#64748B]">
                  No settled payments recorded yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={summary.byPaymentMethod.map((m) => ({
                      name: m.method.replace('_', ' '),
                      total: Number(m.total),
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Bar dataKey="total" name={`Collected (${currency})`} fill="#0D9488" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader
              title="Outstanding Student Balances"
              description="Highest unpaid balances requiring follow-up"
            />
            <div className="divide-y divide-slate-100">
              {summary.topOutstandingStudents.length === 0 ? (
                <p className="p-6 text-xs text-[#64748B]">All student invoices are settled.</p>
              ) : (
                summary.topOutstandingStudents.map((s) => (
                  <div key={s.studentId} className="flex items-center justify-between px-6 py-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#172033]">{s.studentName}</p>
                      <p className="font-mono text-[#64748B]">{s.admissionNumber}</p>
                    </div>
                    <span className="font-bold text-red-600">
                      {formatCurrency(s.balance, s.currency)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: INVOICES */}
      {tab === 'invoices' && (
        <div className="space-y-4">
          {canWriteFinance && (
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setInvoiceForm({
                    studentId: studentsQuery.data?.data[0]?.id ?? '',
                    academicYearId: yearsQuery.data?.[0]?.id ?? '',
                    feeStructureId: structuresQuery.data?.[0]?.id ?? '',
                    dueDate: '',
                  });
                  setInvoiceOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Issue Student Invoice
              </Button>
            </div>
          )}
          {invoicesQuery.isLoading ? (
            <LoadingState label="Loading invoices..." />
          ) : (invoicesQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No invoices issued"
              description="Issue an invoice from a fee structure to begin tracking student balances."
            />
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                    <tr>
                      <th className="px-5 py-3">Invoice #</th>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-5 py-3">Total</th>
                      <th className="px-5 py-3">Paid</th>
                      <th className="px-5 py-3">Balance</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoicesQuery.data?.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#173B65]">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-5 py-3.5 text-xs">
                          <p className="font-semibold text-[#172033]">
                            {inv.student?.firstName} {inv.student?.lastName}
                          </p>
                          <p className="text-[#64748B]">{inv.student?.admissionNumber}</p>
                        </td>
                        <td className="px-5 py-3.5 text-xs font-medium">
                          {formatCurrency(inv.totalAmount, inv.currency)}
                          {Number(inv.discountTotal) > 0 && (
                            <div className="text-[10px] text-teal-700">
                              Disc: -{formatCurrency(inv.discountTotal, inv.currency)}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-emerald-700">
                          {formatCurrency(inv.paidAmount, inv.currency)}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-bold text-red-600">
                          {formatCurrency(inv.balance, inv.currency)}
                        </td>
                        <td className="px-5 py-3.5">
                          <Badge
                            variant={
                              inv.status === 'PAID'
                                ? 'success'
                                : inv.status === 'PARTIALLY_PAID'
                                  ? 'info'
                                  : 'warning'
                            }
                          >
                            {inv.status}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5">
                          {canWriteFinance && inv.status !== 'PAID' && inv.status !== 'VOID' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setDiscountTarget(inv)}
                            >
                              <Percent className="h-3.5 w-3.5" />
                              Scholarship / Discount
                            </Button>
                          )}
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

      {/* TAB 3: PAYMENTS & RECEIPTS */}
      {tab === 'payments' && (
        <div className="space-y-4">
          {canWriteFinance && (
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setPaymentForm({
                    studentId: studentsQuery.data?.data[0]?.id ?? '',
                    amount: '',
                    currency,
                    method: PaymentMethod.MTN_MOMO,
                    providerReference: '',
                    payerName: '',
                    payerPhone: '',
                  });
                  setPaymentOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Record Payment
              </Button>
            </div>
          )}
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3">Receipt #</th>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-5 py-3">Method & Ref</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3">Unallocated</th>
                    <th className="px-5 py-3">Settlement</th>
                    <th className="px-5 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(paymentsQuery.data ?? []).map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#173B65]">
                        {p.receiptNumber}
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-semibold text-[#172033]">
                          {p.student?.firstName} {p.student?.lastName}
                        </p>
                        <p className="text-[#64748B]">{p.student?.admissionNumber}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-medium text-[#172033]">{p.providerName}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          {p.externalTransactionId || p.providerReference || '—'}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-semibold text-[#172033]">
                        {formatCurrency(p.amount, p.currency)}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#64748B]">
                        {formatCurrency(p.unallocatedAmount, p.currency)}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge
                          variant={
                            p.settlementStatus === 'SETTLED'
                              ? 'success'
                              : p.settlementStatus === 'PENDING_VERIFICATION'
                                ? 'warning'
                                : 'danger'
                          }
                        >
                          {p.settlementStatus}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {canWriteFinance &&
                            p.settlementStatus === SettlementStatus.PENDING_VERIFICATION && (
                              <Button
                                size="sm"
                                variant="teal"
                                onClick={() => verifyMut.mutate({ id: p.id, settled: true })}
                              >
                                <BadgeCheck className="h-3.5 w-3.5" />
                                Verify Settlement
                              </Button>
                            )}
                          {canWriteFinance &&
                            p.settlementStatus === SettlementStatus.SETTLED &&
                            Number(p.unallocatedAmount) > 0 && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setAllocateTarget(p);
                                  setAllocateForm({
                                    invoiceId: '',
                                    amount: String(p.unallocatedAmount),
                                  });
                                }}
                              >
                                Allocate
                              </Button>
                            )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleReceiptPdf(p)}
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: FEE STRUCTURES & CATEGORIES */}
      {tab === 'structures' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-4">
            <CardHeader
              title="Fee Categories"
              action={
                canWriteFinance ? (
                  <Button size="sm" onClick={() => setCatOpen(true)}>
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                ) : undefined
              }
            />
            <div className="divide-y divide-slate-100">
              {(categoriesQuery.data ?? []).map((c) => (
                <div key={c.id} className="flex items-center justify-between px-5 py-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#172033]">{c.name}</p>
                    <p className="font-mono text-[#64748B]">{c.code}</p>
                  </div>
                  <Badge variant={c.isMandatory ? 'navy' : 'default'}>
                    {c.isMandatory ? 'Mandatory' : 'Optional'}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card className="lg:col-span-8">
            <CardHeader
              title="Fee Structures"
              action={
                canWriteFinance ? (
                  <Button
                    size="sm"
                    variant="teal"
                    onClick={() => {
                      setStructForm((f) => ({
                        ...f,
                        academicYearId: yearsQuery.data?.[0]?.id ?? '',
                        gradeLevelId: allGrades[0]?.id ?? '',
                        feeCategoryId: categoriesQuery.data?.[0]?.id ?? '',
                        currency,
                      }));
                      setStructOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Structure
                  </Button>
                ) : undefined
              }
            />
            <div className="divide-y divide-slate-100">
              {(structuresQuery.data ?? []).map((s) => (
                <div key={s.id} className="p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-semibold text-[#172033]">{s.name}</h4>
                      <p className="text-xs text-[#64748B]">
                        {s.code} · {s.frequency} · {s.academicYear?.name}{' '}
                        {s.gradeLevel ? `· ${s.gradeLevel.name}` : ''}
                      </p>
                    </div>
                    <Badge variant="navy" className="text-sm">
                      {formatCurrency(s.totalAmount, s.currency)}
                    </Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {s.items.map((it) => (
                      <span
                        key={it.id}
                        className="rounded bg-slate-100 px-2.5 py-1 text-xs text-[#172033]"
                      >
                        {it.feeCategory?.name}: {formatCurrency(it.amount, s.currency)}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 5: REFUNDS */}
      {tab === 'refunds' && (
        <div className="space-y-4">
          {canWriteFinance && (
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  const firstSettled = (paymentsQuery.data ?? []).find(
                    (p) => p.settlementStatus === SettlementStatus.SETTLED,
                  );
                  setRefundForm({ paymentId: firstSettled?.id ?? '', amount: '', reason: '' });
                  setRefundOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Request Refund
              </Button>
            </div>
          )}
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-5 py-3">Receipt</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3">Reason</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(refundsQuery.data ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-6 text-center text-xs text-[#64748B]">
                        No refund requests recorded.
                      </td>
                    </tr>
                  ) : (
                    refundsQuery.data?.map((r) => (
                      <tr key={r.id}>
                        <td className="px-5 py-3.5 text-xs font-semibold text-[#172033]">
                          {r.student?.firstName} {r.student?.lastName}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-[#173B65]">
                          {r.payment?.receiptNumber}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold">
                          {formatCurrency(r.amount, r.currency)}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#64748B]">{r.reason}</td>
                        <td className="px-5 py-3.5">
                          <Badge
                            variant={
                              r.status === 'PROCESSED'
                                ? 'success'
                                : r.status === 'REJECTED'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
                            {r.status}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5">
                          {canApproveRefunds && r.status === 'REQUESTED' && (
                            <div className="flex gap-1.5">
                              <Button
                                size="sm"
                                variant="teal"
                                onClick={() => decideRefundMut.mutate({ id: r.id, approve: true })}
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => decideRefundMut.mutate({ id: r.id, approve: false })}
                              >
                                Reject
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* MODALS */}
      <Modal open={catOpen} onClose={() => setCatOpen(false)} title="Create Fee Category">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createCatMut.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Category Name *"
            value={catForm.name}
            onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
            required
          />
          <Input
            label="Code *"
            value={catForm.code}
            onChange={(e) => setCatForm({ ...catForm, code: e.target.value.toUpperCase() })}
            required
          />
          <Input
            label="Description"
            value={catForm.description}
            onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCatOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createCatMut.isPending}>
              Create
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={structOpen} onClose={() => setStructOpen(false)} title="Create Fee Structure">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createStructMut.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Structure Name *"
            placeholder="e.g. Grade 9 Term 1 Fees"
            value={structForm.name}
            onChange={(e) => setStructForm({ ...structForm, name: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Code *"
              value={structForm.code}
              onChange={(e) => setStructForm({ ...structForm, code: e.target.value.toUpperCase() })}
              required
            />
            <Select
              label="Currency"
              value={structForm.currency}
              onChange={(e) => setStructForm({ ...structForm, currency: e.target.value })}
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              label="Academic Year *"
              value={structForm.academicYearId}
              onChange={(e) => setStructForm({ ...structForm, academicYearId: e.target.value })}
              required
            >
              {(yearsQuery.data ?? []).map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </Select>
            <Select
              label="Fee Category *"
              value={structForm.feeCategoryId}
              onChange={(e) => setStructForm({ ...structForm, feeCategoryId: e.target.value })}
              required
            >
              {(categoriesQuery.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <Input
            label="Amount (Decimal) *"
            placeholder="7500.00"
            value={structForm.amount}
            onChange={(e) => setStructForm({ ...structForm, amount: e.target.value })}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setStructOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createStructMut.isPending}>
              Create Structure
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={invoiceOpen} onClose={() => setInvoiceOpen(false)} title="Issue Student Invoice">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createInvoiceMut.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Student *"
            value={invoiceForm.studentId}
            onChange={(e) => setInvoiceForm({ ...invoiceForm, studentId: e.target.value })}
            required
          >
            {(studentsQuery.data?.data ?? []).map((st) => (
              <option key={st.id} value={st.id}>
                {st.firstName} {st.lastName} ({st.admissionNumber})
              </option>
            ))}
          </Select>
          <Select
            label="Academic Year *"
            value={invoiceForm.academicYearId}
            onChange={(e) => setInvoiceForm({ ...invoiceForm, academicYearId: e.target.value })}
            required
          >
            {(yearsQuery.data ?? []).map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </Select>
          <Select
            label="Fee Structure *"
            value={invoiceForm.feeStructureId}
            onChange={(e) => setInvoiceForm({ ...invoiceForm, feeStructureId: e.target.value })}
            required
          >
            {(structuresQuery.data ?? []).map((fs) => (
              <option key={fs.id} value={fs.id}>
                {fs.name} ({formatCurrency(fs.totalAmount, fs.currency)})
              </option>
            ))}
          </Select>
          <Input
            label="Due Date"
            type="date"
            value={invoiceForm.dueDate}
            onChange={(e) => setInvoiceForm({ ...invoiceForm, dueDate: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setInvoiceOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createInvoiceMut.isPending}>
              Issue Invoice
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(discountTarget)}
        onClose={() => setDiscountTarget(null)}
        title={`Apply Scholarship / Bursary — ${discountTarget?.invoiceNumber ?? ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            discountMut.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Adjustment Type"
            value={discountForm.discountType}
            onChange={(e) =>
              setDiscountForm({ ...discountForm, discountType: e.target.value as DiscountType })
            }
          >
            <option value={DiscountType.SCHOLARSHIP}>Scholarship</option>
            <option value={DiscountType.BURSARY}>Bursary</option>
            <option value={DiscountType.DISCOUNT}>Sibling / Fee Discount</option>
          </Select>
          <Input
            label="Description *"
            value={discountForm.description}
            onChange={(e) => setDiscountForm({ ...discountForm, description: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Percentage (%)"
              placeholder="10"
              value={discountForm.percentage}
              onChange={(e) =>
                setDiscountForm({ ...discountForm, percentage: e.target.value, amount: '' })
              }
            />
            <Input
              label="Or Fixed Amount"
              placeholder="500.00"
              value={discountForm.amount}
              onChange={(e) =>
                setDiscountForm({ ...discountForm, amount: e.target.value, percentage: '' })
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDiscountTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="teal" isLoading={discountMut.isPending}>
              Apply Adjustment
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        title="Record Student Fee Payment"
        description="Mobile Money, Bank, and Card references start as PENDING_VERIFICATION until confirmed server-side."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            recordPaymentMut.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Student *"
            value={paymentForm.studentId}
            onChange={(e) => setPaymentForm({ ...paymentForm, studentId: e.target.value })}
            required
          >
            {(studentsQuery.data?.data ?? []).map((st) => (
              <option key={st.id} value={st.id}>
                {st.firstName} {st.lastName} ({st.admissionNumber})
              </option>
            ))}
          </Select>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Amount *"
              placeholder="2500.00"
              value={paymentForm.amount}
              onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
              required
            />
            <Select
              label="Payment Method *"
              value={paymentForm.method}
              onChange={(e) =>
                setPaymentForm({ ...paymentForm, method: e.target.value as PaymentMethod })
              }
            >
              <option value={PaymentMethod.MTN_MOMO}>MTN Mobile Money</option>
              <option value={PaymentMethod.AIRTEL_MONEY}>Airtel Money</option>
              <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer</option>
              <option value={PaymentMethod.CARD}>Card Payment</option>
              <option value={PaymentMethod.CASH}>Cash (Bursar Desk)</option>
            </Select>
          </div>
          <Input
            label="Provider Reference / Deposit Slip #"
            placeholder="MOMO-ZM-123456"
            value={paymentForm.providerReference}
            onChange={(e) => setPaymentForm({ ...paymentForm, providerReference: e.target.value })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Payer Name"
              value={paymentForm.payerName}
              onChange={(e) => setPaymentForm({ ...paymentForm, payerName: e.target.value })}
            />
            <Input
              label="Payer Phone"
              value={paymentForm.payerPhone}
              onChange={(e) => setPaymentForm({ ...paymentForm, payerPhone: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPaymentOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={recordPaymentMut.isPending}>
              Record Payment
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(allocateTarget)}
        onClose={() => setAllocateTarget(null)}
        title={`Allocate Settled Payment ${allocateTarget?.receiptNumber ?? ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            allocateMut.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Target Student Invoice *"
            value={allocateForm.invoiceId}
            onChange={(e) => setAllocateForm({ ...allocateForm, invoiceId: e.target.value })}
            required
          >
            <option value="">Select unpaid invoice</option>
            {studentInvoicesForAlloc.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoiceNumber} — Balance: {formatCurrency(inv.balance, inv.currency)}
              </option>
            ))}
          </Select>
          <Input
            label="Amount to Allocate *"
            value={allocateForm.amount}
            onChange={(e) => setAllocateForm({ ...allocateForm, amount: e.target.value })}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAllocateTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="teal" isLoading={allocateMut.isPending}>
              Allocate Funds
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={refundOpen} onClose={() => setRefundOpen(false)} title="Request Fee Refund">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            requestRefundMut.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Settled Payment *"
            value={refundForm.paymentId}
            onChange={(e) => setRefundForm({ ...refundForm, paymentId: e.target.value })}
            required
          >
            <option value="">Select settled payment</option>
            {(paymentsQuery.data ?? [])
              .filter((p) => p.settlementStatus === SettlementStatus.SETTLED)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.receiptNumber} — {p.student?.firstName} {p.student?.lastName} (
                  {formatCurrency(p.amount, p.currency)})
                </option>
              ))}
          </Select>
          <Input
            label="Refund Amount *"
            placeholder="500.00"
            value={refundForm.amount}
            onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })}
            required
          />
          <Input
            label="Reason for Refund *"
            placeholder="e.g. Student withdrew before mid-term"
            value={refundForm.reason}
            onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRefundOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={requestRefundMut.isPending}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
