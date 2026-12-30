import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { getDefaultLandingRoute } from '@/lib/navigation-access';
import { Alert, Button, Card, Input } from '@/components/ui/primitives';

export function LoginPage() {
  const { user, activeTenantId, isAuthenticated, isLoading, login, verifyMfa, logout } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const institutionSlug = searchParams.get('institution')?.trim().toLowerCase() || '';

  const institutionQuery = useQuery<{
    name: string;
    slug: string;
    tenantSlug: string;
    motto: string | null;
    primaryColor: string;
    secondaryColor: string;
  }>({
    queryKey: ['login-institution-brand', institutionSlug],
    queryFn: async () => {
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';
      const res = await fetch(
        `${apiBase}/admissions/public/${encodeURIComponent(institutionSlug)}`,
      );
      if (res.status === 404) {
        const err = new Error('NOT_FOUND');
        err.name = 'InstitutionNotFoundError';
        throw err;
      }
      if (!res.ok) throw new Error('SERVER_UNAVAILABLE');
      return res.json();
    },
    enabled: Boolean(institutionSlug),
    retry: false,
  });
  const brand = institutionQuery.data ?? null;

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--brand-primary', brand?.primaryColor || '#173B65');
    root.style.setProperty('--brand-secondary', brand?.secondaryColor || '#0D9488');
  }, [brand?.primaryColor, brand?.secondaryColor]);
  const institutionNotFound =
    Boolean(institutionSlug) &&
    institutionQuery.isError &&
    institutionQuery.error instanceof Error &&
    institutionQuery.error.name === 'InstitutionNotFoundError';
  const apiUnavailable =
    Boolean(institutionSlug) && institutionQuery.isError && !institutionNotFound;
  const invalidInstitutionPortal = institutionNotFound;

  const userBelongsToRequestedInstitution = Boolean(
    user &&
      brand &&
      user.memberships.some(
        (m) =>
          m.status === 'ACTIVE' &&
          (m.institutionSlug === brand.slug ||
            (m.institutionId === null && m.tenantSlug === brand.tenantSlug)),
      ),
  );

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (invalidInstitutionPortal) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await login(email.trim(), password, undefined, institutionSlug || undefined);
      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
      } else {
        queryClient.clear();
        const nextTenantId =
          res.activeTenantId ??
          (res.user?.isPlatformAdmin
            ? null
            : res.user?.memberships?.[0]?.tenantId ?? null);
        navigate(getDefaultLandingRoute(res.user ?? null, nextTenantId), { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaChallengeToken || invalidInstitutionPortal) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await verifyMfa(
        mfaChallengeToken,
        mfaCode.trim(),
        institutionSlug || undefined,
      );
      queryClient.clear();
      const nextTenantId =
        res.activeTenantId ??
        (res.user?.isPlatformAdmin
          ? null
          : res.user?.memberships?.[0]?.tenantId ?? null);
      navigate(getDefaultLandingRoute(res.user ?? null, nextTenantId), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code');
    } finally {
      setSubmitting(false);
    }
  }

  if (!isLoading && isAuthenticated && user) {
    if (!institutionSlug) {
      return <Navigate to={getDefaultLandingRoute(user, activeTenantId)} replace />;
    }
    if (!institutionQuery.isLoading && brand && userBelongsToRequestedInstitution) {
      return <Navigate to={getDefaultLandingRoute(user, activeTenantId)} replace />;
    }
  }

  const isDev = import.meta.env.DEV;
  const sessionMismatch = Boolean(
    !isLoading &&
      isAuthenticated &&
      user &&
      institutionSlug &&
      brand &&
      !userBelongsToRequestedInstitution,
  );

  const devAccounts = [
    {
      label: 'Super Admin',
      email: 'superadmin@zamedu.zm',
      password: 'ZameduAdmin#2026!',
      slugs: [] as string[],
    },
    {
      label: 'Tenant Owner (Lusaka)',
      email: 'owner@lusakaheritage.edu.zm',
      password: 'HeritageOwner#2026!',
      slugs: ['lusaka-heritage-academy'],
    },
    {
      label: 'Lubono College (Admin)',
      email: 'lubonocollege24@gmail.com',
      password: 'Lubono#2026!',
      slugs: ['lubono-college-business-education'],
    },
    {
      label: 'LCBE Student Portal',
      email: 'mwape.banda@student.lubonocollege.edu.zm',
      password: 'StudentLCBE#2026!',
      slugs: ['lubono-college-business-education'],
    },
    {
      label: 'Pinnacle College (Admin)',
      email: 'pinnaclecollegebat@gmail.com',
      password: 'Pinnacle#2026!',
      slugs: ['pinnacle-college-business-technology'],
    },
    {
      label: 'PCBT Student Portal',
      email: 'chileshe.phiri@student.pinnaclecollege.edu.zm',
      password: 'StudentPCBT#2026!',
      slugs: ['pinnacle-college-business-technology'],
    },
    {
      label: 'Parent Portal',
      email: 'grace.banda@example.zm',
      password: 'ParentPortal#2026!',
      slugs: ['lusaka-heritage-academy'],
    },
    {
      label: 'Teacher Portal',
      email: 'k.mwila@lusakaheritage.edu.zm',
      password: 'TeacherPortal#2026!',
      slugs: ['lusaka-heritage-academy'],
    },
    {
      label: 'Student Portal',
      email: 'natasha.banda@student.lusakaheritage.edu.zm',
      password: 'StudentPortal#2026!',
      slugs: ['lusaka-heritage-academy'],
    },
  ];
  const visibleDevAccounts = institutionSlug
    ? devAccounts.filter((a) => a.slugs.includes(institutionSlug))
    : devAccounts;

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F8FAFC] px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl text-white shadow-md"
            style={{ backgroundColor: brand?.primaryColor || '#173B65' }}
          >
            <GraduationCap className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#172033]">
            {brand ? brand.name : 'Sign in to ZAMEDU'}
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B]">
            {brand
              ? brand.motto || 'Sign in to the Institution Portal · Powered by kk'
              : 'Multi-Tenant School & Education Management Platform'}
          </p>
        </div>

        <Card className="p-6 sm:p-8">
          {invalidInstitutionPortal && (
            <Alert variant="error" className="mb-5">
              This institution login portal link is invalid or inactive. Please return to your
              institution&apos;s website and use the official login button.
            </Alert>
          )}

          {apiUnavailable && (
            <Alert variant="error" className="mb-5">
              Unable to reach the authentication server right now. Please ensure the API server is
              running and try again.
            </Alert>
          )}

          {sessionMismatch && brand && user && (
            <div className="mb-5 space-y-3">
              <Alert variant="warning">
                You are currently signed in as <strong>{user.email}</strong>, which does not belong
                to <strong>{brand.name}</strong>. Sign out first to access this institution&apos;s
                SMS portal.
              </Alert>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => navigate(getDefaultLandingRoute(user, activeTenantId))}
                >
                  Return to My Portal
                </Button>
                <Button
                  type="button"
                  className="flex-1"
                  onClick={async () => {
                    await logout();
                    queryClient.clear();
                    setError(null);
                  }}
                >
                  Sign Out &amp; Continue
                </Button>
              </div>
            </div>
          )}

          {error && (
            <Alert variant="error" className="mb-5">
              {error}
            </Alert>
          )}

          {!mfaChallengeToken ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <Input
                label="Email Address"
                type="email"
                autoComplete="email"
                placeholder={brand ? `name@${brand.slug}.edu.zm` : 'superadmin@zamedu.zm'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={invalidInstitutionPortal || sessionMismatch}
              />
              <Input
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={invalidInstitutionPortal || sessionMismatch}
              />
              <Button
                type="submit"
                className="w-full"
                size="lg"
                isLoading={submitting}
                disabled={invalidInstitutionPortal || sessionMismatch}
              >
                <Lock className="h-4 w-4" />
                {brand ? `Sign In to ${brand.name}` : 'Sign In Securely'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <Alert variant="info">
                Enter the 6-digit verification code from your authenticator app to complete login.
              </Alert>
              <Input
                label="Authenticator Code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                required
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setMfaChallengeToken(null);
                    setMfaCode('');
                  }}
                >
                  Back
                </Button>
                <Button type="submit" className="flex-1" isLoading={submitting}>
                  Verify Code
                </Button>
              </div>
            </form>
          )}

          {isDev && !mfaChallengeToken && !sessionMismatch && visibleDevAccounts.length > 0 && (
            <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#173B65]">
                <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
                {brand ? `${brand.name} Demo Accounts` : 'Local Development Seed Accounts'}
              </div>
              <div className="mt-2 space-y-1.5 text-xs text-[#64748B]">
                {visibleDevAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.password);
                      setError(null);
                    }}
                    className="block w-full rounded px-2 py-1 text-left hover:bg-slate-200/70"
                  >
                    <span className="font-medium text-[#172033]">{acc.label}:</span> {acc.email}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>

        <p className="mt-6 text-center text-xs text-[#64748B]">
          {brand
            ? `Restricted portal: only authorised ${brand.name} accounts may sign in here.`
            : 'Protected by Argon2id, Refresh Token Rotation, RBAC & PostgreSQL Row-Level Security'}
        </p>
      </div>
    </div>
  );
}
