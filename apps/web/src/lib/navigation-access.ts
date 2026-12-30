import {
  Award,
  ArrowLeftRight,
  Banknote,
  BarChart3,
  Bell,
  BookOpen,
  BookOpenCheck,
  Building2,
  CalendarCheck2,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileText,
  GraduationCap,
  HeartHandshake,
  Layers,
  LayoutDashboard,
  Library,
  Rocket,
  ScrollText,
  Settings2,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { PERMISSIONS, SYSTEM_ROLE_CODES, type AuthUserSummary } from '@zamedu/types';
import type React from 'react';

export interface UserAccessProfile {
  isPlatformAdmin: boolean;
  permissions: Set<string>;
  roleCodes: Set<string>;
  primaryRoleLabel: string;
  hasAnyPermission: (...codes: string[]) => boolean;
  hasAnyRole: (...codes: string[]) => boolean;
}

export interface NavItemConfig {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  isVisible: (access: UserAccessProfile) => boolean;
}

export interface NavSectionConfig {
  id: string;
  title: string;
  items: NavItemConfig[];
}

export function buildUserAccessProfile(
  user: AuthUserSummary | null,
  activeTenantId: string | null,
  activeInstitutionId: string | null = null,
): UserAccessProfile {
  if (!user) {
    return {
      isPlatformAdmin: false,
      permissions: new Set(),
      roleCodes: new Set(),
      primaryRoleLabel: 'Guest',
      hasAnyPermission: () => false,
      hasAnyRole: () => false,
    };
  }

  const tenantMemberships = activeTenantId
    ? user.memberships.filter((m) => m.tenantId === activeTenantId)
    : user.memberships;

  const exactInstMemberships = activeInstitutionId
    ? tenantMemberships.filter(
        (m) => m.institutionId === activeInstitutionId || m.institutionId === null,
      )
    : tenantMemberships;

  const scopedMemberships =
    exactInstMemberships.length > 0
      ? exactInstMemberships
      : tenantMemberships.length > 0
        ? tenantMemberships
        : user.memberships;

  const permissions = new Set<string>();
  const roleCodes = new Set<string>(user.platformRoles ?? []);
  let primaryRoleLabel = user.isPlatformAdmin ? 'Platform Admin' : 'Member';

  for (const m of scopedMemberships) {
    for (const p of m.permissions ?? []) permissions.add(p);
    for (const r of m.roles ?? []) {
      roleCodes.add(r.code);
      if (!user.isPlatformAdmin && primaryRoleLabel === 'Member') {
        primaryRoleLabel = r.name;
      }
    }
  }

  if (user.platformRoles?.includes(SYSTEM_ROLE_CODES.SUPER_ADMIN)) {
    primaryRoleLabel = 'Super Admin';
  }

  const isSuperAdmin =
    user.isPlatformAdmin &&
    (user.platformRoles.length === 0 || user.platformRoles.includes(SYSTEM_ROLE_CODES.SUPER_ADMIN));

  return {
    isPlatformAdmin: user.isPlatformAdmin,
    permissions,
    roleCodes,
    primaryRoleLabel,
    hasAnyPermission: (...codes: string[]) =>
      isSuperAdmin || codes.some((code) => permissions.has(code)),
    hasAnyRole: (...codes: string[]) => codes.some((code) => roleCodes.has(code)),
  };
}

export function getDefaultLandingRoute(
  user: AuthUserSummary | null,
  activeTenantId: string | null = null,
): string {
  if (!user) return '/login';
  const access = buildUserAccessProfile(user, activeTenantId);
  if (access.isPlatformAdmin) return '/';

  // Dedicated role portals for Parent, Student, and Teacher personas
  const hasAdminDashboardAccess = access.hasAnyPermission(
    PERMISSIONS.TENANT_UPDATE,
    PERMISSIONS.INSTITUTION_CREATE,
    PERMISSIONS.INSTITUTION_UPDATE,
    PERMISSIONS.ROLE_MANAGE,
    PERMISSIONS.ADMISSIONS_MANAGE,
    PERMISSIONS.FINANCE_READ,
    PERMISSIONS.ACADEMICS_MANAGE,
  );

  if (!hasAdminDashboardAccess) {
    if (access.hasAnyRole(SYSTEM_ROLE_CODES.PARENT, SYSTEM_ROLE_CODES.GUARDIAN)) {
      return '/portal/parent';
    }
    if (access.hasAnyRole(SYSTEM_ROLE_CODES.STUDENT)) {
      return '/portal/student';
    }
    if (
      access.hasAnyRole(
        SYSTEM_ROLE_CODES.TEACHER,
        SYSTEM_ROLE_CODES.LECTURER,
        SYSTEM_ROLE_CODES.DEPARTMENT_HEAD,
      )
    ) {
      return '/portal/teacher';
    }
  }

  return '/';
}

export const NAV_SECTIONS: NavSectionConfig[] = [
  {
    id: 'portals',
    title: 'My Portal',
    items: [
      {
        to: '/portal/parent',
        label: 'Parent Portal',
        icon: HeartHandshake,
        isVisible: (a) => a.hasAnyRole(SYSTEM_ROLE_CODES.PARENT, SYSTEM_ROLE_CODES.GUARDIAN),
      },
      {
        to: '/portal/teacher',
        label: 'Teacher Portal',
        icon: UserCheck,
        isVisible: (a) =>
          a.hasAnyRole(
            SYSTEM_ROLE_CODES.TEACHER,
            SYSTEM_ROLE_CODES.LECTURER,
            SYSTEM_ROLE_CODES.DEPARTMENT_HEAD,
          ),
      },
      {
        to: '/portal/student',
        label: 'Student Portal',
        icon: GraduationCap,
        isVisible: (a) => a.hasAnyRole(SYSTEM_ROLE_CODES.STUDENT),
      },
    ],
  },
  {
    id: 'governance',
    title: 'Platform & Administration',
    items: [
      {
        to: '/',
        label: 'Overview Dashboard',
        icon: LayoutDashboard,
        end: true,
        isVisible: (a) =>
          a.isPlatformAdmin ||
          a.hasAnyPermission(
            PERMISSIONS.PLATFORM_DASHBOARD_VIEW,
            PERMISSIONS.TENANT_UPDATE,
            PERMISSIONS.INSTITUTION_UPDATE,
            PERMISSIONS.ROLE_MANAGE,
            PERMISSIONS.ADMISSIONS_MANAGE,
            PERMISSIONS.FINANCE_READ,
            PERMISSIONS.ACADEMICS_MANAGE,
          ),
      },
      {
        to: '/tenants',
        label: 'Organisations',
        icon: Layers,
        isVisible: (a) =>
          a.isPlatformAdmin || a.hasAnyPermission(PERMISSIONS.PLATFORM_TENANTS_READ),
      },
      {
        to: '/institutions',
        label: 'Institutions & Campuses',
        icon: Building2,
        isVisible: (a) => a.isPlatformAdmin,
      },
      {
        to: '/onboarding',
        label: 'Institution Onboarding',
        icon: Rocket,
        isVisible: (a) => a.isPlatformAdmin,
      },
      {
        to: '/access-control',
        label: 'Roles & Permissions',
        icon: ShieldCheck,
        isVisible: (a) =>
          a.isPlatformAdmin || a.hasAnyPermission(PERMISSIONS.ROLE_READ, PERMISSIONS.ROLE_MANAGE),
      },
      {
        to: '/audit-logs',
        label: 'Audit Logs',
        icon: ScrollText,
        isVisible: (a) => a.isPlatformAdmin,
      },
    ],
  },
  {
    id: 'students-academics',
    title: 'Students & Academics',
    items: [
      {
        to: '/students',
        label: 'Students & Guardians',
        icon: Users,
        isVisible: (a) =>
          !a.isPlatformAdmin &&
          a.hasAnyPermission(PERMISSIONS.STUDENT_READ, PERMISSIONS.STUDENT_WRITE),
      },
      {
        to: '/admissions',
        label: 'Admissions',
        icon: ClipboardList,
        isVisible: (a) =>
          !a.isPlatformAdmin &&
          a.hasAnyPermission(
            PERMISSIONS.ADMISSIONS_MANAGE,
            PERMISSIONS.ADMISSIONS_APPLICATION_VIEW,
          ),
      },
      {
        to: '/registrations',
        label: 'Registrations',
        icon: ClipboardCheck,
        isVisible: (a) =>
          !a.isPlatformAdmin &&
          a.hasAnyPermission(
            PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
            PERMISSIONS.ADMISSIONS_MANAGE,
          ),
      },
      {
        to: '/enrolments',
        label: 'Enrolment & Courses',
        icon: BookOpenCheck,
        isVisible: (a) =>
          !a.isPlatformAdmin &&
          a.hasAnyPermission(
            PERMISSIONS.STUDENTS_ENROLMENT_MANAGE,
            PERMISSIONS.ENROLLMENT_MANAGE,
            PERMISSIONS.ACADEMICS_MANAGE,
          ),
      },
      {
        to: '/transfers',
        label: 'Transfers & Movement',
        icon: ArrowLeftRight,
        isVisible: (a) =>
          !a.isPlatformAdmin &&
          a.hasAnyPermission(
            PERMISSIONS.STUDENTS_ENROLMENT_MANAGE,
            PERMISSIONS.STUDENT_WRITE,
          ),
      },
      {
        to: '/admissions-reports',
        label: 'Admissions Reports',
        icon: BarChart3,
        isVisible: (a) =>
          !a.isPlatformAdmin &&
          a.hasAnyPermission(
            PERMISSIONS.ADMISSIONS_MANAGE,
            PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW,
            PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE,
            PERMISSIONS.STUDENTS_REGISTRATION_VERIFY,
            PERMISSIONS.STUDENTS_REGISTRATION_APPROVE,
            PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE,
            PERMISSIONS.FINANCE_READ,
          ),
      },
      {
        to: '/admissions-config',
        label: 'Registration Config',
        icon: Settings2,
        isVisible: (a) =>
          !a.isPlatformAdmin &&
          a.hasAnyPermission(
            PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE,
            PERMISSIONS.STUDENTS_NUMBERING_CONFIGURE,
          ),
      },
      {
        to: '/academics',
        label: 'Academic Structure',
        icon: BookOpen,
        isVisible: (a) => !a.isPlatformAdmin && a.hasAnyPermission(PERMISSIONS.ACADEMICS_MANAGE),
      },
      {
        to: '/curriculum-timetables',
        label: 'Curriculum & Timetables',
        icon: CalendarClock,
        isVisible: (a) => !a.isPlatformAdmin && a.hasAnyPermission(PERMISSIONS.ACADEMICS_MANAGE),
      },
      {
        to: '/attendance',
        label: 'Attendance',
        icon: CalendarCheck2,
        isVisible: (a) =>
          !a.isPlatformAdmin &&
          a.hasAnyPermission(PERMISSIONS.ATTENDANCE_MANAGE, PERMISSIONS.ATTENDANCE_APPROVE),
      },
      {
        to: '/exams-grading',
        label: 'Exams & Grading',
        icon: Award,
        isVisible: (a) =>
          !a.isPlatformAdmin &&
          a.hasAnyPermission(PERMISSIONS.ASSESSMENTS_MANAGE, PERMISSIONS.ASSESSMENTS_APPROVE),
      },
      {
        to: '/report-cards',
        label: 'Report Cards & Promotion',
        icon: FileText,
        isVisible: (a) =>
          !a.isPlatformAdmin &&
          a.hasAnyPermission(PERMISSIONS.REPORT_CARDS_MANAGE, PERMISSIONS.PROMOTION_MANAGE),
      },
      {
        to: '/library',
        label: 'E-Library',
        icon: Library,
        isVisible: (a) =>
          !a.isPlatformAdmin && a.hasAnyPermission(PERMISSIONS.LIBRARY_ACCESS),
      },
    ],
  },
  {
    id: 'finance',
    title: 'Finance & School Fees',
    items: [
      {
        to: '/finance',
        label: 'Finance & School Fees',
        icon: Banknote,
        isVisible: (a) =>
          !a.isPlatformAdmin &&
          a.hasAnyPermission(
            PERMISSIONS.FINANCE_READ,
            PERMISSIONS.FINANCE_WRITE,
            PERMISSIONS.FINANCE_REFUND_APPROVE,
          ),
      },
    ],
  },
  {
    id: 'communications',
    title: 'Communications',
    items: [
      {
        to: '/notifications',
        label: 'Notifications & Notices',
        icon: Bell,
        isVisible: () => true,
      },
    ],
  },
  {
    id: 'saas',
    title: 'SaaS Operations',
    items: [
      {
        to: '/saas-billing',
        label: 'SaaS Billing & Integrations',
        icon: CreditCard,
        isVisible: (a) =>
          a.isPlatformAdmin || a.hasAnyPermission(PERMISSIONS.PLATFORM_PLANS_MANAGE),
      },
    ],
  },
];

export function isStudentPortalPersona(access: UserAccessProfile): boolean {
  if (access.isPlatformAdmin) return false;
  const hasStaffOrOtherPortal =
    access.hasAnyRole(
      SYSTEM_ROLE_CODES.INSTITUTION_OWNER,
      SYSTEM_ROLE_CODES.SCHOOL_ADMIN,
      SYSTEM_ROLE_CODES.HEADTEACHER,
      SYSTEM_ROLE_CODES.DEPUTY_HEADTEACHER,
      SYSTEM_ROLE_CODES.ADMISSIONS_OFFICER,
      SYSTEM_ROLE_CODES.REGISTRAR,
      SYSTEM_ROLE_CODES.BURSAR,
      SYSTEM_ROLE_CODES.ACCOUNTANT,
      SYSTEM_ROLE_CODES.TEACHER,
      SYSTEM_ROLE_CODES.LECTURER,
      SYSTEM_ROLE_CODES.DEPARTMENT_HEAD,
      SYSTEM_ROLE_CODES.LIBRARIAN,
      SYSTEM_ROLE_CODES.SCHOOL_NURSE,
      SYSTEM_ROLE_CODES.RECEPTIONIST,
      SYSTEM_ROLE_CODES.PARENT,
      SYSTEM_ROLE_CODES.GUARDIAN,
    ) ||
    access.hasAnyPermission(
      PERMISSIONS.ACADEMICS_MANAGE,
      PERMISSIONS.ADMISSIONS_MANAGE,
      PERMISSIONS.FINANCE_READ,
      PERMISSIONS.STUDENT_WRITE,
      PERMISSIONS.ROLE_MANAGE,
    );
  return access.hasAnyRole(SYSTEM_ROLE_CODES.STUDENT) && !hasStaffOrOtherPortal;
}

export function getVisibleNavSections(access: UserAccessProfile): NavSectionConfig[] {
  if (isStudentPortalPersona(access)) {
    return [
      {
        id: 'student-portal',
        title: 'Student Portal',
        items: [
          {
            to: '/portal/student',
            label: 'Dashboard',
            icon: LayoutDashboard,
            end: true,
            isVisible: () => true,
          },
          {
            to: '/portal/student?section=academics',
            label: 'My Academics',
            icon: BookOpen,
            isVisible: () => true,
          },
          {
            to: '/portal/student?section=assignments',
            label: 'Assignments & Homework',
            icon: ClipboardList,
            isVisible: () => true,
          },
          {
            to: '/portal/student?section=timetable',
            label: 'Timetable & Calendar',
            icon: CalendarClock,
            isVisible: () => true,
          },
          {
            to: '/portal/student?section=attendance',
            label: 'Attendance',
            icon: CalendarCheck2,
            isVisible: () => true,
          },
          {
            to: '/portal/student?section=results',
            label: 'Examinations & Results',
            icon: Award,
            isVisible: () => true,
          },
          {
            to: '/library',
            label: 'E-Library',
            icon: Library,
            isVisible: () => true,
          },
          {
            to: '/portal/student?section=finance',
            label: 'Fees & Finance',
            icon: Banknote,
            isVisible: () => true,
          },
        ],
      },
    ];
  }

  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => item.isVisible(access)),
  })).filter((section) => section.items.length > 0);
}

export function canAccessPath(pathname: string, access: UserAccessProfile): boolean {
  const normalized = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      if (item.to === normalized) {
        return item.isVisible(access);
      }
    }
  }
  return true;
}
