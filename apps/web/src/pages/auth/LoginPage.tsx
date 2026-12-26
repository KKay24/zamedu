import React, { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { getDefaultLandingRoute } from '@/lib/navigation-access';
import { Alert, Button, Card, Input } from '@/components/ui/primitives';

export function LoginPage() {
  const { user, activeTenantId, isAuthenticated, isLoading, login, verifyMfa } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const institutionSlug = searchParams.get('institution')?.trim() || '';

  const institutionQuery = useQuery<{
    name: string;
    motto: string | null;
    primaryColor: string;
  }>({
    queryKey: ['login-institution-brand', institutionSlug],
    queryFn: async () => {
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';
      const res = await fetch(
        `${apiBase}/admissions/public/${encodeURIComponent(institutionSlug)}`,
      );
      if (!res.ok) throw new Error('Institution not found');
      return res.json();
    },
    enabled: Boolean(institutionSlug),
    retry: false,
  });
  const brand = institutionQuery.data ?? null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await login(email.trim(), password);
      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
      } else {
        queryClient.clear();
        const nextTenantId = res.user?.isPlatformAdmin
          ? null
          : res.user?.memberships?.[0]?.tenantId ?? null;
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
    if (!mfaChallengeToken) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await verifyMfa(mfaChallengeToken, mfaCode.trim());
      queryClient.clear();
      const nextTenantId = res.user?.isPlatformAdmin
        ? null
        : res.user?.memberships?.[0]?.tenantId ?? null;
      navigate(getDefaultLandingRoute(res.user ?? null, nextTenantId), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code');
    } finally {
      setSubmitting(false);
    }
  }

  if (!isLoading && isAuthenticated && user) {
    return <Navigate to={getDefaultLandingRoute(user, activeTenantId)} replace />;
  }

  const isDev = import.meta.env.DEV;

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
              ? brand.motto || 'Sign in to the Institution Portal · Powered by ZAMEDU'
              : 'Multi-Tenant School & Education Management Platform'}
          </p>
        </div>

        <Card className="p-6 sm:p-8">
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
                placeholder="superadmin@zamedu.zm"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Input
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Button type="submit" className="w-full" size="lg" isLoading={submitting}>
                <Lock className="h-4 w-4" />
                Sign In Securely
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

          {isDev && !mfaChallengeToken && (
            <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#173B65]">
                <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
                Local Development Seed Accounts
              </div>
              <div className="mt-2 space-y-1.5 text-xs text-[#64748B]">
                <button
                  type="button"
                  onClick={() => {
                    setEmail('superadmin@zamedu.zm');
                    setPassword('ZameduAdmin#2026!');
                  }}
                  className="block w-full rounded px-2 py-1 text-left hover:bg-slate-200/70"
                >
                  <span className="font-medium text-[#172033]">Super Admin:</span>{' '}
                  superadmin@zamedu.zm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('owner@lusakaheritage.edu.zm');
                    setPassword('HeritageOwner#2026!');
                  }}
                  className="block w-full rounded px-2 py-1 text-left hover:bg-slate-200/70"
                >
                  <span className="font-medium text-[#172033]">Tenant Owner (Lusaka):</span>{' '}
                  owner@lusakaheritage.edu.zm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('lubonocollege24@gmail.com');
                    setPassword('Lubono#2026!');
                  }}
                  className="block w-full rounded px-2 py-1 text-left hover:bg-slate-200/70"
                >
                  <span className="font-medium text-[#172033]">Lubono College (Luanshya):</span>{' '}
                  lubonocollege24@gmail.com
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('mwape.banda@student.lubonocollege.edu.zm');
                    setPassword('StudentLCBE#2026!');
                  }}
                  className="block w-full rounded px-2 py-1 text-left hover:bg-slate-200/70"
                >
                  <span className="font-medium text-[#172033]">LCBE Student Portal:</span>{' '}
                  mwape.banda@student.lubonocollege.edu.zm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('grace.banda@example.zm');
                    setPassword('ParentPortal#2026!');
                  }}
                  className="block w-full rounded px-2 py-1 text-left hover:bg-slate-200/70"
                >
                  <span className="font-medium text-[#172033]">Parent Portal:</span>{' '}
                  grace.banda@example.zm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('k.mwila@lusakaheritage.edu.zm');
                    setPassword('TeacherPortal#2026!');
                  }}
                  className="block w-full rounded px-2 py-1 text-left hover:bg-slate-200/70"
                >
                  <span className="font-medium text-[#172033]">Teacher Portal:</span>{' '}
                  k.mwila@lusakaheritage.edu.zm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('natasha.banda@student.lusakaheritage.edu.zm');
                    setPassword('StudentPortal#2026!');
                  }}
                  className="block w-full rounded px-2 py-1 text-left hover:bg-slate-200/70"
                >
                  <span className="font-medium text-[#172033]">Student Portal:</span>{' '}
                  natasha.banda@student.lusakaheritage.edu.zm
                </button>
              </div>
            </div>
          )}
        </Card>

        <p className="mt-6 text-center text-xs text-[#64748B]">
          Protected by Argon2id, Refresh Token Rotation, RBAC & PostgreSQL Row-Level Security
        </p>
      </div>
    </div>
  );
}
