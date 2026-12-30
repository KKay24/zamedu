import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCheck,
  ChevronRight,
  GraduationCap,
  LogOut,
  Menu,
  Rocket,
  Users,
  X,
  Lock,
} from 'lucide-react';
import { PERMISSIONS } from '@zamedu/types';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/cn';
import {
  buildUserAccessProfile,
  getDefaultLandingRoute,
  getVisibleNavSections,
} from '@/lib/navigation-access';
import { getLearnerTerminology } from '@/lib/institution-terminology';
import {
  isTertiaryInstitutionType,
  resolveActivePortal,
} from '@/config/navigation/portal-navigation';
import { Alert, Badge, Button, Input, Modal } from '@/components/ui/primitives';

export function AppShell() {
  const {
    user,
    logout,
    api,
    activeTenantId,
    activeInstitutionId,
    switchContext,
    refreshProfile,
  } = useAuth();
  const queryClient = useQueryClient();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [mfaModalOpen, setMfaModalOpen] = useState(false);
  const [mfaSecret, setMfaSecret] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaStatus, setMfaStatus] = useState<{ type: 'error' | 'success'; msg: string } | null>(
    null,
  );
  const [mfaLoading, setMfaLoading] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  const access = useMemo(
    () => buildUserAccessProfile(user, activeTenantId, activeInstitutionId),
    [user, activeTenantId, activeInstitutionId],
  );
  const portalMeta = useMemo(() => resolveActivePortal(access), [access]);
  const visibleSections = useMemo(() => getVisibleNavSections(access), [access]);
  const homeRoute = useMemo(
    () => getDefaultLandingRoute(user, activeTenantId),
    [user, activeTenantId],
  );
  const canOnboard = access.isPlatformAdmin;

  const activeMembership = useMemo(() => {
    if (!user?.memberships?.length) return null;
    return (
      user.memberships.find(
        (m) =>
          m.tenantId === activeTenantId &&
          (m.institutionId ?? null) === (activeInstitutionId ?? null),
      ) ??
      user.memberships.find((m) => m.tenantId === activeTenantId) ??
      user.memberships[0] ??
      null
    );
  }, [user, activeTenantId, activeInstitutionId]);

  // Tenant-level owners (institutionId = null) fetch their primary institution name for branding
  const brandInstitutionQuery = useQuery({
    queryKey: ['shell-brand-institution', activeTenantId],
    queryFn: () => api.listInstitutions({ limit: 1 }),
    enabled:
      Boolean(user) &&
      !user?.isPlatformAdmin &&
      !activeMembership?.institutionName &&
      access.hasAnyPermission(PERMISSIONS.INSTITUTION_READ),
    retry: false,
  });

  const primaryInstitution = brandInstitutionQuery.data?.data?.[0] ?? null;

  const activeInstitutionType = user?.isPlatformAdmin
    ? null
    : activeMembership?.institutionType || primaryInstitution?.type || null;
  const terminology = useMemo(
    () => getLearnerTerminology(activeInstitutionType),
    [activeInstitutionType],
  );

  const brandName = user?.isPlatformAdmin
    ? 'ZAMEDU'
    : activeMembership?.institutionName ||
      primaryInstitution?.name ||
      activeMembership?.tenantName ||
      'ZAMEDU';

  const brandSubtitle = user?.isPlatformAdmin
    ? 'Education SaaS Platform'
    : activeMembership?.tenantName && activeMembership.tenantName !== brandName
      ? activeMembership.tenantName
      : 'Powered by kk';

  const inboxQuery = useQuery({
    queryKey: ['notifications-inbox'],
    queryFn: () => api.getInbox(),
    refetchInterval: 30_000,
    retry: false,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-inbox'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-inbox'] });
    },
  });

  const unreadCount = inboxQuery.data?.unreadCount ?? 0;
  const recentNotifications = inboxQuery.data?.notifications ?? [];

  const routeTitles: Record<string, string> = {
    '/': 'Platform Overview',
    '/tenants': 'Subscribing Organisations',
    '/institutions': 'Institutions & Campuses',
    '/onboarding': 'Institution Onboarding Wizard',
    '/access-control': 'Roles & Permissions',
    '/audit-logs': 'Security Audit Logs',
    '/students': terminology.navLabel,
    '/admissions': 'Admissions Pipeline',
    '/academics': 'Academic Structure',
    '/curriculum-timetables': 'Curriculum & Timetables',
    '/attendance': 'Attendance Management',
    '/exams-grading': 'Exams & Grading',
    '/report-cards': 'Report Cards & Promotion',
    '/finance': 'Finance & School Fees',
    '/notifications': 'Notifications & Announcements',
    '/portal/parent': 'Parent & Guardian Portal',
    '/portal/teacher': 'Teacher Portal',
    '/portal/student': 'Student Portal',
    '/saas-billing': 'SaaS Subscriptions, Integrations & Documents',
  };

  const currentTitle = routeTitles[location.pathname] ?? `${brandName} Console`;

  useEffect(() => {
    document.title = `${brandName} — ${currentTitle}`;
  }, [brandName, currentTitle]);

  async function handleStartMfaSetup() {
    setMfaStatus(null);
    setMfaLoading(true);
    try {
      const setup = await api.setupMfa();
      setMfaSecret(setup);
    } catch (err) {
      setMfaStatus({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Unable to start MFA setup',
      });
    } finally {
      setMfaLoading(false);
    }
  }

  async function handleEnableMfa(e: React.FormEvent) {
    e.preventDefault();
    setMfaStatus(null);
    setMfaLoading(true);
    try {
      await api.enableMfa(mfaCode.trim());
      await refreshProfile();
      setMfaStatus({ type: 'success', msg: 'Two-factor authentication is now active.' });
      setMfaCode('');
    } catch (err) {
      setMfaStatus({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Verification failed',
      });
    } finally {
      setMfaLoading(false);
    }
  }

  async function handleLogout() {
    const slug = !access.isPlatformAdmin
      ? activeMembership?.institutionSlug ||
        activeMembership?.tenantSlug ||
        localStorage.getItem('zamedu_last_institution_slug') ||
        null
      : null;
    if (slug) {
      localStorage.setItem('zamedu_last_institution_slug', slug);
    } else if (access.isPlatformAdmin) {
      localStorage.removeItem('zamedu_last_institution_slug');
    }
    await logout();
    navigate(slug ? `/login?institution=${encodeURIComponent(slug)}` : '/login', {
      replace: true,
    });
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#173B65] text-white">
      <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0D9488] text-white shadow-sm">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <span
            className="block truncate text-sm font-bold tracking-tight text-white"
            title={brandName}
          >
            {brandName}
          </span>
          <p className="truncate text-[11px] text-slate-300" title={brandSubtitle}>
            {brandSubtitle}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        {visibleSections.map((section, idx) => (
          <div key={section.id} className={idx > 0 ? 'mt-6' : undefined}>
            <div className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {section.id === 'governance'
                ? access.isPlatformAdmin
                  ? 'Platform Governance'
                  : 'Administration'
                : section.title}
            </div>
            <nav className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                const [itemPath, itemQuery] = item.to.split('?');
                const currentFull = `${location.pathname}${location.search}`;
                const hasQuery = Boolean(itemQuery);
                const matchesItem = hasQuery
                  ? currentFull === item.to
                  : item.to === '/portal/student'
                    ? location.pathname === '/portal/student' &&
                      (!location.search || location.search === '?section=dashboard')
                    : item.end
                      ? location.pathname === itemPath
                      : location.pathname === itemPath || location.pathname.startsWith(`${itemPath}/`);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={Boolean(item.end)}
                    onClick={() => setMobileMenuOpen(false)}
                    className={() =>
                      cn(
                        'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                        matchesItem
                          ? 'bg-white/15 text-white shadow-xs'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>
                      {item.to === '/students'
                        ? terminology.navLabel
                        : item.to === '/enrolments'
                          ? isTertiaryInstitutionType(activeInstitutionType)
                            ? 'Semester & Courses'
                            : 'Academic Enrolment'
                          : item.label}
                    </span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10 p-4">
        <div className="rounded-lg bg-white/10 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-white">
              {user?.firstName} {user?.lastName}
            </span>
            <span className="shrink-0 rounded bg-[#0D9488] px-1.5 py-0.5 text-[10px] font-semibold">
              {access.primaryRoleLabel}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-slate-300">{user?.email}</p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMfaModalOpen(true);
                setMfaSecret(null);
                setMfaStatus(null);
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-white/10 px-2 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            >
              <Lock className="h-3.5 w-3.5" />
              {user?.mfaEnabled ? 'MFA On' : 'Setup MFA'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center justify-center gap-1 rounded-md bg-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-red-500/80 hover:text-white"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation"
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X className="m-4 h-6 w-6 text-white" />
          </button>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav className="flex items-center gap-1.5 text-sm">
              <Link
                to={homeRoute}
                className="max-w-[200px] truncate font-medium text-[#64748B] hover:text-[#173B65] sm:max-w-xs"
                title={brandName}
              >
                {brandName}
              </Link>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="truncate font-semibold text-[#172033]">{currentTitle}</span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {/* Server-verified context switcher (supports multiple institutions & roles) */}
            {user?.memberships && user.memberships.length > 0 && !user.isPlatformAdmin && (
              <div className="hidden items-center gap-2 sm:flex">
                <Users className="h-4 w-4 text-[#64748B]" />
                <select
                  aria-label="Active institution and role context"
                  value={activeMembership?.id ?? ''}
                  onChange={async (e) => {
                    const target = user.memberships.find((m) => m.id === e.target.value);
                    if (!target) return;
                    await switchContext(target.tenantId, target.institutionId);
                    queryClient.clear();
                    navigate(getDefaultLandingRoute(user, target.tenantId));
                  }}
                  className="h-9 max-w-[260px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-[#172033]"
                >
                  {user.memberships.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.institutionName || m.tenantName}
                      {m.roles?.length ? ` (${m.roles.map((r) => r.name).join(', ')})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <span
              className={cn(
                'hidden rounded-full px-2.5 py-1 text-[11px] font-semibold md:inline-flex',
                portalMeta.badgeClass,
              )}
              title={portalMeta.description}
            >
              {portalMeta.badgeText}
            </span>

            {/* Live Notification Bell Dropdown */}
            <div className="relative">
              <button
                type="button"
                aria-label="Open notifications"
                onClick={() => setNotifMenuOpen((prev) => !prev)}
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#173B65]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifMenuOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="text-xs font-semibold text-[#172033]">
                      Notifications ({unreadCount} unread)
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllReadMutation.mutate()}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
                      >
                        <CheckCheck className="h-3 w-3" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {recentNotifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-[#64748B]">
                        No notifications yet.
                      </p>
                    ) : (
                      recentNotifications.slice(0, 6).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.readAt) markReadMutation.mutate(n.id);
                          }}
                          className={cn(
                            'block w-full px-4 py-3 text-left transition-colors hover:bg-slate-50',
                            !n.readAt && 'bg-blue-50/40',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-[#172033]">
                              {n.title}
                            </span>
                            {!n.readAt && (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-[#2563EB]" />
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[#64748B]">{n.body}</p>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="border-t border-slate-100 px-4 py-2.5 text-center">
                    <Link
                      to="/notifications"
                      onClick={() => setNotifMenuOpen(false)}
                      className="text-xs font-semibold text-[#173B65] hover:underline"
                    >
                      Open Notifications Center
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {canOnboard && (
              <Link to="/onboarding">
                <Button size="sm" variant="teal">
                  <Rocket className="h-3.5 w-3.5" />
                  Onboard Institution
                </Button>
              </Link>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      {/* MFA Configuration Modal */}
      <Modal
        open={mfaModalOpen}
        onClose={() => setMfaModalOpen(false)}
        title="Multi-Factor Authentication (TOTP)"
        description="Protect privileged ZAMEDU accounts with an authenticator app."
      >
        <div className="space-y-4">
          {mfaStatus && (
            <Alert variant={mfaStatus.type === 'error' ? 'error' : 'success'}>
              {mfaStatus.msg}
            </Alert>
          )}

          {user?.mfaEnabled ? (
            <Alert variant="success">
              MFA is currently enabled on your account ({user.email}).
            </Alert>
          ) : !mfaSecret ? (
            <div className="space-y-3">
              <p className="text-sm text-[#64748B]">
                Generate a time-based one-time password (TOTP) secret to pair with Google
                Authenticator, Authy, or 1Password.
              </p>
              <Button onClick={handleStartMfaSetup} isLoading={mfaLoading}>
                Generate TOTP Secret
              </Button>
            </div>
          ) : (
            <form onSubmit={handleEnableMfa} className="space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <p className="font-semibold text-[#172033]">Manual Setup Key</p>
                <p className="mt-1 break-all font-mono text-sm text-[#173B65]">
                  {mfaSecret.secret}
                </p>
                <p className="mt-2 font-semibold text-[#172033]">OTPAuth URI</p>
                <p className="mt-0.5 break-all font-mono text-[11px] text-[#64748B]">
                  {mfaSecret.otpauthUrl}
                </p>
              </div>
              <Input
                label="Enter 6-digit code from your authenticator app"
                placeholder="123456"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                required
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setMfaModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={mfaLoading}>
                  Verify & Enable MFA
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
}
