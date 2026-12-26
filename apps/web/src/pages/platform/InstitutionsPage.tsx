import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Building2, MapPin, Plus, Rocket, Search } from 'lucide-react';
import type { InstitutionDto } from '@zamedu/types';
import { formatInstitutionType, ZAMBIAN_PROVINCES } from '@zamedu/utils';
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

export function InstitutionsPage() {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [selectedInstitution, setSelectedInstitution] = useState<InstitutionDto | null>(null);

  // Add campus form state
  const [campusName, setCampusName] = useState('');
  const [campusCode, setCampusCode] = useState('');
  const [campusCity, setCampusCity] = useState('');
  const [campusProvince, setCampusProvince] = useState('Lusaka');
  const [campusAddress, setCampusAddress] = useState('');
  const [campusPrimary, setCampusPrimary] = useState(false);
  const [campusError, setCampusError] = useState<string | null>(null);

  const institutionsQuery = useQuery({
    queryKey: ['institutions', search, typeFilter],
    queryFn: () =>
      api.listInstitutions({
        search: search || undefined,
        type: typeFilter || undefined,
        limit: 50,
      }),
  });

  const addCampusMutation = useMutation({
    mutationFn: () => {
      if (!selectedInstitution) throw new Error('No institution selected');
      return api.createCampus({
        institutionId: selectedInstitution.id,
        name: campusName.trim(),
        code: campusCode.trim().toUpperCase(),
        city: campusCity.trim() || undefined,
        province: campusProvince || undefined,
        address: campusAddress.trim() || undefined,
        isPrimary: campusPrimary,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['institutions'] });
      await queryClient.invalidateQueries({ queryKey: ['platform-overview'] });
      if (selectedInstitution) {
        const refreshed = await api.getInstitution(selectedInstitution.id);
        setSelectedInstitution(refreshed);
      }
      setCampusName('');
      setCampusCode('');
      setCampusCity('');
      setCampusAddress('');
      setCampusPrimary(false);
      setCampusError(null);
    },
    onError: (err) => {
      setCampusError(err instanceof Error ? err.message : 'Unable to add campus');
    },
  });

  function handleAddCampus(e: React.FormEvent) {
    e.preventDefault();
    setCampusError(null);
    addCampusMutation.mutate();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Institutions & Campuses
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Configured educational institutions across ECE, Primary, Secondary, Vocational,
            Colleges, and Universities.
          </p>
        </div>
        <Link to="/onboarding">
          <Button variant="teal">
            <Rocket className="h-4 w-4" />
            Onboard Institution
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search institutions by name, code, or city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#172033]"
          >
            <option value="">All Institution Types</option>
            <option value="ECE">Early Childhood (ECE)</option>
            <option value="PRIMARY">Primary School</option>
            <option value="SECONDARY">Secondary School</option>
            <option value="COMBINED_SCHOOL">Combined School</option>
            <option value="COLLEGE">College</option>
            <option value="UNIVERSITY">University</option>
            <option value="VOCATIONAL">Vocational & Technical</option>
          </select>
        </div>
      </Card>

      {institutionsQuery.isLoading ? (
        <LoadingState label="Loading institutions..." />
      ) : institutionsQuery.isError ? (
        <Alert variant="error">
          {institutionsQuery.error instanceof Error
            ? institutionsQuery.error.message
            : 'Unable to load institutions'}
        </Alert>
      ) : institutionsQuery.data && institutionsQuery.data.data.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No institutions yet"
          description="Use the Institution Onboarding Wizard to provision your first school, college, or university."
          action={
            <Link to="/onboarding">
              <Button>Launch Onboarding Wizard</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {institutionsQuery.data?.data.map((inst) => (
            <Card key={inst.id} className="overflow-hidden">
              <div
                className="h-1.5 w-full"
                style={{
                  background: `linear-gradient(90deg, ${inst.primaryColor}, ${inst.secondaryColor})`,
                }}
              />
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="navy">{formatInstitutionType(inst.type)}</Badge>
                      <Badge variant="default">{inst.ownership}</Badge>
                      <Badge variant="info">{inst.academicCalendarType}</Badge>
                    </div>
                    <h3 className="mt-2.5 text-lg font-semibold text-[#172033]">{inst.name}</h3>
                    <p className="text-xs text-[#64748B]">
                      Code: <span className="font-mono font-medium">{inst.code}</span>
                      {inst.tenant ? ` · Org: ${inst.tenant.name}` : ''}
                    </p>
                  </div>
                </div>

                {inst.motto && (
                  <p className="mt-2 text-xs italic text-[#64748B]">&ldquo;{inst.motto}&rdquo;</p>
                )}

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
                  <div>
                    <span className="text-[#64748B]">Location</span>
                    <p className="font-medium text-[#172033]">
                      {[inst.city, inst.province, inst.countryCode].filter(Boolean).join(', ') ||
                        inst.countryCode}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Currency & Timezone</span>
                    <p className="font-medium text-[#172033]">
                      {inst.currency} · {inst.timezone}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#173B65]">
                    <MapPin className="h-3.5 w-3.5 text-[#0D9488]" />
                    {inst.campuses?.length ?? inst._count?.campuses ?? 0} Campus(es)
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedInstitution(inst);
                      setCampusError(null);
                    }}
                  >
                    Manage Campuses
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Campus Management Modal */}
      <Modal
        open={Boolean(selectedInstitution)}
        onClose={() => setSelectedInstitution(null)}
        title={selectedInstitution ? `${selectedInstitution.name} — Campuses` : 'Campuses'}
        description="Campuses are enforced by composite PostgreSQL foreign keys (tenant_id, institution_id)."
        maxWidth="max-w-2xl"
      >
        {selectedInstitution && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Registered Campuses ({selectedInstitution.campuses?.length ?? 0})
              </h4>
              {selectedInstitution.campuses && selectedInstitution.campuses.length > 0 ? (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {selectedInstitution.campuses.map((campus) => (
                    <div
                      key={campus.id}
                      className="flex items-center justify-between px-4 py-3 text-sm"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#172033]">{campus.name}</span>
                          <span className="font-mono text-xs text-[#64748B]">{campus.code}</span>
                          {campus.isPrimary && <Badge variant="success">Primary</Badge>}
                        </div>
                        <p className="mt-0.5 text-xs text-[#64748B]">
                          {[campus.address, campus.city, campus.province]
                            .filter(Boolean)
                            .join(', ') || 'No street address recorded'}
                        </p>
                      </div>
                      <Badge variant={campus.isActive ? 'info' : 'default'}>
                        {campus.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">No campuses registered yet.</p>
              )}
            </div>

            <form
              onSubmit={handleAddCampus}
              className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[#172033]">
                <Plus className="h-4 w-4 text-[#0D9488]" />
                Add Campus
              </div>
              {campusError && <Alert variant="error">{campusError}</Alert>}
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Campus Name *"
                  placeholder="e.g. Roma Annex Campus"
                  value={campusName}
                  onChange={(e) => setCampusName(e.target.value)}
                  required
                />
                <Input
                  label="Campus Code *"
                  placeholder="e.g. ROMA"
                  value={campusCode}
                  onChange={(e) => setCampusCode(e.target.value.toUpperCase())}
                  required
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="City"
                  placeholder="Lusaka"
                  value={campusCity}
                  onChange={(e) => setCampusCity(e.target.value)}
                />
                <Select
                  label="Province / State"
                  value={campusProvince}
                  onChange={(e) => setCampusProvince(e.target.value)}
                >
                  {ZAMBIAN_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                  <option value="Other">Other / International</option>
                </Select>
              </div>
              <Input
                label="Street Address"
                placeholder="Plot 24 Zambezi Road"
                value={campusAddress}
                onChange={(e) => setCampusAddress(e.target.value)}
              />
              <label className="flex items-center gap-2 text-xs text-[#172033]">
                <input
                  type="checkbox"
                  checked={campusPrimary}
                  onChange={(e) => setCampusPrimary(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#173B65]"
                />
                Set as primary campus for this institution
              </label>
              <div className="flex justify-end">
                <Button type="submit" size="sm" isLoading={addCampusMutation.isPending}>
                  Add Campus
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
