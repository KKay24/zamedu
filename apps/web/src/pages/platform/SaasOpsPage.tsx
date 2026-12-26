import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  CreditCard,
  FileArchive,
  KeyRound,
  Plug,
  Plus,
  ShieldCheck,
  Upload,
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
  Modal,
  Select,
} from '@/components/ui/primitives';
import { cn } from '@/lib/cn';

type Tab = 'subscriptions' | 'integrations' | 'documents';

export function SaasOpsPage() {
  const { api, user, activeTenantId } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<Tab>('subscriptions');
  const [selectedTenantId, setSelectedTenantId] = useState<string>(activeTenantId ?? '');
  const [institutionId, setInstitutionId] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planForm, setPlanForm] = useState({ planCode: 'GROWTH', status: 'ACTIVE' });

  const [intModalOpen, setIntModalOpen] = useState(false);
  const [intForm, setIntForm] = useState({
    category: 'PAYMENT' as 'PAYMENT' | 'SMS' | 'EMAIL' | 'STORAGE',
    provider: 'MTN_MOMO',
    displayName: 'MTN Mobile Money Zambia',
    environment: 'SANDBOX' as 'SANDBOX' | 'PRODUCTION',
    isEnabled: true,
    merchantCode: 'ZAMEDU-ZM-001',
    webhookSecret: '',
  });

  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docForm, setDocForm] = useState({
    ownerType: 'INSTITUTION' as 'STUDENT' | 'ADMISSION' | 'INSTITUTION' | 'STAFF' | 'FINANCE',
    fileName: 'term1-academic-calendar.pdf',
    mimeType: 'application/pdf',
    sizeBytes: '245760',
    isConfidential: false,
  });

  const tenantsQuery = useQuery({
    queryKey: ['tenants-picker-saas'],
    queryFn: () => api.listTenants({ limit: 100 }),
    enabled: Boolean(user?.isPlatformAdmin),
    retry: false,
  });
  const tenants = tenantsQuery.data?.data ?? [];

  useEffect(() => {
    if (!selectedTenantId) {
      if (activeTenantId) setSelectedTenantId(activeTenantId);
      else if (tenants.length > 0) setSelectedTenantId(tenants[0].id);
    }
  }, [activeTenantId, tenants, selectedTenantId]);

  const institutionsQuery = useQuery({
    queryKey: ['institutions-picker-saas'],
    queryFn: () => api.listInstitutions({ limit: 100 }),
    retry: false,
  });
  const institutions = institutionsQuery.data?.data ?? [];
  useEffect(() => {
    if (!institutionId && institutions.length > 0) setInstitutionId(institutions[0].id);
  }, [institutions, institutionId]);

  const plansQuery = useQuery({
    queryKey: ['saas-plans'],
    queryFn: () => api.listPlans(),
  });

  const subscriptionsQuery = useQuery({
    queryKey: ['saas-subscriptions'],
    queryFn: () => api.listSubscriptions(),
  });

  const usageQuery = useQuery({
    queryKey: ['saas-usage', selectedTenantId],
    queryFn: () => api.getTenantUsageQuota(selectedTenantId || undefined),
    enabled: Boolean(selectedTenantId),
    retry: false,
  });

  const integrationsQuery = useQuery({
    queryKey: ['saas-integrations', institutionId],
    queryFn: () => api.listIntegrations(institutionId || undefined),
    retry: false,
  });

  const documentsQuery = useQuery({
    queryKey: ['saas-documents', institutionId],
    queryFn: () => api.listDocuments({ institutionId: institutionId || undefined }),
    retry: false,
  });

  const assignPlanMutation = useMutation({
    mutationFn: () =>
      api.assignTenantPlan({
        tenantId: selectedTenantId,
        planCode: planForm.planCode,
        status: planForm.status,
      }),
    onSuccess: () => {
      setPlanModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['saas-subscriptions'] });
      queryClient.invalidateQueries({ queryKey: ['saas-usage'] });
      setNotice({ type: 'success', msg: `Subscription updated to ${planForm.planCode}.` });
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Unable to update subscription',
      });
    },
  });

  const upsertIntegrationMutation = useMutation({
    mutationFn: () =>
      api.upsertIntegration({
        institutionId: institutionId || undefined,
        category: intForm.category,
        provider: intForm.provider,
        displayName: intForm.displayName,
        environment: intForm.environment,
        isEnabled: intForm.isEnabled,
        config: { merchantOrAccountCode: intForm.merchantCode },
        webhookSecret: intForm.webhookSecret.trim() || undefined,
      }),
    onSuccess: () => {
      setIntModalOpen(false);
      setIntForm((f) => ({ ...f, webhookSecret: '' }));
      queryClient.invalidateQueries({ queryKey: ['saas-integrations'] });
      setNotice({
        type: 'success',
        msg: `Integration connector "${intForm.displayName}" saved with encrypted webhook secret.`,
      });
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Unable to save integration',
      });
    },
  });

  const registerDocMutation = useMutation({
    mutationFn: () =>
      api.registerDocument({
        institutionId: institutionId || undefined,
        ownerType: docForm.ownerType,
        fileName: docForm.fileName.trim(),
        mimeType: docForm.mimeType.trim(),
        sizeBytes: Number(docForm.sizeBytes),
        isConfidential: docForm.isConfidential,
      }),
    onSuccess: () => {
      setDocModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['saas-documents'] });
      setNotice({
        type: 'success',
        msg: `Document "${docForm.fileName}" validated, hashed (SHA-256), and registered in object storage.`,
      });
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Document validation failed',
      });
    },
  });

  const plans = plansQuery.data ?? [];
  const subscriptions = subscriptionsQuery.data ?? [];
  const usage = usageQuery.data;
  const integrations = integrationsQuery.data ?? [];
  const documents = documentsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            SaaS Subscriptions, Integrations & Documents
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Plan quotas, real-time usage enforcement, HMAC-signed payment webhooks, and tenant
            document vault.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.isPlatformAdmin && tenants.length > 0 && (
            <select
              aria-label="Select subscribing organisation"
              value={selectedTenantId}
              onChange={(e) => setSelectedTenantId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-[#172033]"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          <Button variant="teal" onClick={() => setPlanModalOpen(true)} disabled={!selectedTenantId}>
            <CreditCard className="h-4 w-4" />
            Manage Plan
          </Button>
        </div>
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            { id: 'subscriptions', label: 'Subscriptions & Quotas', icon: CreditCard },
            { id: 'integrations', label: `Integrations & Webhooks (${integrations.length})`, icon: Plug },
            { id: 'documents', label: `Document Vault (${documents.length})`, icon: FileArchive },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
                tab === t.id
                  ? 'bg-[#173B65] text-white shadow-xs'
                  : 'text-[#64748B] hover:bg-slate-100 hover:text-[#172033]',
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SUBSCRIPTIONS & QUOTAS */}
      {tab === 'subscriptions' && (
        <div className="space-y-6">
          {usage && (
            <Card>
              <CardHeader
                title={`Active Usage & Quota Enforcement — ${usage.tenantName}`}
                description={`Plan: ${usage.planName} (${usage.planCode})`}
                action={
                  <Badge variant={usage.isWithinLimits ? 'success' : 'danger'}>
                    {usage.subscriptionStatus}
                  </Badge>
                }
              />
              <div className="space-y-4 p-6">
                {usage.warnings.length > 0 && (
                  <Alert variant="warning">{usage.warnings.join(' ')}</Alert>
                )}
                <div className="grid gap-4 sm:grid-cols-3">
                  {(
                    [
                      { label: 'Institutions', metric: usage.usage.institutions },
                      { label: 'Campuses', metric: usage.usage.campuses },
                      { label: 'Active Students', metric: usage.usage.students },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
                        <span>{item.label}</span>
                        <span>{item.metric.percent}%</span>
                      </div>
                      <p className="mt-1.5 text-xl font-bold text-[#172033]">
                        {item.metric.used.toLocaleString()}{' '}
                        <span className="text-sm font-normal text-[#64748B]">
                          / {item.metric.limit.toLocaleString()}
                        </span>
                      </p>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            item.metric.percent >= 100
                              ? 'bg-red-600'
                              : item.metric.percent >= 80
                                ? 'bg-amber-500'
                                : 'bg-[#0D9488]',
                          )}
                          style={{ width: `${Math.min(100, item.metric.percent)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}

          {/* Plan Catalog */}
          <div>
            <h2 className="mb-3 text-base font-semibold text-[#172033]">ZAMEDU SaaS Plan Tiers</h2>
            {plansQuery.isLoading ? (
              <LoadingState label="Loading SaaS plans..." />
            ) : (
              <div className="grid gap-4 md:grid-cols-3">
                {plans.map((p) => (
                  <Card key={p.id} className="flex flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-[#173B65]">{p.name}</h3>
                        <Badge variant="navy">{p.code}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">{p.description}</p>
                      <p className="mt-4 text-2xl font-extrabold text-[#172033]">
                        {formatCurrency(Number(p.monthlyPrice), p.currency)}
                        <span className="text-xs font-normal text-[#64748B]"> / month</span>
                      </p>
                      <ul className="mt-4 space-y-1.5 text-xs text-slate-700">
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488]" />
                          Up to {p.maxInstitutions} institution(s)
                        </li>
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488]" />
                          Up to {p.maxCampuses} campus(es)
                        </li>
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488]" />
                          Up to {p.maxStudents.toLocaleString()} active students
                        </li>
                      </ul>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-5 w-full"
                      disabled={!selectedTenantId}
                      onClick={() => {
                        setPlanForm({ planCode: p.code, status: 'ACTIVE' });
                        setPlanModalOpen(true);
                      }}
                    >
                      Select {p.name}
                    </Button>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* All Tenant Subscriptions */}
          {subscriptions.length > 0 && (
            <Card>
              <CardHeader
                title="Active Subscriptions Ledger"
                description="Live tenant-to-plan assignments"
              />
              <div className="overflow-x-auto p-6">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs text-[#64748B]">
                    <tr>
                      <th className="py-2 pr-4">Organisation</th>
                      <th className="py-2 pr-4">Plan</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2">Student Cap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {subscriptions.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 pr-4 font-semibold text-[#172033]">
                          {s.tenant?.name ?? s.tenantId}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge variant="navy">{s.plan?.name ?? s.planId}</Badge>
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge variant={s.status === 'ACTIVE' ? 'success' : 'warning'}>
                            {s.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 text-xs text-[#64748B]">
                          {s.plan?.maxStudents.toLocaleString() ?? '—'} students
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

      {/* TAB 2: INTEGRATIONS & WEBHOOKS */}
      {tab === 'integrations' && (
        <Card>
          <CardHeader
            title="Payment, SMS, Email & Storage Connectors"
            description="Inbound payment webhooks require HMAC-SHA256 verification via x-zamedu-signature at POST /api/v1/integrations/webhooks/payments/:provider."
            action={
              <Button size="sm" variant="teal" onClick={() => setIntModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Configure Connector
              </Button>
            }
          />
          <div className="p-6">
            {integrationsQuery.isLoading ? (
              <LoadingState label="Loading integrations..." />
            ) : integrations.length === 0 ? (
              <EmptyState
                icon={Plug}
                title="No integration connectors configured yet"
                description="Configure MTN Mobile Money, Airtel Money, Africa’s Talking SMS, SendGrid Email, or Cloudflare R2 storage."
                action={
                  <Button variant="teal" onClick={() => setIntModalOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Add First Connector
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {integrations.map((cfg) => (
                  <div
                    key={cfg.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#172033]">{cfg.displayName}</p>
                        <p className="text-xs text-[#64748B]">
                          {cfg.provider} · {cfg.category} · {cfg.environment}
                        </p>
                      </div>
                      <Badge variant={cfg.isEnabled ? 'success' : 'default'}>
                        {cfg.isEnabled ? 'Enabled' : 'Disabled'}
                      </Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      {cfg.hasWebhookSecret && (
                        <Badge variant="info">
                          <KeyRound className="mr-1 h-3 w-3" />
                          AES-256-GCM Webhook Secret Set
                        </Badge>
                      )}
                      {cfg.lastVerifiedAt && (
                        <span className="text-[#64748B]">
                          Verified {new Date(cfg.lastVerifiedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* TAB 3: DOCUMENT VAULT */}
      {tab === 'documents' && (
        <Card>
          <CardHeader
            title="Tenant Document Vault (S3 / Cloudflare R2)"
            description="Strict MIME whitelist, 10 MB ceiling, filename sanitisation, and SHA-256 integrity hashing."
            action={
              <Button size="sm" variant="teal" onClick={() => setDocModalOpen(true)}>
                <Upload className="h-4 w-4" />
                Register Document
              </Button>
            }
          />
          <div className="p-6">
            {documentsQuery.isLoading ? (
              <LoadingState label="Loading documents..." />
            ) : documents.length === 0 ? (
              <EmptyState
                icon={FileArchive}
                title="No documents registered yet"
                description="Register verified student, admission, or institutional documents into tenant-scoped object storage."
                action={
                  <Button variant="teal" onClick={() => setDocModalOpen(true)}>
                    <Upload className="h-4 w-4" />
                    Register First Document
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs text-[#64748B]">
                    <tr>
                      <th className="py-2 pr-3">File Name</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Type & Size</th>
                      <th className="py-2 pr-3">Storage</th>
                      <th className="py-2">SHA-256</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {documents.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2.5 pr-3 font-medium text-[#172033]">
                          {d.fileName}{' '}
                          {d.isConfidential && <Badge variant="warning">Confidential</Badge>}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge variant="navy">{d.ownerType}</Badge>
                        </td>
                        <td className="py-2.5 pr-3 text-xs text-[#64748B]">
                          {d.mimeType} · {(d.sizeBytes / 1024).toFixed(1)} KB
                        </td>
                        <td className="py-2.5 pr-3 text-xs text-[#64748B]">{d.storageProvider}</td>
                        <td className="py-2.5 font-mono text-[11px] text-[#64748B]">
                          {d.sha256Checksum.slice(0, 14)}…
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

      {/* Manage Plan Modal */}
      <Modal
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title="Assign or Upgrade Subscription Plan"
        description="Updates tenant usage quotas immediately and logs an audit entry."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            assignPlanMutation.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Plan Tier"
            value={planForm.planCode}
            onChange={(e) => setPlanForm((f) => ({ ...f, planCode: e.target.value }))}
          >
            {plans.map((p) => (
              <option key={p.id} value={p.code}>
                {p.name} — {formatCurrency(Number(p.monthlyPrice), p.currency)}/mo (
                {p.maxStudents.toLocaleString()} students)
              </option>
            ))}
          </Select>
          <Select
            label="Subscription Status"
            value={planForm.status}
            onChange={(e) => setPlanForm((f) => ({ ...f, status: e.target.value }))}
          >
            <option value="ACTIVE">ACTIVE</option>
            <option value="TRIALING">TRIALING</option>
            <option value="PAST_DUE">PAST_DUE</option>
            <option value="CANCELLED">CANCELLED</option>
          </Select>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPlanModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={assignPlanMutation.isPending}>
              <ShieldCheck className="h-4 w-4" />
              Save Subscription
            </Button>
          </div>
        </form>
      </Modal>

      {/* Configure Integration Modal */}
      <Modal
        open={intModalOpen}
        onClose={() => setIntModalOpen(false)}
        title="Configure External Integration"
        description="Webhook secrets are encrypted at rest with AES-256-GCM and never returned in API responses."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            upsertIntegrationMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Category"
              value={intForm.category}
              onChange={(e) =>
                setIntForm((f) => ({
                  ...f,
                  category: e.target.value as 'PAYMENT' | 'SMS' | 'EMAIL' | 'STORAGE',
                }))
              }
            >
              <option value="PAYMENT">PAYMENT</option>
              <option value="SMS">SMS</option>
              <option value="EMAIL">EMAIL</option>
              <option value="STORAGE">STORAGE</option>
            </Select>
            <Select
              label="Environment"
              value={intForm.environment}
              onChange={(e) =>
                setIntForm((f) => ({
                  ...f,
                  environment: e.target.value as 'SANDBOX' | 'PRODUCTION',
                }))
              }
            >
              <option value="SANDBOX">SANDBOX</option>
              <option value="PRODUCTION">PRODUCTION</option>
            </Select>
          </div>
          <Input
            label="Provider Code"
            value={intForm.provider}
            onChange={(e) => setIntForm((f) => ({ ...f, provider: e.target.value }))}
            placeholder="MTN_MOMO / AIRTEL_MONEY / AFRICAS_TALKING_SMS / CLOUDFLARE_R2"
            required
          />
          <Input
            label="Display Name"
            value={intForm.displayName}
            onChange={(e) => setIntForm((f) => ({ ...f, displayName: e.target.value }))}
            required
          />
          <Input
            label="Merchant / Account / Bucket Identifier"
            value={intForm.merchantCode}
            onChange={(e) => setIntForm((f) => ({ ...f, merchantCode: e.target.value }))}
          />
          <Input
            label="Webhook Signing Secret (HMAC-SHA256, optional)"
            type="password"
            value={intForm.webhookSecret}
            onChange={(e) => setIntForm((f) => ({ ...f, webhookSecret: e.target.value }))}
            placeholder="Minimum 8 characters"
          />
          <label className="flex items-center gap-2 text-xs text-[#172033]">
            <input
              type="checkbox"
              checked={intForm.isEnabled}
              onChange={(e) => setIntForm((f) => ({ ...f, isEnabled: e.target.checked }))}
            />
            Enable this integration connector
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIntModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={upsertIntegrationMutation.isPending}>
              Save Connector
            </Button>
          </div>
        </form>
      </Modal>

      {/* Register Document Modal */}
      <Modal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title="Register Institutional Document"
        description="Validates file type against ZAMEDU’s strict MIME allow-list and generates a tenant-isolated R2/S3 object key."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            registerDocMutation.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Owner Type"
            value={docForm.ownerType}
            onChange={(e) =>
              setDocForm((f) => ({
                ...f,
                ownerType: e.target.value as
                  | 'STUDENT'
                  | 'ADMISSION'
                  | 'INSTITUTION'
                  | 'STAFF'
                  | 'FINANCE',
              }))
            }
          >
            <option value="INSTITUTION">INSTITUTION</option>
            <option value="STUDENT">STUDENT</option>
            <option value="ADMISSION">ADMISSION</option>
            <option value="STAFF">STAFF</option>
            <option value="FINANCE">FINANCE</option>
          </Select>
          <Input
            label="File Name"
            value={docForm.fileName}
            onChange={(e) => setDocForm((f) => ({ ...f, fileName: e.target.value }))}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="MIME Type"
              value={docForm.mimeType}
              onChange={(e) => setDocForm((f) => ({ ...f, mimeType: e.target.value }))}
            >
              <option value="application/pdf">application/pdf</option>
              <option value="image/png">image/png</option>
              <option value="image/jpeg">image/jpeg</option>
              <option value="text/csv">text/csv</option>
              <option value="application/vnd.openxmlformats-officedocument.wordprocessingml.document">
                DOCX
              </option>
            </Select>
            <Input
              label="Size (Bytes, max 10 MB)"
              type="number"
              min={1}
              max={10485760}
              value={docForm.sizeBytes}
              onChange={(e) => setDocForm((f) => ({ ...f, sizeBytes: e.target.value }))}
              required
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[#172033]">
            <input
              type="checkbox"
              checked={docForm.isConfidential}
              onChange={(e) => setDocForm((f) => ({ ...f, isConfidential: e.target.checked }))}
            />
            Mark as confidential personal/financial document
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDocModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={registerDocMutation.isPending}>
              Validate & Register
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
