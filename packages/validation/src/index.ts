import { z } from 'zod';
import {
  AcademicCalendarType,
  Gender,
  InstitutionOwnership,
  InstitutionType,
  RoleScope,
  TenantStatus,
} from '@zamedu/types';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  mfaCode: z.string().trim().length(6).optional(),
});

export const createTenantSchema = z.object({
  name: z.string().trim().min(2, 'Organisation name is required').max(150),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
    .optional(),
  status: z.nativeEnum(TenantStatus).default(TenantStatus.ACTIVE),
  countryCode: z.string().trim().length(2).toUpperCase().default('ZM'),
  defaultCurrency: z.string().trim().length(3).toUpperCase().default('ZMW'),
  defaultTimezone: z.string().trim().min(2).max(64).default('Africa/Lusaka'),
  billingEmail: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  planCode: z.string().trim().optional(),
});

export const campusInputSchema = z.object({
  name: z.string().trim().min(2, 'Campus name is required').max(120),
  code: z
    .string()
    .trim()
    .min(2, 'Campus code is required')
    .max(24)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain letters, numbers, underscores, and hyphens'),
  isPrimary: z.boolean().default(false),
  address: z.string().trim().max(250).optional().or(z.literal('')),
  city: z.string().trim().max(100).optional().or(z.literal('')),
  province: z.string().trim().max(100).optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  email: z.string().trim().email().optional().or(z.literal('')),
});

export const institutionOnboardingSchema = z
  .object({
    tenantMode: z.enum(['NEW', 'EXISTING']).default('NEW'),
    existingTenantId: z.string().uuid().optional(),
    tenant: z
      .object({
        name: z.string().trim().min(2, 'Organisation name is required').max(150),
        slug: z
          .string()
          .trim()
          .regex(/^[a-z0-9-]+$/, 'Lowercase letters, numbers, and hyphens only')
          .optional()
          .or(z.literal('')),
        countryCode: z.string().trim().length(2).toUpperCase().default('ZM'),
        defaultCurrency: z.string().trim().length(3).toUpperCase().default('ZMW'),
        defaultTimezone: z.string().trim().min(2).default('Africa/Lusaka'),
        billingEmail: z.string().trim().email().optional().or(z.literal('')),
        phone: z.string().trim().max(40).optional().or(z.literal('')),
        planCode: z.string().trim().default('STANDARD'),
      })
      .optional(),
    institution: z.object({
      name: z.string().trim().min(2, 'Institution name is required').max(150),
      code: z
        .string()
        .trim()
        .min(2, 'Institution code is required')
        .max(24)
        .regex(/^[A-Za-z0-9_-]+$/, 'Alphanumeric, underscore, or hyphen only'),
      type: z.nativeEnum(InstitutionType),
      ownership: z.nativeEnum(InstitutionOwnership).default(InstitutionOwnership.PRIVATE),
      registrationNumber: z.string().trim().max(80).optional().or(z.literal('')),
      email: z.string().trim().email('Valid institution email required').optional().or(z.literal('')),
      phone: z.string().trim().max(40).optional().or(z.literal('')),
      website: z.string().trim().url('Must be a valid URL').optional().or(z.literal('')),
      address: z.string().trim().max(250).optional().or(z.literal('')),
      city: z.string().trim().max(100).optional().or(z.literal('')),
      province: z.string().trim().max(100).optional().or(z.literal('')),
      countryCode: z.string().trim().length(2).toUpperCase().default('ZM'),
      timezone: z.string().trim().min(2).default('Africa/Lusaka'),
      currency: z.string().trim().length(3).toUpperCase().default('ZMW'),
      academicCalendarType: z.nativeEnum(AcademicCalendarType).default(AcademicCalendarType.TERMS),
      primaryColor: z
        .string()
        .regex(/^#[0-9A-Fa-f]{6}$/, 'Valid hex color required')
        .default('#173B65'),
      secondaryColor: z
        .string()
        .regex(/^#[0-9A-Fa-f]{6}$/, 'Valid hex color required')
        .default('#2563EB'),
      motto: z.string().trim().max(180).optional().or(z.literal('')),
    }),
    campuses: z.array(campusInputSchema).min(1, 'At least one campus is required'),
    adminUser: z
      .object({
        createAdmin: z.boolean().default(true),
        firstName: z.string().trim().min(1).max(80).optional().or(z.literal('')),
        lastName: z.string().trim().min(1).max(80).optional().or(z.literal('')),
        email: z.string().trim().email().optional().or(z.literal('')),
        phone: z.string().trim().max(40).optional().or(z.literal('')),
        password: z
          .string()
          .min(10, 'Password must be at least 10 characters')
          .optional()
          .or(z.literal('')),
        roleCode: z.string().trim().default('INSTITUTION_OWNER'),
      })
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.tenantMode === 'EXISTING' && !data.existingTenantId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['existingTenantId'],
        message: 'Please select an existing organisation',
      });
    }
    if (data.tenantMode === 'NEW' && !data.tenant?.name) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['tenant', 'name'],
        message: 'Organisation name is required when creating a new tenant',
      });
    }
    if (data.adminUser?.createAdmin) {
      if (!data.adminUser.firstName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['adminUser', 'firstName'],
          message: 'Administrator first name is required',
        });
      }
      if (!data.adminUser.lastName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['adminUser', 'lastName'],
          message: 'Administrator last name is required',
        });
      }
      if (!data.adminUser.email) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['adminUser', 'email'],
          message: 'Administrator email is required',
        });
      }
      if (!data.adminUser.password || data.adminUser.password.length < 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['adminUser', 'password'],
          message: 'Administrator password must be at least 10 characters',
        });
      }
    }
  });

