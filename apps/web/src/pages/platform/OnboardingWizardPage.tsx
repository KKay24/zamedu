import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Layers,
  MapPin,
  Plus,
  Rocket,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  AcademicCalendarType,
  InstitutionOwnership,
  InstitutionType,
} from '@zamedu/types';
import {
  AFRICAN_TIMEZONES,
  SUPPORTED_CURRENCIES,
  ZAMBIAN_PROVINCES,
  formatInstitutionType,
} from '@zamedu/utils';
import {
  institutionOnboardingSchema,
  type InstitutionOnboardingInput,
} from '@zamedu/validation';
import { useAuth } from '@/lib/auth-context';
import { Alert, Badge, Button, Card, Input, Select } from '@/components/ui/primitives';
import { cn } from '@/lib/cn';

const STEPS = [
  { id: 1, title: 'Organisation', icon: Layers },
  { id: 2, title: 'Institution Profile', icon: Building2 },
  { id: 3, title: 'Region & Branding', icon: Globe2 },
  { id: 4, title: 'Campuses', icon: MapPin },
  { id: 5, title: 'Admin & Provision', icon: UserCheck },
];

export function OnboardingWizardPage() {
  const { api, user, activeTenantId } = useAuth();
  const queryClient = useQueryClient();

  const [step, setStep] = useState(1);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [provisionedResult, setProvisionedResult] = useState<{
    tenantName: string;
    institutionName: string;
    institutionCode: string;
    campusCount: number;
    adminEmail: string | null;
  } | null>(null);

  const tenantsQuery = useQuery({
    queryKey: ['tenants-for-onboarding'],
    queryFn: () => api.listTenants({ limit: 100 }),
  });

  const form = useForm<InstitutionOnboardingInput>({
    resolver: zodResolver(institutionOnboardingSchema),
    defaultValues: {
      tenantMode: user?.isPlatformAdmin ? 'NEW' : 'EXISTING',
      existingTenantId: !user?.isPlatformAdmin && activeTenantId ? activeTenantId : undefined,
      tenant: {
        name: '',
        slug: '',
        countryCode: 'ZM',
        defaultCurrency: 'ZMW',
        defaultTimezone: 'Africa/Lusaka',
        billingEmail: '',
        phone: '',
        planCode: 'STANDARD',
      },
      institution: {
        name: '',
        code: '',
        type: InstitutionType.COMBINED_SCHOOL,
        ownership: InstitutionOwnership.PRIVATE,
        registrationNumber: '',
        email: '',
        phone: '',
        website: '',
        address: '',
        city: 'Lusaka',
        province: 'Lusaka',
        countryCode: 'ZM',
        timezone: 'Africa/Lusaka',
        currency: 'ZMW',
        academicCalendarType: AcademicCalendarType.TERMS,
        primaryColor: '#173B65',
        secondaryColor: '#2563EB',
        motto: '',
      },
      campuses: [
        {
          name: 'Main Campus',
          code: 'MAIN',
          isPrimary: true,
          address: '',
          city: 'Lusaka',
          province: 'Lusaka',
          phone: '',
          email: '',
        },
      ],
      adminUser: {
        createAdmin: true,
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        password: '',
        roleCode: 'INSTITUTION_OWNER',
      },
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'campuses',
  });

  const tenantMode = form.watch('tenantMode');
  const createAdmin = form.watch('adminUser.createAdmin');
  const values = form.watch();

  const onboardMutation = useMutation({
    mutationFn: (payload: InstitutionOnboardingInput) => {
      // Clean empty optional strings before submitting to NestJS class-validator DTOs
      const cleaned = {
        tenantMode: payload.tenantMode,
        existingTenantId: payload.tenantMode === 'EXISTING' ? payload.existingTenantId : undefined,
        tenant:
          payload.tenantMode === 'NEW' && payload.tenant
            ? {
                name: payload.tenant.name,
                slug: payload.tenant.slug || undefined,
                countryCode: payload.tenant.countryCode,
                defaultCurrency: payload.tenant.defaultCurrency,
                defaultTimezone: payload.tenant.defaultTimezone,
                billingEmail: payload.tenant.billingEmail || undefined,
                phone: payload.tenant.phone || undefined,
                planCode: payload.tenant.planCode,
              }
            : undefined,
        institution: {
          name: payload.institution.name,
          code: payload.institution.code.toUpperCase(),
          type: payload.institution.type,
          ownership: payload.institution.ownership,
          registrationNumber: payload.institution.registrationNumber || undefined,
          email: payload.institution.email || undefined,
          phone: payload.institution.phone || undefined,
          website: payload.institution.website || undefined,
          address: payload.institution.address || undefined,
          city: payload.institution.city || undefined,
          province: payload.institution.province || undefined,
          countryCode: payload.institution.countryCode,
          timezone: payload.institution.timezone,
          currency: payload.institution.currency,
          academicCalendarType: payload.institution.academicCalendarType,
          primaryColor: payload.institution.primaryColor,
          secondaryColor: payload.institution.secondaryColor,
          motto: payload.institution.motto || undefined,
        },
        campuses: payload.campuses.map((c) => ({
          name: c.name,
          code: c.code.toUpperCase(),
          isPrimary: c.isPrimary,
          address: c.address || undefined,
          city: c.city || undefined,
          province: c.province || undefined,
          phone: c.phone || undefined,
          email: c.email || undefined,
        })),
        adminUser: payload.adminUser?.createAdmin
          ? {
              createAdmin: true,
              firstName: payload.adminUser.firstName,
              lastName: payload.adminUser.lastName,
              email: payload.adminUser.email,
              phone: payload.adminUser.phone || undefined,
              password: payload.adminUser.password,
              roleCode: payload.adminUser.roleCode,
            }
          : { createAdmin: false },
      };
      return api.onboardInstitution(cleaned);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['platform-overview'] });
      queryClient.invalidateQueries({ queryKey: ['tenants'] });
      queryClient.invalidateQueries({ queryKey: ['institutions'] });
      setProvisionedResult({
        tenantName: res.tenant.name,
        institutionName: res.institution.name,
        institutionCode: res.institution.code,
        campusCount: res.campuses.length,
        adminEmail: res.adminUser?.email ?? null,
      });
    },
    onError: (err) => {
      setSubmitError(err instanceof Error ? err.message : 'Onboarding failed');
    },
  });

  async function goToNextStep() {
    setSubmitError(null);
    if (step === 1) {
      const fieldsToCheck: any =
        tenantMode === 'NEW' ? ['tenant.name', 'tenant.countryCode'] : ['existingTenantId'];
      const valid = await form.trigger(fieldsToCheck);
      if (!valid) return;
    } else if (step === 2) {
      const valid = await form.trigger(['institution.name', 'institution.code', 'institution.type']);
      if (!valid) return;
    } else if (step === 3) {
      const valid = await form.trigger([
        'institution.countryCode',
        'institution.currency',
        'institution.timezone',
        'institution.primaryColor',
        'institution.secondaryColor',
      ]);
      if (!valid) return;
    } else if (step === 4) {
      const valid = await form.trigger('campuses');
      if (!valid) return;
    }
    setStep((s) => Math.min(5, s + 1));
  }

  const onSubmit = form.handleSubmit((data) => {
    setSubmitError(null);
    onboardMutation.mutate(data);
  });

  if (provisionedResult) {
    return (
      <Card className="mx-auto max-w-2xl p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-2xl font-bold text-[#172033]">
          Institution Provisioned Successfully
        </h2>
        <p className="mt-2 text-sm text-[#64748B]">
          <strong>{provisionedResult.institutionName}</strong> ({provisionedResult.institutionCode})
          has been onboarded under <strong>{provisionedResult.tenantName}</strong> with{' '}
          {provisionedResult.campusCount} campus(es) inside a single atomic PostgreSQL transaction.
        </p>
        {provisionedResult.adminEmail && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
            Administrator account created and assigned role:{' '}
            <strong className="font-mono">{provisionedResult.adminEmail}</strong>
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/institutions">
            <Button variant="primary">View Institutions</Button>
          </Link>
          <Button
            variant="outline"
            onClick={() => {
              setProvisionedResult(null);
              setStep(1);
              form.reset();
            }}
          >
            Onboard Another Institution
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
          Institution Onboarding Wizard
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Provision a new educational institution, campuses, branding, regional settings, and
          initial administrator account in one atomic workflow.
        </p>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-5 gap-2">
        {STEPS.map((s) => {
          const Icon = s.icon;
          const active = step === s.id;
          const completed = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => s.id < step && setStep(s.id)}
              className={cn(
                'flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition-colors',
                active
                  ? 'border-[#173B65] bg-[#173B65] text-white shadow-sm'
                  : completed
                    ? 'border-[#0D9488]/40 bg-teal-50/70 text-[#0D9488]'
                    : 'border-slate-200 bg-white text-[#64748B]',
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="text-xs font-medium">{s.title}</span>
            </button>
          );
        })}
      </div>

      <Card className="p-6 sm:p-8">
        {submitError && (
          <Alert variant="error" className="mb-6">
            {submitError}
          </Alert>
        )}

        <form onSubmit={onSubmit} className="space-y-6">
          {/* STEP 1: Organisation / Tenant */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-[#172033]">
                  1. Subscribing Organisation (Tenant)
                </h2>
                <p className="text-xs text-[#64748B]">
                  Choose whether to create a brand-new subscribing organisation or add this
                  institution to an existing education group.
                </p>
              </div>

              {user?.isPlatformAdmin && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => form.setValue('tenantMode', 'NEW')}
                    className={cn(
                      'rounded-xl border p-4 text-left transition-all',
                      tenantMode === 'NEW'
                        ? 'border-[#173B65] bg-[#173B65]/5 ring-2 ring-[#173B65]/20'
                        : 'border-slate-200 hover:bg-slate-50',
                    )}
                  >
                    <p className="text-sm font-semibold text-[#172033]">Create New Organisation</p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Provision an isolated tenant boundary and subscription plan.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => form.setValue('tenantMode', 'EXISTING')}
                    className={cn(
                      'rounded-xl border p-4 text-left transition-all',
                      tenantMode === 'EXISTING'
                        ? 'border-[#173B65] bg-[#173B65]/5 ring-2 ring-[#173B65]/20'
                        : 'border-slate-200 hover:bg-slate-50',
                    )}
                  >
                    <p className="text-sm font-semibold text-[#172033]">
                      Attach to Existing Organisation
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Add an additional school or college under an existing group.
                    </p>
                  </button>
                </div>
              )}

              {tenantMode === 'NEW' ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Input
                      label="Organisation Name *"
                      placeholder="e.g. Zambezi Valley Schools Trust"
                      error={form.formState.errors.tenant?.name?.message}
                      {...form.register('tenant.name')}
                    />
                  </div>
                  <Input
                    label="URL Slug (Optional)"
                    placeholder="zambezi-valley-schools"
                    error={form.formState.errors.tenant?.slug?.message}
                    {...form.register('tenant.slug')}
                  />
                  <Select label="Subscription Tier" {...form.register('tenant.planCode')}>
                    <option value="STARTER">Starter School (ZMW 1,500/mo)</option>
                    <option value="STANDARD">Standard Institution (ZMW 4,500/mo)</option>
                    <option value="ENTERPRISE">Education Group & Tertiary (ZMW 12,500/mo)</option>
                  </Select>
                  <Input
                    label="Billing Email"
                    type="email"
                    placeholder="accounts@zambezischools.edu.zm"
                    {...form.register('tenant.billingEmail')}
                  />
                  <Input
                    label="Organisation Phone"
                    placeholder="+260 211 000 000"
                    {...form.register('tenant.phone')}
                  />
                </div>
              ) : (
                <Select
                  label="Select Organisation *"
                  error={form.formState.errors.existingTenantId?.message}
                  {...form.register('existingTenantId')}
                >
                  <option value="">— Select an organisation —</option>
                  {tenantsQuery.data?.data.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.countryCode} · {t.defaultCurrency})
                    </option>
                  ))}
                </Select>
              )}
            </div>
          )}

          {/* STEP 2: Institution Profile */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-[#172033]">2. Institution Profile</h2>
                <p className="text-xs text-[#64748B]">
                  Supports ECE centres, Primary, Secondary, Combined schools, Vocational institutes,
                  Colleges, and Universities.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input
                    label="Institution Name *"
                    placeholder="e.g. Livingstone International Secondary School"
                    error={form.formState.errors.institution?.name?.message}
                    {...form.register('institution.name')}
                  />
                </div>
                <Input
                  label="Institution Code *"
                  placeholder="e.g. LISS-01"
                  error={form.formState.errors.institution?.code?.message}
                  {...form.register('institution.code')}
                />
                <Select
                  label="Institution Type *"
                  error={form.formState.errors.institution?.type?.message}
                  {...form.register('institution.type')}
                >
                  {Object.values(InstitutionType).map((t) => (
                    <option key={t} value={t}>
                      {formatInstitutionType(t)}
                    </option>
                  ))}
                </Select>
                <Select label="Ownership Model" {...form.register('institution.ownership')}>
                  <option value="PRIVATE">Private</option>
                  <option value="GOVERNMENT">Government</option>
                  <option value="GRANT_AIDED">Grant-Aided</option>
                  <option value="MISSION">Mission / Faith-Based</option>
                  <option value="COMMUNITY">Community</option>
                </Select>
                <Input
                  label="MOE / TEVETA / HEA Registration Number"
                  placeholder="MOE-STH-2026-019"
                  {...form.register('institution.registrationNumber')}
                />
                <Input
                  label="Official Email"
                  type="email"
                  placeholder="admissions@school.edu.zm"
                  {...form.register('institution.email')}
                />
                <Input
                  label="Official Phone"
                  placeholder="+260 213 321 000"
                  {...form.register('institution.phone')}
                />
                <Input
                  label="City / Town"
                  placeholder="Livingstone"
                  {...form.register('institution.city')}
                />
                <Select label="Province / Region" {...form.register('institution.province')}>
                  {ZAMBIAN_PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  <option value="International">Other / International</option>
                </Select>
              </div>
            </div>
          )}

          {/* STEP 3: Regional, Calendar & Branding */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-[#172033]">
                  3. Regional, Academic Calendar & Branding
                </h2>
                <p className="text-xs text-[#64748B]">
                  Configure currency, timezone, calendar structure, and visual identity used on
                  dashboards, invoices, and report cards.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Country Code (ISO-2)"
                  maxLength={2}
                  {...form.register('institution.countryCode')}
                />
                <Select label="Operating Currency" {...form.register('institution.currency')}>
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Select label="Timezone" {...form.register('institution.timezone')}>
                  {AFRICAN_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Academic Calendar Structure"
                  {...form.register('institution.academicCalendarType')}
                >
                  <option value="TERMS">Terms (e.g. 3 Terms per year)</option>
                  <option value="SEMESTERS">Semesters (Colleges & Universities)</option>
                  <option value="QUARTERS">Quarters</option>
                  <option value="CUSTOM">Custom Calendar</option>
                </Select>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#172033]">
                    Primary Brand Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      className="h-10 w-12 cursor-pointer rounded border border-slate-300"
                      {...form.register('institution.primaryColor')}
                    />
                    <Input className="flex-1" {...form.register('institution.primaryColor')} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#172033]">
                    Secondary Accent Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      className="h-10 w-12 cursor-pointer rounded border border-slate-300"
                      {...form.register('institution.secondaryColor')}
                    />
                    <Input className="flex-1" {...form.register('institution.secondaryColor')} />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="School Motto (Optional)"
                    placeholder="Knowledge, Character & Service"
                    {...form.register('institution.motto')}
                  />
                </div>
              </div>

              {/* Live Branding Preview */}
              <div
                className="rounded-xl p-5 text-white shadow-sm"
                style={{
                  background: `linear-gradient(120deg, ${values.institution.primaryColor}, ${values.institution.secondaryColor})`,
                }}
              >
                <p className="text-[11px] uppercase tracking-wider text-white/80">
                  Live Institution Header Preview
                </p>
                <h3 className="mt-1 text-lg font-bold">
                  {values.institution.name || 'Your Institution Name'}
                </h3>
                <p className="text-xs text-white/90">
                  {values.institution.motto || 'Institution motto appears on report cards & portals'}
                </p>
              </div>
            </div>
          )}

          {/* STEP 4: Campuses */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-[#172033]">4. Campuses Setup</h2>
                  <p className="text-xs text-[#64748B]">
                    Configure one or more physical campuses belonging to this institution.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    append({
                      name: '',
                      code: `CAMPUS-${fields.length + 1}`,
                      isPrimary: false,
                      address: '',
                      city: values.institution.city || '',
                      province: values.institution.province || 'Lusaka',
                      phone: '',
                      email: '',
                    })
                  }
                >
                  <Plus className="h-4 w-4" />
                  Add Another Campus
                </Button>
              </div>

              <div className="space-y-4">
                {fields.map((field, idx) => (
                  <div
                    key={field.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#172033]">
                          Campus #{idx + 1}
                        </span>
                        {values.campuses[idx]?.isPrimary && (
                          <Badge variant="success">Primary</Badge>
                        )}
                      </div>
                      {fields.length > 1 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => remove(idx)}
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      )}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        label="Campus Name *"
                        error={form.formState.errors.campuses?.[idx]?.name?.message}
                        {...form.register(`campuses.${idx}.name`)}
                      />
                      <Input
                        label="Campus Code *"
                        error={form.formState.errors.campuses?.[idx]?.code?.message}
                        {...form.register(`campuses.${idx}.code`)}
                      />
                      <Input label="City" {...form.register(`campuses.${idx}.city`)} />
                      <Input label="Street Address" {...form.register(`campuses.${idx}.address`)} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 5: Administrator & Final Review */}
          {step === 5 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-[#172033]">
                  5. Initial Administrator & Provisioning Review
                </h2>
                <p className="text-xs text-[#64748B]">
                  Optionally provision the initial Institution Owner or School Administrator account
                  with Argon2id password security.
                </p>
              </div>

              <label className="flex items-center gap-2 text-sm font-medium text-[#172033]">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300"
                  {...form.register('adminUser.createAdmin')}
                />
                Create initial institution administrator account
              </label>

              {createAdmin && (
                <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                  <Input
                    label="First Name *"
                    error={form.formState.errors.adminUser?.firstName?.message}
                    {...form.register('adminUser.firstName')}
                  />
                  <Input
                    label="Last Name *"
                    error={form.formState.errors.adminUser?.lastName?.message}
                    {...form.register('adminUser.lastName')}
                  />
                  <Input
                    label="Administrator Email *"
                    type="email"
                    error={form.formState.errors.adminUser?.email?.message}
                    {...form.register('adminUser.email')}
                  />
                  <Input
                    label="Initial Password (min 10 chars) *"
                    type="password"
                    error={form.formState.errors.adminUser?.password?.message}
                    {...form.register('adminUser.password')}
                  />
                  <Select label="Assigned Role" {...form.register('adminUser.roleCode')}>
                    <option value="INSTITUTION_OWNER">Institution Owner</option>
                    <option value="SCHOOL_ADMIN">School Administrator</option>
                    <option value="HEADTEACHER">Headteacher</option>
                    <option value="REGISTRAR">Registrar</option>
                  </Select>
                  <Input label="Phone (Optional)" {...form.register('adminUser.phone')} />
                </div>
              )}

              {/* Summary card */}
              <div className="rounded-xl border border-[#173B65]/20 bg-[#173B65]/5 p-5 text-sm">
                <h3 className="font-semibold text-[#173B65]">Provisioning Summary</h3>
                <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[#64748B]">Organisation Mode</dt>
                    <dd className="font-medium text-[#172033]">
                      {tenantMode === 'NEW'
                        ? `New Organisation: ${values.tenant?.name}`
                        : 'Existing Organisation'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Institution</dt>
                    <dd className="font-medium text-[#172033]">
                      {values.institution.name} ({values.institution.code.toUpperCase()})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Sector & Calendar</dt>
                    <dd className="font-medium text-[#172033]">
                      {formatInstitutionType(values.institution.type)} ·{' '}
                      {values.institution.academicCalendarType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Region & Campuses</dt>
                    <dd className="font-medium text-[#172033]">
                      {values.institution.countryCode} ({values.institution.currency}) ·{' '}
                      {values.campuses.length} campus(es)
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-5">
            <Button
              type="button"
              variant="outline"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>

            {step < 5 ? (
              <Button type="button" onClick={goToNextStep}>
                Continue
                <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button type="submit" variant="teal" isLoading={onboardMutation.isPending}>
                <Rocket className="h-4 w-4" />
                Provision Institution
              </Button>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}
