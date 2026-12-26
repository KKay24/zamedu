import { InstitutionType, PERMISSIONS, SYSTEM_ROLE_CODES, type PortalType } from '@zamedu/types';
import type { UserAccessProfile } from '@/lib/navigation-access';

export interface PortalMeta {
  type: PortalType;
  label: string;
  badgeText: string;
  badgeClass: string;
  homeRoute: string;
  description: string;
}

export function isTertiaryInstitutionType(type?: InstitutionType | string | null): boolean {
  return type === 'COLLEGE' || type === 'UNIVERSITY' || type === 'VOCATIONAL';
}

export function isEceInstitutionType(type?: InstitutionType | string | null): boolean {
  return type === 'ECE';
}

export function resolveActivePortal(access: UserAccessProfile): PortalMeta {
  if (access.isPlatformAdmin) {
    return {
      type: 'SUPER_ADMIN',
      label: 'Super Admin Portal',
      badgeText: 'Super Admin Scope',
      badgeClass: 'bg-[#173B65] text-white',
      homeRoute: '/',
      description: 'Multi-tenant SaaS governance, billing, health & security',
    };
  }

  const hasInstitutionAdminAccess = access.hasAnyPermission(
    PERMISSIONS.TENANT_UPDATE,
    PERMISSIONS.INSTITUTION_CREATE,
    PERMISSIONS.INSTITUTION_UPDATE,
    PERMISSIONS.ROLE_MANAGE,
    PERMISSIONS.ADMISSIONS_MANAGE,
    PERMISSIONS.FINANCE_READ,
    PERMISSIONS.ACADEMICS_MANAGE,
    PERMISSIONS.STUDENTS_REGISTRATION_APPROVE,
  );

  if (hasInstitutionAdminAccess) {
    return {
      type: 'TENANT_OWNER',
      label: 'Institution Console',
      badgeText: access.primaryRoleLabel,
      badgeClass: 'bg-blue-100 text-[#173B65]',
      homeRoute: '/',
      description: 'Institution operations, admissions, academics & finance',
    };
  }

  if (access.hasAnyRole(SYSTEM_ROLE_CODES.PARENT, SYSTEM_ROLE_CODES.GUARDIAN)) {
    return {
      type: 'PARENT',
      label: 'Parent Portal',
      badgeText: 'Parent (Unlimited)',
      badgeClass: 'bg-teal-100 text-teal-800',
      homeRoute: '/portal/parent',
      description: 'Linked children, attendance, results, report cards & fees',
    };
  }

  if (access.hasAnyRole(SYSTEM_ROLE_CODES.STUDENT)) {
    return {
      type: 'STUDENT',
      label: 'Student Portal',
      badgeText: 'Student Portal',
      badgeClass: 'bg-indigo-100 text-indigo-800',
      homeRoute: '/portal/student',
      description: 'Personal timetable, results, attendance & academic resources',
    };
  }

  if (
    access.hasAnyRole(
      SYSTEM_ROLE_CODES.TEACHER,
      SYSTEM_ROLE_CODES.LECTURER,
      SYSTEM_ROLE_CODES.DEPARTMENT_HEAD,
    )
  ) {
    return {
      type: 'TEACHER',
      label: 'Teacher Portal',
      badgeText: access.primaryRoleLabel,
      badgeClass: 'bg-emerald-100 text-emerald-800',
      homeRoute: '/portal/teacher',
      description: 'Assigned classes, timetable, attendance & marking',
    };
  }

  return {
    type: 'TENANT_OWNER',
    label: 'Staff Console',
    badgeText: access.primaryRoleLabel,
    badgeClass: 'bg-slate-100 text-slate-700',
    homeRoute: '/',
    description: 'Authorised institutional staff workspace',
  };
}
