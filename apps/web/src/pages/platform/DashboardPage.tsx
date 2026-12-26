import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Building2,
  Layers,
  MapPin,
  Rocket,
  ShieldCheck,
  Users,
  ArrowRight,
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
import { formatDateTime, formatInstitutionType } from '@zamedu/utils';
import { useAuth } from '@/lib/auth-context';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  LoadingState,
} from '@/components/ui/primitives';

export function DashboardPage() {
  const { api, user } = useAuth();

  const overviewQuery = useQuery({
    queryKey: ['platform-overview'],
    queryFn: () => api.getPlatformOverview(),
    enabled: Boolean(user?.isPlatformAdmin),
  });

  const tenantInstitutionsQuery = useQuery({
    queryKey: ['tenant-institutions-summary'],
    queryFn: () => api.listInstitutions({ limit: 10 }),
    enabled: Boolean(user && !user.isPlatformAdmin),
  });

  const tenantDashboardQuery = useQuery({
    queryKey: ['tenant-institution-dashboard'],
    queryFn: () => api.getInstitutionDashboard(),
    enabled: Boolean(user && !user.isPlatformAdmin),
  });

  const tenantQuotaQuery = useQuery({
    queryKey: ['tenant-quota-summary'],
    queryFn: () => api.getTenantUsageQuota(),
    enabled: Boolean(user && !user.isPlatformAdmin),
    retry: false,
  });

  if (user && !user.isPlatformAdmin) {
    if (tenantInstitutionsQuery.isLoading || tenantDashboardQuery.isLoading) {
      return <LoadingState label="Loading institution dashboard..." />;
    }
    const institutions = tenantInstitutionsQuery.data?.data ?? [];
    const dash = tenantDashboardQuery.data;
    const quota = tenantQuotaQuery.data;

    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-[#172033]">
              Welcome back, {user.firstName}
            </h1>
            <p className="mt-1 text-sm text-[#64748B]">
              Institution overview, admissions pipeline, attendance, fee collections, and plan usage.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/admissions">
              <Button variant="outline">Admissions</Button>
            </Link>
            <Link to="/registrations">
              <Button variant="teal">Registrations</Button>
            </Link>
          </div>
        </div>

        {dash && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-5">
              <p className="text-xs font-medium text-[#64748B]">Active Students</p>
              <p className="mt-2 text-3xl font-bold text-[#172033]">{dash.totalStudents}</p>
              <p className="mt-1 text-xs text-[#64748B]">
                {dash.activeStaff} active staff · {dash.campusesCount} campus(es)
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-[#64748B]">Admissions Pipeline</p>
              <p className="mt-2 text-3xl font-bold text-[#172033]">{dash.pendingApplications}</p>
              <p className="mt-1 text-xs text-[#64748B]">
                pending · {dash.newAdmissions} approved / offered
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-[#64748B]">Attendance Rate</p>
              <p className="mt-2 text-3xl font-bold text-[#0D9488]">{dash.attendanceRate}%</p>
              <p className="mt-1 text-xs text-[#64748B]">Recorded sessions overall</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-[#64748B]">Fee Collections</p>
              <p className="mt-2 text-2xl font-bold text-[#173B65]">
                {dash.currency} {dash.feeCollected}
              </p>
              <p className="mt-1 text-xs text-amber-700">
                Outstanding: {dash.currency} {dash.outstandingBalance}
              </p>
            </Card>
          </div>
        )}

        {quota && (
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase text-[#64748B]">
                  Subscription Plan: {quota.planName}
                </p>
                <p className="mt-0.5 text-sm text-[#172033]">
                  Students: <strong>{quota.usage.students.used}</strong> / {quota.usage.students.limit}{' '}
                  · Campuses: <strong>{quota.usage.campuses.used}</strong> / {quota.usage.campuses.limit}{' '}
                  · Parent Accounts: <strong className="text-teal-700">UNLIMITED</strong> (excluded from staff quotas)
                </p>
              </div>
              <Badge variant={quota.subscriptionStatus === 'ACTIVE' ? 'success' : 'warning'}>
                {quota.subscriptionStatus}
              </Badge>
            </div>
          </Card>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {institutions.map((inst) => (
            <Card key={inst.id} className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <Badge variant="navy">{formatInstitutionType(inst.type)}</Badge>
                  <h3 className="mt-2 text-base font-semibold text-[#172033]">{inst.name}</h3>
                  <p className="text-xs text-[#64748B]">
                    Code: {inst.code} · {inst.city ?? inst.countryCode} · {inst.currency}
                  </p>
                </div>
                <span
                  className="h-4 w-4 rounded-full border border-slate-200"
                  style={{ backgroundColor: inst.primaryColor }}
                />
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-[#64748B]">
                <span>{inst._count?.campuses ?? inst.campuses?.length ?? 0} campus(es)</span>
                <Link
                  to="/institutions"
                  className="font-medium text-[#2563EB] hover:underline"
                >
                  Manage →
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (overviewQuery.isLoading) {
    return <LoadingState label="Loading platform telemetry..." />;
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <Alert variant="error">
        Failed to load platform overview:{' '}
        {overviewQuery.error instanceof Error ? overviewQuery.error.message : 'Unknown error'}
      </Alert>
    );
  }

  const stats = overviewQuery.data;
  const chartData = stats.institutionsByType.map((item) => ({
    name: formatInstitutionType(item.type),
    count: item.count,
  }));

  const kpis = [
    {
      label: 'Subscribing Organisations',
      value: stats.totalTenants,
      sub: `${stats.activeTenants} active · ${stats.trialTenants} trial`,
      icon: Layers,
      accent: 'bg-[#173B65] text-white',
    },
    {
      label: 'Registered Institutions',
      value: stats.totalInstitutions,
      sub: `${stats.suspendedInstitutions ?? 0} suspended · ${stats.totalStudents ?? 0} students`,
      icon: Building2,
      accent: 'bg-[#2563EB] text-white',
    },
    {
      label: 'Active Subscriptions',
      value: stats.activeSubscriptions ?? stats.activeTenants,
      sub: `MRR ZMW ${stats.monthlyRecurringRevenue ?? '0.00'} · ${stats.expiringSubscriptions ?? 0} expiring`,
      icon: MapPin,
      accent: 'bg-[#0D9488] text-white',
    },
    {
      label: 'Platform & Tenant Users',
      value: stats.totalUsers,
      sub: 'RBAC + PostgreSQL RLS active',
      icon: Users,
      accent: 'bg-slate-800 text-white',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header banner */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Super Admin Control Center
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Real-time multi-tenant governance across Zambia and regional education markets.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/tenants">
            <Button variant="outline">Manage Organisations</Button>
          </Link>
          <Link to="/onboarding">
            <Button variant="primary">
              <Rocket className="h-4 w-4" />
              Onboard Institution
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">{kpi.label}</p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-[#172033]">
                    {kpi.value}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">{kpi.sub}</p>
                </div>
                <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${kpi.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Analytics + Recent Organisations */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Institutions by Education Sector"
            description="Live breakdown of onboarded ECE, Primary, Secondary, College, and University institutions"
          />
          <div className="h-72 p-5">
            {chartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-[#64748B]">
                No institutions registered yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Institutions" fill="#173B65" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Recent Organisations"
            description="Latest tenants provisioned on ZAMEDU"
            action={
              <Link
                to="/tenants"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
              >
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="divide-y divide-slate-100">
            {stats.recentTenants.map((tenant) => (
              <div key={tenant.id} className="flex items-center justify-between px-6 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#172033]">{tenant.name}</p>
                  <p className="text-xs text-[#64748B]">
                    {tenant.countryCode} · {tenant.defaultCurrency} ·{' '}
                    {tenant._count?.institutions ?? 0} institution(s)
                  </p>
                </div>
                <Badge
                  variant={
                    tenant.status === 'ACTIVE'
                      ? 'success'
                      : tenant.status === 'TRIAL'
                        ? 'info'
                        : 'warning'
                  }
                >
                  {tenant.status}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Security & Activity Audit Trail */}
      <Card>
        <CardHeader
          title="Recent Security & Governance Activity"
          description="Immutable audit events captured across authentication, tenancy, and RBAC"
          action={
            <Link to="/audit-logs">
              <Button size="sm" variant="outline">
                <ShieldCheck className="h-3.5 w-3.5" />
                Full Audit Log
              </Button>
            </Link>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
              <tr>
                <th className="px-6 py-3 font-medium">Action</th>
                <th className="px-6 py-3 font-medium">Actor</th>
                <th className="px-6 py-3 font-medium">Resource</th>
                <th className="px-6 py-3 font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stats.recentAuditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-6 text-center text-xs text-[#64748B]">
                    No audit events recorded yet.
                  </td>
                </tr>
              ) : (
                stats.recentAuditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3">
                      <Badge
                        variant={
                          log.action.includes('BLOCKED') || log.action.includes('FAILED')
                            ? 'danger'
                            : 'navy'
                        }
                      >
                        {log.action}
                      </Badge>
                    </td>
                    <td className="px-6 py-3 text-xs text-[#172033]">
                      {log.actorEmail ?? 'System'}
                    </td>
                    <td className="px-6 py-3 text-xs text-[#64748B]">{log.resourceType}</td>
                    <td className="px-6 py-3 text-xs text-[#64748B]">
                      {formatDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