export const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[A-Z0-9_]+$/, 'Role code must be UPPERCASE_SNAKE_CASE'),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(250).optional().or(z.literal('')),
  scope: z.nativeEnum(RoleScope).default(RoleScope.INSTITUTION),
  permissionCodes: z.array(z.string()).default([]),
});

export const createStudentSchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional().or(z.literal('')),
  admissionNumber: z.string().trim().max(40).optional().or(z.literal('')),
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  middleName: z.string().trim().max(80).optional().or(z.literal('')),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  dateOfBirth: z.string().optional().or(z.literal('')),
  gender: z.nativeEnum(Gender).default(Gender.UNSPECIFIED),
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  address: z.string().trim().max(250).optional().or(z.literal('')),
  previousSchool: z.string().trim().max(150).optional().or(z.literal('')),
  bloodGroup: z.string().trim().max(10).optional().or(z.literal('')),
  allergies: z.string().trim().max(300).optional().or(z.literal('')),
  medicalNotes: z.string().trim().max(500).optional().or(z.literal('')),
  emergencyContactName: z.string().trim().max(120).optional().or(z.literal('')),
  emergencyContactPhone: z.string().trim().max(40).optional().or(z.literal('')),
  emergencyContactRelation: z.string().trim().max(60).optional().or(z.literal('')),
});

export const createAdmissionApplicationSchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional().or(z.literal('')),
  academicYearId: z.string().uuid().optional().or(z.literal('')),
  targetGradeLevelId: z.string().uuid().optional().or(z.literal('')),
  firstName: z.string().trim().min(1, 'Applicant first name is required').max(80),
  middleName: z.string().trim().max(80).optional().or(z.literal('')),
  lastName: z.string().trim().min(1, 'Applicant last name is required').max(80),
  dateOfBirth: z.string().optional().or(z.literal('')),
  gender: z.nativeEnum(Gender).default(Gender.UNSPECIFIED),
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  address: z.string().trim().max(250).optional().or(z.literal('')),
  previousSchool: z.string().trim().max(150).optional().or(z.literal('')),
  guardianName: z.string().trim().min(2, 'Guardian full name is required').max(140),
  guardianRelationship: z.string().trim().min(2).max(60).default('Parent'),
  guardianPhone: z.string().trim().min(6, 'Guardian phone is required').max(40),
  guardianEmail: z.string().trim().email().optional().or(z.literal('')),
  admissionFeeAmount: z.string().optional().or(z.literal('')),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type CampusInput = z.infer<typeof campusInputSchema>;
export type InstitutionOnboardingInput = z.infer<typeof institutionOnboardingSchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type CreateStudentInput = z.infer<typeof createStudentSchema>;
export type CreateAdmissionApplicationInput = z.infer<typeof createAdmissionApplicationSchema>;
