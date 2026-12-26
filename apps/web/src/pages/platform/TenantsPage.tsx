import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Layers, Plus, Search } from 'lucide-react';
import { TenantStatus } from '@zamedu/types';
import { AFRICAN_TIMEZONES, SUPPORTED_CURRENCIES, formatDateTime } from '@zamedu/utils';
import { useAuth } from '@/lib/auth-context';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  Select,
} from '@/components/ui/primitives';

export function TenantsPage() {
  const { api, user } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState('ZM');
  const [defaultCurrency, setDefaultCurrency] = useState('ZMW');
  const [defaultTimezone, setDefaultTimezone] = useState('Africa/Lusaka');
  const [billingEmail, setBillingEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [planCode, setPlanCode] = useState('STANDARD');
  const [formError, setFormError] = useState<string | null>(null);

  const tenantsQuery = useQuery({
    queryKey: ['tenants', search, statusFilter, page],
    queryFn: () =>
      api.listTenants({
        search: search || undefined,
        status: statusFilter || undefined,
        page,
        limit: 15,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.createTenant({
        name: name.trim(),
        countryCode,
        defaultCurrency,
        defaultTimezone,
        billingEmail: billingEmail.trim() || undefined,
        phone: phone.trim() || undefined,
        planCode,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenants'] });
      queryClient.invalidateQueries({ queryKey: ['platform-overview'] });
      setCreateOpen(false);
      setName('');
      setBillingEmail('');
      setPhone('');
      setFormError(null);
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to create organisation');
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TenantStatus }) =>
      api.updateTenant(id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenants'] });
      queryClient.invalidateQueries({ queryKey: ['platform-overview'] });
    },
  });

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    createMutation.mutate();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Subscribing Organisations
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Each tenant is strictly isolated at both the API guard and PostgreSQL RLS layers.
          </p>
        </div>
        {user?.isPlatformAdmin && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New Organisation
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search organisations by name, slug, or billing email..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#172033]"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="TRIAL">Trial</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>
      </Card>

      {tenantsQuery.isLoading ? (
        <LoadingState label="Loading organisations..." />
      ) : tenantsQuery.isError ? (
        <Alert variant="error">
          {tenantsQuery.error instanceof Error
            ? tenantsQuery.error.message
            : 'Unable to load organisations'}
        </Alert>
      ) : tenantsQuery.data && tenantsQuery.data.data.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No organisations found"
          description="Create a new subscribing organisation or adjust your search filter."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                <tr>
                  <th className="px-6 py-3 font-medium">Organisation</th>
                  <th className="px-6 py-3 font-medium">Region & Currency</th>
                  <th className="px-6 py-3 font-medium">Plan</th>
                  <th className="px-6 py-3 font-medium">Institutions</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Created</th>
                  {user?.isPlatformAdmin && <th className="px-6 py-3 font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tenantsQuery.data?.data.map((tenant) => (
                  <tr key={tenant.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-[#172033]">{tenant.name}</p>
                      <p className="text-xs text-[#64748B]">
                        {tenant.slug} {tenant.billingEmail ? `· ${tenant.billingEmail}` : ''}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-xs text-[#172033]">
                      {tenant.countryCode} · {tenant.defaultCurrency}
                      <div className="text-[#64748B]">{tenant.defaultTimezone}</div>
                    </td>
                    <td className="px-6 py-4 text-xs">
                      <Badge variant="navy">{tenant.subscription?.planName ?? 'Standard'}</Badge>
                    </td>
                    <td className="px-6 py-4 text-xs font-medium text-[#172033]">
                      {tenant._count?.institutions ?? 0}
                    </td>
                    <td className="px-6 py-4">
                      <Badge
                        variant={
                          tenant.status === 'ACTIVE'
                            ? 'success'
                            : tenant.status === 'TRIAL'
                              ? 'info'
                              : 'danger'
                        }
                      >
                        {tenant.status}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-xs text-[#64748B]">
                      {formatDateTime(tenant.createdAt)}
                    </td>
                    {user?.isPlatformAdmin && (
                      <td className="px-6 py-4">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={statusMutation.isPending}
                          onClick={() =>
                            statusMutation.mutate({
                              id: tenant.id,
                              status:
                                tenant.status === TenantStatus.SUSPENDED
                                  ? TenantStatus.ACTIVE
                                  : TenantStatus.SUSPENDED,
                            })
                          }
                        >
                          {tenant.status === TenantStatus.SUSPENDED ? 'Reactivate' : 'Suspend'}
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {tenantsQuery.data && tenantsQuery.data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3 text-xs text-[#64748B]">
              <span>
                Page {tenantsQuery.data.meta.page} of {tenantsQuery.data.meta.totalPages} (
                {tenantsQuery.data.meta.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= tenantsQuery.data.meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Create Tenant Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register New Subscribing Organisation"
        description="Provision a new tenant workspace with isolated PostgreSQL Row-Level Security scope."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}
          <Input
            label="Organisation Name *"
            placeholder="e.g. Southern Province Schools Trust"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Country Code (ISO-2)"
              maxLength={2}
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
              required
            />
            <Select
              label="Default Currency"
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value)}
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Timezone"
              value={defaultTimezone}
              onChange={(e) => setDefaultTimezone(e.target.value)}
            >
              {AFRICAN_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
            <Select
              label="Subscription Plan"
              value={planCode}
              onChange={(e) => setPlanCode(e.target.value)}
            >
              <option value="STARTER">Starter School</option>
              <option value="STANDARD">Standard Institution</option>
              <option value="ENTERPRISE">Education Group & Tertiary</option>
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Billing Email"
              type="email"
              placeholder="billing@schooltrust.edu.zm"
              value={billingEmail}
              onChange={(e) => setBillingEmail(e.target.value)}
            />
            <Input
              label="Contact Phone"
              placeholder="+260 211 000 000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createMutation.isPending}>
              Create Organisation
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
