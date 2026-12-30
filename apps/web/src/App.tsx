import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import {
  buildUserAccessProfile,
  canAccessPath,
  getDefaultLandingRoute,
} from '@/lib/navigation-access';
import { AppShell } from '@/components/layout/AppShell';
import { LoadingState } from '@/components/ui/primitives';
import {
  AcademicsPage,
  AccessControlPage,
  AdmissionsPage,
  AttendancePage,
  AuditLogsPage,
  CurriculumTimetablePage,
  DashboardPage,
  ExamsGradingPage,
  FinancePage,
  InstitutionsPage,
  LoginPage,
  NotificationsPage,
  OnboardingWizardPage,
  ParentPortalPage,
  ReportCardsPage,
  SaasOpsPage,
  StudentPortalPage,
  StudentsPage,
  TeacherPortalPage,
  TenantsPage,
} from '@/pages';

const PublicApplicationWizardPage = lazy(() =>
  import('@/pages/public/PublicApplicationWizardPage').then((m) => ({
    default: m.PublicApplicationWizardPage,
  })),
);
const RegistrationsPage = lazy(() =>
  import('@/pages/students/RegistrationsPage').then((m) => ({ default: m.RegistrationsPage })),
);
const TransfersPage = lazy(() =>
  import('@/pages/students/TransfersPage').then((m) => ({ default: m.TransfersPage })),
);
const AdmissionsReportsPage = lazy(() =>
  import('@/pages/students/AdmissionsReportsPage').then((m) => ({
    default: m.AdmissionsReportsPage,
  })),
);
const EnrolmentConsolePage = lazy(() =>
  import('@/pages/academics/EnrolmentConsolePage').then((m) => ({
    default: m.EnrolmentConsolePage,
  })),
);
const RegistrationConfigPage = lazy(() =>
  import('@/pages/platform/RegistrationConfigPage').then((m) => ({
    default: m.RegistrationConfigPage,
  })),
);
const LibraryPage = lazy(() =>
  import('@/pages/library/LibraryPage').then((m) => ({
    default: m.LibraryPage,
  })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: 1,
    },
  },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, activeTenantId, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoadingState label="Restoring secure session..." />
      </div>
    );
  }
  if (!isAuthenticated) {
    const lastSlug = localStorage.getItem('zamedu_last_institution_slug');
    const loginUrl = lastSlug
      ? `/login?institution=${encodeURIComponent(lastSlug)}`
      : '/login';
    return <Navigate to={loginUrl} replace />;
  }
  const access = buildUserAccessProfile(user, activeTenantId);
  if (!canAccessPath(location.pathname, access)) {
    const fallback = getDefaultLandingRoute(user, activeTenantId);
    if (fallback !== location.pathname) {
      return <Navigate to={fallback} replace />;
    }
  }
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/apply/:institutionSlug"
              element={
                <Suspense
                  fallback={
                    <div className="flex min-h-screen items-center justify-center">
                      <LoadingState label="Loading application wizard..." />
                    </div>
                  }
                >
                  <PublicApplicationWizardPage />
                </Suspense>
              }
            />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="tenants" element={<TenantsPage />} />
              <Route path="institutions" element={<InstitutionsPage />} />
              <Route path="onboarding" element={<OnboardingWizardPage />} />
              <Route path="access-control" element={<AccessControlPage />} />
              <Route path="audit-logs" element={<AuditLogsPage />} />
              <Route path="students" element={<StudentsPage />} />
              <Route path="admissions" element={<AdmissionsPage />} />
              <Route
                path="registrations"
                element={
                  <Suspense fallback={<LoadingState label="Loading registrations..." />}>
                    <RegistrationsPage />
                  </Suspense>
                }
              />
              <Route
                path="enrolments"
                element={
                  <Suspense fallback={<LoadingState label="Loading enrolment console..." />}>
                    <EnrolmentConsolePage />
                  </Suspense>
                }
              />
              <Route
                path="transfers"
                element={
                  <Suspense fallback={<LoadingState label="Loading transfers..." />}>
                    <TransfersPage />
                  </Suspense>
                }
              />
              <Route
                path="admissions-reports"
                element={
                  <Suspense fallback={<LoadingState label="Loading reports..." />}>
                    <AdmissionsReportsPage />
                  </Suspense>
                }
              />
              <Route
                path="admissions-config"
                element={
                  <Suspense fallback={<LoadingState label="Loading configuration..." />}>
                    <RegistrationConfigPage />
                  </Suspense>
                }
              />
              <Route path="academics" element={<AcademicsPage />} />
              <Route path="curriculum-timetables" element={<CurriculumTimetablePage />} />
              <Route path="attendance" element={<AttendancePage />} />
              <Route path="exams-grading" element={<ExamsGradingPage />} />
              <Route path="report-cards" element={<ReportCardsPage />} />
              <Route
                path="library"
                element={
                  <Suspense fallback={<LoadingState label="Loading E-Library..." />}>
                    <LibraryPage />
                  </Suspense>
                }
              />
              <Route path="finance" element={<FinancePage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="portal/parent" element={<ParentPortalPage />} />
              <Route path="portal/teacher" element={<TeacherPortalPage />} />
              <Route path="portal/student" element={<StudentPortalPage />} />
              <Route path="saas-billing" element={<SaasOpsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
