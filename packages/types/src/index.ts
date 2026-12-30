export enum TenantStatus {
  ACTIVE = 'ACTIVE',
  TRIAL = 'TRIAL',
  SUSPENDED = 'SUSPENDED',
  ARCHIVED = 'ARCHIVED',
}

export enum InstitutionType {
  ECE = 'ECE',
  PRIMARY = 'PRIMARY',
  SECONDARY = 'SECONDARY',
  COMBINED_SCHOOL = 'COMBINED_SCHOOL',
  COLLEGE = 'COLLEGE',
  UNIVERSITY = 'UNIVERSITY',
  VOCATIONAL = 'VOCATIONAL',
}

export enum InstitutionOwnership {
  PRIVATE = 'PRIVATE',
  GOVERNMENT = 'GOVERNMENT',
  GRANT_AIDED = 'GRANT_AIDED',
  MISSION = 'MISSION',
  COMMUNITY = 'COMMUNITY',
}

export enum AcademicCalendarType {
  TERMS = 'TERMS',
  SEMESTERS = 'SEMESTERS',
  QUARTERS = 'QUARTERS',
  CUSTOM = 'CUSTOM',
}

export enum RoleScope {
  PLATFORM = 'PLATFORM',
  TENANT = 'TENANT',
  INSTITUTION = 'INSTITUTION',
}

export enum MembershipStatus {
  ACTIVE = 'ACTIVE',
  INVITED = 'INVITED',
  SUSPENDED = 'SUSPENDED',
  REVOKED = 'REVOKED',
}

export const PERMISSIONS = {
  // Platform
  PLATFORM_DASHBOARD_VIEW: 'platform.dashboard.view',
  PLATFORM_TENANTS_READ: 'platform.tenants.read',
  PLATFORM_TENANTS_WRITE: 'platform.tenants.write',
  PLATFORM_PLANS_MANAGE: 'platform.plans.manage',
  PLATFORM_AUDIT_READ: 'platform.audit.read',

  // Tenant & Institution
  TENANT_READ: 'tenant.read',
  TENANT_UPDATE: 'tenant.update',
  INSTITUTION_READ: 'institution.read',
  INSTITUTION_CREATE: 'institution.create',
  INSTITUTION_UPDATE: 'institution.update',
  INSTITUTION_ONBOARD: 'institution.onboard',

  // Campuses
  CAMPUS_READ: 'campus.read',
  CAMPUS_CREATE: 'campus.create',
  CAMPUS_UPDATE: 'campus.update',
  CAMPUS_DELETE: 'campus.delete',

  // Access Control & Users
  USER_READ: 'user.read',
  USER_INVITE: 'user.invite',
  USER_UPDATE: 'user.update',
  ROLE_READ: 'role.read',
  ROLE_MANAGE: 'role.manage',
  PERMISSION_READ: 'permission.read',

  // Audit
  AUDIT_READ: 'audit.read',

  // Phase 2 Permissions
  STUDENT_READ: 'student.read',
  STUDENT_WRITE: 'student.write',
  STUDENT_MEDICAL_READ: 'student.medical.read',
  GUARDIAN_READ: 'guardian.read',
  GUARDIAN_WRITE: 'guardian.write',
  ADMISSIONS_MANAGE: 'admissions.manage',
  ACADEMICS_MANAGE: 'academics.manage',
  ENROLLMENT_MANAGE: 'enrollment.manage',

  // Phase 3 Permissions
  ATTENDANCE_MANAGE: 'attendance.manage',
  ATTENDANCE_APPROVE: 'attendance.approve',
  ASSESSMENTS_MANAGE: 'assessments.manage',
  ASSESSMENTS_APPROVE: 'assessments.approve',
  REPORT_CARDS_MANAGE: 'report_cards.manage',
  PROMOTION_MANAGE: 'promotion.manage',

  // Phase 4 Permissions — Finance & School Fees
  FINANCE_READ: 'finance.read',
  FINANCE_WRITE: 'finance.write',
  FINANCE_REFUND_APPROVE: 'finance.refund.approve',

  // Phase 5 Permissions — Notifications & Portals
  NOTIFICATIONS_MANAGE: 'notifications.manage',
  ANNOUNCEMENTS_MANAGE: 'announcements.manage',

  // Phase 7 Permissions — SaaS Billing, Integrations & Documents
  SUBSCRIPTIONS_MANAGE: 'subscriptions.manage',
  INTEGRATIONS_MANAGE: 'integrations.manage',
  DOCUMENTS_MANAGE: 'documents.manage',

  // Granular Admissions, Registration & Enrolment Permissions
  ADMISSIONS_APPLICATION_CREATE: 'admissions.application.create',
  ADMISSIONS_APPLICATION_VIEW: 'admissions.application.view',
  ADMISSIONS_APPLICATION_REVIEW: 'admissions.application.review',
  ADMISSIONS_APPLICATION_APPROVE: 'admissions.application.approve',
  ADMISSIONS_APPLICATION_REJECT: 'admissions.application.reject',
  STUDENTS_REGISTRATION_CREATE: 'students.registration.create',
  STUDENTS_REGISTRATION_VIEW: 'students.registration.view',
  STUDENTS_REGISTRATION_VERIFY: 'students.registration.verify',
  STUDENTS_REGISTRATION_APPROVE: 'students.registration.approve',
  STUDENTS_REGISTRATION_CANCEL: 'students.registration.cancel',
  STUDENTS_REGISTRATION_CONFIGURE: 'students.registration.configure',
  STUDENTS_ENROLMENT_CREATE: 'students.enrolment.create',
  STUDENTS_ENROLMENT_MANAGE: 'students.enrolment.manage',
  STUDENTS_DOCUMENTS_VIEW: 'students.documents.view',
  STUDENTS_MEDICAL_VIEW: 'students.medical.view',
  STUDENTS_NUMBERING_CONFIGURE: 'students.numbering.configure',

  // E-Library Permissions
  LIBRARY_ACCESS: 'library.access',
  LIBRARY_RESOURCE_VIEW: 'library.resource.view',
  LIBRARY_RESOURCE_UPLOAD: 'library.resource.upload',
  LIBRARY_RESOURCE_EDIT: 'library.resource.edit',
  LIBRARY_RESOURCE_ARCHIVE: 'library.resource.archive',
  LIBRARY_RESOURCE_APPROVE: 'library.resource.approve',
  LIBRARY_RESOURCE_PUBLISH: 'library.resource.publish',
  LIBRARY_RESOURCE_DOWNLOAD: 'library.resource.download',
  LIBRARY_RESOURCE_MANAGE_LICENCE: 'library.resource.manage_licence',
  LIBRARY_CATEGORY_MANAGE: 'library.category.manage',
  LIBRARY_COLLECTION_MANAGE: 'library.collection.manage',
  LIBRARY_READING_LIST_CREATE: 'library.reading_list.create',
  LIBRARY_READING_LIST_ASSIGN: 'library.reading_list.assign',
  LIBRARY_LOAN_MANAGE: 'library.loan.manage',
  LIBRARY_RESERVATION_MANAGE: 'library.reservation.manage',
  LIBRARY_ANALYTICS_VIEW: 'library.analytics.view',
  LIBRARY_SETTINGS_MANAGE: 'library.settings.manage',
  LIBRARY_STORAGE_VIEW: 'library.storage.view',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const SYSTEM_ROLE_CODES = {
  // Platform-level roles
  SUPER_ADMIN: 'SUPER_ADMIN',
  PLATFORM_SUPPORT_ADMIN: 'PLATFORM_SUPPORT_ADMIN',
  PLATFORM_FINANCE_ADMIN: 'PLATFORM_FINANCE_ADMIN',
  // Institution-level roles
  INSTITUTION_OWNER: 'INSTITUTION_OWNER',
  SCHOOL_ADMIN: 'SCHOOL_ADMIN',
  HEADTEACHER: 'HEADTEACHER',
  DEPUTY_HEADTEACHER: 'DEPUTY_HEADTEACHER',
  ADMISSIONS_OFFICER: 'ADMISSIONS_OFFICER',
  REGISTRAR: 'REGISTRAR',
  BURSAR: 'BURSAR',
  ACCOUNTANT: 'ACCOUNTANT',
  TEACHER: 'TEACHER',
  LECTURER: 'LECTURER',
  DEPARTMENT_HEAD: 'DEPARTMENT_HEAD',
  LIBRARIAN: 'LIBRARIAN',
  SCHOOL_NURSE: 'SCHOOL_NURSE',
  RECEPTIONIST: 'RECEPTIONIST',
  TRANSPORT_MANAGER: 'TRANSPORT_MANAGER',
  HOSTEL_MANAGER: 'HOSTEL_MANAGER',
  // External user roles
  PARENT: 'PARENT',
  GUARDIAN: 'GUARDIAN',
  STUDENT: 'STUDENT',
} as const;

export type SystemRoleCode = (typeof SYSTEM_ROLE_CODES)[keyof typeof SYSTEM_ROLE_CODES];

export interface AuthUserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  mfaEnabled: boolean;
  isPlatformAdmin: boolean;
  platformRoles: string[];
  memberships: UserMembershipSummary[];
}

export interface UserMembershipSummary {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  institutionId: string | null;
  institutionName: string | null;
  institutionSlug?: string | null;
  institutionType: InstitutionType | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  status: MembershipStatus;
  roles: {
    id: string;
    code: string;
    name: string;
    scope: RoleScope;
  }[];
  permissions: string[];
}

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  mfaRequired?: boolean;
  mfaChallengeToken?: string;
  activeTenantId?: string | null;
  activeInstitutionId?: string | null;
  user?: AuthUserSummary;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface TenantDto {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  countryCode: string;
  defaultCurrency: string;
  defaultTimezone: string;
  billingEmail: string | null;
  phone: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    institutions: number;
    memberships: number;
  };
  subscription?: {
    id: string;
    status: string;
    planName: string;
    planCode: string;
  } | null;
}

export interface CampusDto {
  id: string;
  tenantId: string;
  institutionId: string;
  name: string;
  code: string;
  isPrimary: boolean;
  address: string | null;
  city: string | null;
  province: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InstitutionDto {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  slug: string;
  type: InstitutionType;
  ownership: InstitutionOwnership;
  registrationNumber: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  countryCode: string;
  timezone: string;
  currency: string;
  academicCalendarType: AcademicCalendarType;
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string | null;
  motto: string | null;
  isActive: boolean;
  onboardingCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  tenant?: {
    id: string;
    name: string;
    slug: string;
  };
  campuses?: CampusDto[];
  _count?: {
    campuses: number;
    memberships: number;
  };
}

export interface PermissionDto {
  id: string;
  code: string;
  module: string;
  name: string;
  description: string | null;
}

export interface RoleDto {
  id: string;
  tenantId: string | null;
  code: string;
  name: string;
  description: string | null;
  scope: RoleScope;
  isSystem: boolean;
  permissions: PermissionDto[];
  createdAt: string;
}

export interface AuditLogDto {
  id: string;
  tenantId: string | null;
  institutionId: string | null;
  actorUserId: string | null;
  actorEmail: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export type PortalType =
  | 'SUPER_ADMIN'
  | 'TENANT_OWNER'
  | 'PARENT'
  | 'TEACHER'
  | 'STUDENT';

export interface PlatformOverviewStats {
  totalTenants: number;
  activeTenants: number;
  trialTenants: number;
  totalInstitutions: number;
  suspendedInstitutions?: number;
  totalCampuses: number;
  totalStudents?: number;
  totalUsers: number;
  activeSubscriptions?: number;
  expiringSubscriptions?: number;
  monthlyRecurringRevenue?: string;
  institutionsByType: { type: string; count: number }[];
  institutionsByCountry: { countryCode: string; count: number }[];
  recentTenants: TenantDto[];
  recentAuditLogs: AuditLogDto[];
}

export interface InstitutionDashboardStats {
  totalStudents: number;
  newAdmissions: number;
  pendingApplications: number;
  activeStaff: number;
  attendanceRate: number;
  feeCollected: string;
  outstandingBalance: string;
  currency: string;
  campusesCount: number;
  subscriptionStatus: string;
  planName: string;
  recentApplications: Array<{
    id: string;
    applicationNumber: string;
    firstName: string;
    lastName: string;
    status: string;
    createdAt: string;
  }>;
  recentAnnouncements: Array<{
    id: string;
    title: string;
    audience: string;
    publishedAt: string;
  }>;
}

// ============================================================================
// PHASE 2 — STUDENT MANAGEMENT, GUARDIANS, ADMISSIONS & ACADEMICS
// ============================================================================

export enum Gender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  OTHER = 'OTHER',
  UNSPECIFIED = 'UNSPECIFIED',
}

export enum StudentStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  TRANSFERRED = 'TRANSFERRED',
  WITHDRAWN = 'WITHDRAWN',
  GRADUATED = 'GRADUATED',
}

export enum AdmissionStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  DOCUMENTS_PENDING = 'DOCUMENTS_PENDING',
  ASSESSMENT_PENDING = 'ASSESSMENT_PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  OFFER_ISSUED = 'OFFER_ISSUED',
  OFFER_ACCEPTED = 'OFFER_ACCEPTED',
  OFFER_DECLINED = 'OFFER_DECLINED',
  ENROLLED = 'ENROLLED',
  WITHDRAWN = 'WITHDRAWN',
  DEFERRED = 'DEFERRED',
}

export enum RegistrationStatus {
  NOT_STARTED = 'NOT_STARTED',
  REGISTRATION_PENDING = 'REGISTRATION_PENDING',
  DOCUMENT_VERIFICATION_PENDING = 'DOCUMENT_VERIFICATION_PENDING',
  PAYMENT_PENDING = 'PAYMENT_PENDING',
  AWAITING_APPROVAL = 'AWAITING_APPROVAL',
  REGISTERED = 'REGISTERED',
  CANCELLED = 'CANCELLED',
}

export enum RegistrationType {
  NEW_ADMISSION = 'NEW_ADMISSION',
  RETURNING_STUDENT = 'RETURNING_STUDENT',
  TRANSFER_IN = 'TRANSFER_IN',
  READMISSION = 'READMISSION',
}

export enum PaymentPolicyMode {
  NOT_REQUIRED = 'NOT_REQUIRED',
  FULL_REQUIRED = 'FULL_REQUIRED',
  PARTIAL_ALLOWED = 'PARTIAL_ALLOWED',
  MINIMUM_DEPOSIT = 'MINIMUM_DEPOSIT',
  OVERRIDE_ALLOWED = 'OVERRIDE_ALLOWED',
}

export enum OfferStatus {
  DRAFT = 'DRAFT',
  ISSUED = 'ISSUED',
  ACCEPTED = 'ACCEPTED',
  DECLINED = 'DECLINED',
  EXPIRED = 'EXPIRED',
  DEFERRED = 'DEFERRED',
  WITHDRAWN = 'WITHDRAWN',
}

export enum TransferType {
  CLASS_CHANGE = 'CLASS_CHANGE',
  CAMPUS_CHANGE = 'CAMPUS_CHANGE',
  GRADE_CHANGE = 'GRADE_CHANGE',
  PROGRAM_CHANGE = 'PROGRAM_CHANGE',
  TRANSFER_IN = 'TRANSFER_IN',
  TRANSFER_OUT = 'TRANSFER_OUT',
  WITHDRAWAL = 'WITHDRAWAL',
  READMISSION = 'READMISSION',
}

export enum DocumentReviewStatus {
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

export enum CourseRegistrationStatus {
  REGISTERED = 'REGISTERED',
  DROPPED = 'DROPPED',
  EXEMPTED = 'EXEMPTED',
  CREDIT_TRANSFER = 'CREDIT_TRANSFER',
  COMPLETED = 'COMPLETED',
}

export enum AcademicYearStatus {
  UPCOMING = 'UPCOMING',
  ACTIVE = 'ACTIVE',
  CLOSED = 'CLOSED',
}

export enum EnrollmentStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  DEFERRED = 'DEFERRED',
  PROMOTED = 'PROMOTED',
  TRANSFERRED = 'TRANSFERRED',
  WITHDRAWN = 'WITHDRAWN',
  COMPLETED = 'COMPLETED',
}

export interface AcademicYearDto {
  id: string;
  tenantId: string;
  institutionId: string;
  name: string;
  code: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  status: AcademicYearStatus;
  terms?: TermDto[];
  _count?: { enrollments: number; classGroups: number };
}

export interface TermDto {
  id: string;
  tenantId: string;
  institutionId: string;
  academicYearId: string;
  name: string;
  code: string;
  sequence: number;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface EducationLevelDto {
  id: string;
  tenantId: string;
  institutionId: string;
  name: string;
  code: string;
  sequence: number;
  description: string | null;
  gradeLevels?: GradeLevelDto[];
}

export interface GradeLevelDto {
  id: string;
  tenantId: string;
  institutionId: string;
  educationLevelId: string;
  name: string;
  code: string;
  sequence: number;
  educationLevel?: { id: string; name: string; code: string };
}

export interface StreamDto {
  id: string;
  tenantId: string;
  institutionId: string;
  classGroupId: string;
  name: string;
  code: string;
  capacity: number | null;
}

export interface ClassGroupDto {
  id: string;
  tenantId: string;
  institutionId: string;
  campusId: string;
  academicYearId: string;
  gradeLevelId: string;
  name: string;
  code: string;
  capacity: number | null;
  campus?: { id: string; name: string; code: string };
  gradeLevel?: { id: string; name: string; code: string };
  academicYear?: { id: string; name: string; code: string };
  streams?: StreamDto[];
  _count?: { enrollments: number };
}

export interface SubjectDto {
  id: string;
  tenantId: string;
  institutionId: string;
  educationLevelId: string | null;
  name: string;
  code: string;
  department: string | null;
  isCore: boolean;
  creditValue: number | null;
  isActive: boolean;
  educationLevel?: { id: string; name: string; code: string } | null;
}

export interface GuardianDto {
  id: string;
  tenantId: string;
  institutionId: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  nationalId: string | null;
  occupation: string | null;
  address: string | null;
  createdAt: string;
}

export interface StudentGuardianLinkDto {
  id: string;
  relationship: string;
  isPrimary: boolean;
  isFinanciallyResponsible: boolean;
  canPickup: boolean;
  guardian: GuardianDto;
}

export interface EnrollmentDto {
  id: string;
  tenantId: string;
  institutionId: string;
  studentId: string;
  academicYearId: string;
  campusId: string;
  gradeLevelId: string;
  classGroupId: string | null;
  streamId: string | null;
  status: EnrollmentStatus;
  enrolledAt: string;
  academicYear?: { id: string; name: string; code: string };
  campus?: { id: string; name: string; code: string };
  gradeLevel?: { id: string; name: string; code: string };
  classGroup?: { id: string; name: string; code: string } | null;
  stream?: { id: string; name: string; code: string } | null;
}

export interface StudentDto {
  id: string;
  tenantId: string;
  institutionId: string;
  campusId: string | null;
  admissionNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  dateOfBirth: string | null;
  gender: Gender;
  email: string | null;
  phone: string | null;
  address: string | null;
  photoUrl: string | null;
  previousSchool: string | null;
  status: StudentStatus;
  statusReason: string | null;
  statusChangedAt: string | null;
  enrolledAt: string;
  // Restricted medical & emergency fields (present only when caller has student.medical.read)
  bloodGroup?: string | null;
  allergies?: string | null;
  medicalNotes?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  emergencyContactRelation?: string | null;
  campus?: { id: string; name: string; code: string } | null;
  institution?: {
    id: string;
    name: string;
    code: string;
    primaryColor: string;
    secondaryColor: string;
    motto: string | null;
  };
  guardians?: StudentGuardianLinkDto[];
  enrollments?: EnrollmentDto[];
  createdAt: string;
  updatedAt: string;
}

export interface AdmissionApplicationDto {
  id: string;
  tenantId: string;
  institutionId: string;
  campusId: string | null;
  academicYearId: string | null;
  targetGradeLevelId: string | null;
  applicationNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  dateOfBirth: string | null;
  gender: Gender;
  email: string | null;
  phone: string | null;
  address: string | null;
  previousSchool: string | null;
  guardianName: string;
  guardianRelationship: string;
  guardianPhone: string;
  guardianEmail: string | null;
  admissionFeeAmount: string | null;
  admissionFeePaid: boolean;
  status: AdmissionStatus;
  reviewNotes: string | null;
  submittedAt?: string | null;
  reviewedAt: string | null;
  formVersionId?: string | null;
  programId?: string | null;
  convertedStudentId: string | null;
  campus?: { id: string; name: string } | null;
  academicYear?: { id: string; name: string } | null;
  targetGradeLevel?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface BulkStudentImportResult {
  totalRows: number;
  importedCount: number;
  failedCount: number;
  createdAdmissionNumbers: string[];
  errors: { row: number; message: string }[];
}

// ============================================================================
// PHASE 3 — CURRICULUM, TIMETABLES, ATTENDANCE, EXAMS, GRADING & REPORT CARDS
// ============================================================================

export enum StaffType {
  TEACHER = 'TEACHER',
  LECTURER = 'LECTURER',
  ADMINISTRATOR = 'ADMINISTRATOR',
  SUPPORT = 'SUPPORT',
}

export enum DayOfWeek {
  MONDAY = 'MONDAY',
  TUESDAY = 'TUESDAY',
  WEDNESDAY = 'WEDNESDAY',
  THURSDAY = 'THURSDAY',
  FRIDAY = 'FRIDAY',
  SATURDAY = 'SATURDAY',
  SUNDAY = 'SUNDAY',
}

export enum AttendanceSessionType {
  DAILY = 'DAILY',
  CLASS = 'CLASS',
  LECTURE = 'LECTURE',
  PRACTICAL = 'PRACTICAL',
  TEACHER = 'TEACHER',
}

export enum AttendanceStatus {
  PRESENT = 'PRESENT',
  ABSENT = 'ABSENT',
  LATE = 'LATE',
  EXCUSED = 'EXCUSED',
}

export enum CorrectionStatus {
  NONE = 'NONE',
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export enum AssessmentStatus {
  DRAFT = 'DRAFT',
  MARKS_ENTRY = 'MARKS_ENTRY',
  VERIFIED = 'VERIFIED',
  APPROVED = 'APPROVED',
  PUBLISHED = 'PUBLISHED',
}

export enum PromotionStatus {
  PENDING = 'PENDING',
  PROMOTED = 'PROMOTED',
  RETAINED = 'RETAINED',
  GRADUATED = 'GRADUATED',
  CONDITIONAL = 'CONDITIONAL',
}

export interface CurriculumVersionDto {
  id: string;
  curriculumId: string;
  versionLabel: string;
  effectiveFrom: string | null;
  learningAreas: string[] | null;
  learningOutcomes: string[] | null;
  isActive: boolean;
}

export interface CurriculumDto {
  id: string;
  tenantId: string;
  institutionId: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  versions?: CurriculumVersionDto[];
}

export interface CourseDto {
  id: string;
  programId: string;
  name: string;
  code: string;
  creditValue: string;
  semesterNumber: number | null;
}

export interface ProgramDto {
  id: string;
  tenantId: string;
  institutionId: string;
  name: string;
  code: string;
  awardLevel: string;
  durationYears: number;
  courses?: CourseDto[];
}

export interface StaffProfileDto {
  id: string;
  tenantId: string;
  institutionId: string;
  campusId: string | null;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  staffType: StaffType;
  department: string | null;
  specialization: string | null;
  isActive: boolean;
}

export interface ClassSubjectDto {
  id: string;
  tenantId: string;
  institutionId: string;
  academicYearId: string;
  classGroupId: string;
  streamId: string | null;
  subjectId: string;
  teacherId: string | null;
  periodsPerWeek: number;
  subject?: { id: string; name: string; code: string };
  classGroup?: { id: string; name: string; code: string };
  stream?: { id: string; name: string; code: string } | null;
  teacher?: { id: string; firstName: string; lastName: string; employeeNumber: string } | null;
}

export interface TimetableSlotDto {
  id: string;
  classSubjectId: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  room: string | null;
  classSubject?: ClassSubjectDto;
}

export interface AttendanceRecordDto {
  id: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  remarks: string | null;
  correctionStatus: CorrectionStatus;
  correctionRequestedStatus: AttendanceStatus | null;
  correctionReason: string | null;
  student?: {
    id: string;
    admissionNumber: string;
    firstName: string;
    lastName: string;
  };
}

export interface AttendanceSessionDto {
  id: string;
  tenantId: string;
  institutionId: string;
  campusId: string;
  academicYearId: string;
  termId: string | null;
  classGroupId: string | null;
  streamId: string | null;
  subjectId: string | null;
  sessionDate: string;
  sessionType: AttendanceSessionType;
  status: string;
  notes: string | null;
  classGroup?: { id: string; name: string } | null;
  stream?: { id: string; name: string } | null;
  subject?: { id: string; name: string } | null;
  records?: AttendanceRecordDto[];
  _count?: { records: number };
}

export interface GradeBandDto {
  id: string;
  gradingScaleId: string;
  grade: string;
  minScore: string;
  maxScore: string;
  gradePoint: string | null;
  remark: string | null;
  isPassing: boolean;
}

export interface GradingScaleDto {
  id: string;
  tenantId: string;
  institutionId: string;
  name: string;
  code: string;
  description: string | null;
  isDefault: boolean;
  bands: GradeBandDto[];
}

export interface AssessmentComponentDto {
  id: string;
  assessmentId: string;
  name: string;
  category: string;
  maxScore: string;
  weight: string;
  sequence: number;
}

export interface AssessmentResultDto {
  id: string;
  assessmentId: string;
  studentId: string;
  componentScores: Record<string, number>;
  weightedTotal: string;
  percentage: string;
  grade: string | null;
  gradePoint: string | null;
  remark: string | null;
  teacherComment: string | null;
  student?: {
    id: string;
    admissionNumber: string;
    firstName: string;
    lastName: string;
  };
}

export interface AssessmentDto {
  id: string;
  tenantId: string;
  institutionId: string;
  academicYearId: string;
  termId: string;
  classGroupId: string;
  subjectId: string;
  gradingScaleId: string;
  name: string;
  status: AssessmentStatus;
  publishedAt: string | null;
  term?: { id: string; name: string };
  classGroup?: { id: string; name: string };
  subject?: { id: string; name: string; code: string };
  gradingScale?: GradingScaleDto;
  components?: AssessmentComponentDto[];
  results?: AssessmentResultDto[];
  _count?: { results: number };
}

export interface ReportCardSubjectItem {
  subjectCode: string;
  subjectName: string;
  percentage: number;
  grade: string;
  remark: string;
  teacherComment?: string | null;
}

export interface ReportCardDto {
  id: string;
  tenantId: string;
  institutionId: string;
  studentId: string;
  academicYearId: string;
  termId: string;
  classGroupId: string;
  overallAverage: string;
  overallGrade: string | null;
  classRank: number | null;
  totalStudents: number | null;
  attendancePresent: number;
  attendanceTotal: number;
  classTeacherComment: string | null;
  headteacherComment: string | null;
  promotionStatus: PromotionStatus;
  subjectsSnapshot: ReportCardSubjectItem[];
  publishedAt: string | null;
  student?: { id: string; admissionNumber: string; firstName: string; lastName: string };
  academicYear?: { id: string; name: string };
  term?: { id: string; name: string };
  classGroup?: { id: string; name: string };
}

// ============================================================================
// PHASE 4 — FINANCE & SCHOOL FEES
// ============================================================================

export enum FeeFrequency {
  TERM = 'TERM',
  SEMESTER = 'SEMESTER',
  ANNUAL = 'ANNUAL',
  ONE_TIME = 'ONE_TIME',
}

export enum InvoiceStatus {
  DRAFT = 'DRAFT',
  ISSUED = 'ISSUED',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
  PAID = 'PAID',
  OVERDUE = 'OVERDUE',
  VOID = 'VOID',
}

export enum DiscountType {
  DISCOUNT = 'DISCOUNT',
  SCHOLARSHIP = 'SCHOLARSHIP',
  BURSARY = 'BURSARY',
}

export enum PaymentMethod {
  MTN_MOMO = 'MTN_MOMO',
  AIRTEL_MONEY = 'AIRTEL_MONEY',
  BANK_TRANSFER = 'BANK_TRANSFER',
  CARD = 'CARD',
  CASH = 'CASH',
}

export enum SettlementStatus {
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
  SETTLED = 'SETTLED',
  FAILED = 'FAILED',
  REVERSED = 'REVERSED',
}

export enum RefundStatus {
  REQUESTED = 'REQUESTED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  PROCESSED = 'PROCESSED',
}

export interface FeeCategoryDto {
  id: string;
  tenantId: string;
  institutionId: string;
  name: string;
  code: string;
  description: string | null;
  isMandatory: boolean;
  isActive: boolean;
}

export interface FeeStructureItemDto {
  id: string;
  feeStructureId: string;
  feeCategoryId: string;
  description: string | null;
  amount: string;
  feeCategory?: { id: string; name: string; code: string };
}

export interface FeeStructureDto {
  id: string;
  tenantId: string;
  institutionId: string;
  academicYearId: string;
  termId: string | null;
  gradeLevelId: string | null;
  name: string;
  code: string;
  frequency: FeeFrequency;
  currency: string;
  totalAmount: string;
  isActive: boolean;
  academicYear?: { id: string; name: string };
  term?: { id: string; name: string } | null;
  gradeLevel?: { id: string; name: string } | null;
  items: FeeStructureItemDto[];
}

export interface InvoiceItemDto {
  id: string;
  invoiceId: string;
  feeCategoryId: string | null;
  description: string;
  quantity: number;
  unitAmount: string;
  lineTotal: string;
  isDiscount: boolean;
  discountType: DiscountType | null;
}

export interface InvoiceDto {
  id: string;
  tenantId: string;
  institutionId: string;
  studentId: string;
  academicYearId: string;
  termId: string | null;
  feeStructureId: string | null;
  invoiceNumber: string;
  currency: string;
  subtotal: string;
  discountTotal: string;
  totalAmount: string;
  paidAmount: string;
  balance: string;
  status: InvoiceStatus;
  dueDate: string | null;
  notes: string | null;
  issuedAt: string;
  student?: { id: string; admissionNumber: string; firstName: string; lastName: string };
  academicYear?: { id: string; name: string };
  term?: { id: string; name: string } | null;
  items?: InvoiceItemDto[];
}

export interface PaymentAllocationDto {
  id: string;
  paymentId: string;
  invoiceId: string;
  amount: string;
  allocatedAt: string;
  invoice?: { id: string; invoiceNumber: string; totalAmount: string; balance: string };
}

export interface PaymentDto {
  id: string;
  tenantId: string;
  institutionId: string;
  studentId: string;
  receiptNumber: string;
  currency: string;
  amount: string;
  allocatedAmount: string;
  unallocatedAmount: string;
  method: PaymentMethod;
  providerName: string;
  providerReference: string | null;
  externalTransactionId: string | null;
  settlementStatus: SettlementStatus;
  settledAt: string | null;
  payerName: string | null;
  payerPhone: string | null;
  notes: string | null;
  paidAt: string;
  student?: { id: string; admissionNumber: string; firstName: string; lastName: string };
  allocations?: PaymentAllocationDto[];
}

export interface RefundDto {
  id: string;
  tenantId: string;
  institutionId: string;
  paymentId: string;
  studentId: string;
  currency: string;
  amount: string;
  reason: string;
  status: RefundStatus;
  reviewNotes: string | null;
  requestedAt: string;
  approvedAt: string | null;
  processedAt: string | null;
  student?: { id: string; admissionNumber: string; firstName: string; lastName: string };
  payment?: { id: string; receiptNumber: string; amount: string; method: PaymentMethod };
}

export interface FinanceSummaryReportDto {
  currency: string;
  totalInvoiced: string;
  totalDiscounts: string;
  totalCollectedSettled: string;
  totalPendingVerification: string;
  totalRefunded: string;
  totalOutstanding: string;
  collectionRate: number;
  invoiceCount: number;
  settledPaymentCount: number;
  pendingPaymentCount: number;
  byPaymentMethod: { method: string; total: string; count: number }[];
  topOutstandingStudents: {
    studentId: string;
    admissionNumber: string;
    studentName: string;
    balance: string;
    currency: string;
  }[];
}

// ============================================================================
// PHASE 5 — NOTIFICATIONS, ANNOUNCEMENTS & ROLE PORTALS
// ============================================================================

export enum NotificationChannel {
  IN_APP = 'IN_APP',
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  PUSH = 'PUSH',
}

export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  READ = 'READ',
}

export enum AnnouncementAudience {
  ALL = 'ALL',
  PARENTS = 'PARENTS',
  TEACHERS = 'TEACHERS',
  STUDENTS = 'STUDENTS',
  STAFF = 'STAFF',
}

export interface NotificationDto {
  id: string;
  tenantId: string;
  institutionId: string | null;
  recipientUserId: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  title: string;
  body: string;
  category: string;
  linkUrl: string | null;
  providerName: string | null;
  providerMessageId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface AnnouncementDto {
  id: string;
  tenantId: string;
  institutionId: string;
  audience: AnnouncementAudience;
  title: string;
  body: string;
  isPinned: boolean;
  publishedAt: string;
  expiresAt: string | null;
  authorName?: string;
}

export interface PortalMessageDto {
  id: string;
  tenantId: string;
  institutionId: string;
  studentId: string | null;
  senderUserId: string;
  senderName: string;
  senderRole: string;
  subject: string;
  body: string;
  createdAt: string;
}

export interface ParentStudentOverviewDto {
  student: {
    id: string;
    admissionNumber: string;
    firstName: string;
    lastName: string;
    status: StudentStatus;
    institutionName: string;
    campusName: string | null;
    currentGrade: string | null;
    currentClass: string | null;
  };
  relationship: string;
  attendanceSummary: {
    total: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
    attendanceRate: number;
  };
  recentAttendance: {
    id: string;
    sessionDate: string;
    sessionType: string;
    status: AttendanceStatus;
    remarks: string | null;
  }[];
  publishedResults: {
    id: string;
    assessmentName: string;
    subjectName: string;
    subjectCode: string;
    termName: string;
    percentage: string;
    grade: string | null;
    remark: string | null;
    teacherComment: string | null;
  }[];
  reportCards: ReportCardDto[];
  financeSummary: {
    currency: string;
    totalInvoiced: string;
    totalPaid: string;
    outstandingBalance: string;
  };
  invoices: InvoiceDto[];
  payments: PaymentDto[];
  announcements: AnnouncementDto[];
}

export interface TeacherPortalOverviewDto {
  staffProfile: StaffProfileDto | null;
  allocations: ClassSubjectDto[];
  timetableSlots: TimetableSlotDto[];
  assignedStudents: {
    classGroupId: string;
    classGroupName: string;
    students: {
      id: string;
      admissionNumber: string;
      firstName: string;
      lastName: string;
      status: StudentStatus;
    }[];
  }[];
  recentSessions: AttendanceSessionDto[];
  recentAssessments: AssessmentDto[];
  announcements: AnnouncementDto[];
}

export interface StudentPortalOverviewDto {
  student: {
    id: string;
    admissionNumber: string;
    firstName: string;
    lastName: string;
    status: StudentStatus;
    institutionName: string;
    campusName: string | null;
    currentGrade: string | null;
    currentClass: string | null;
  };
  timetableSlots: TimetableSlotDto[];
  attendanceSummary: {
    total: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
    attendanceRate: number;
  };
  recentAttendance?: {
    id: string;
    date: string;
    status: string;
    subjectName: string | null;
    remarks: string | null;
  }[];
  invoices?: {
    id: string;
    invoiceNumber: string;
    currency: string;
    totalAmount: string;
    paidAmount: string;
    balance: string;
    status: string;
    dueDate: string | null;
    notes: string | null;
  }[];
  feeSummary?: {
    currency: string;
    totalBilled: number;
    totalPaid: number;
    outstandingBalance: number;
  };
  publishedResults: {
    id: string;
    assessmentName: string;
    subjectName: string;
    subjectCode: string;
    termName: string;
    percentage: string;
    grade: string | null;
    remark: string | null;
    teacherComment: string | null;
  }[];
  reportCards: ReportCardDto[];
  curricula: CurriculumDto[];
  announcements: AnnouncementDto[];
}

// ============================================================================
// PHASE 6 — MOBILE APPLICATION & OFFLINE SYNCHRONISATION
// ============================================================================

export enum MobilePlatform {
  IOS = 'IOS',
  ANDROID = 'ANDROID',
  WEB = 'WEB',
}

export enum MobileSyncMutationStatus {
  APPLIED = 'APPLIED',
  DUPLICATE_IGNORED = 'DUPLICATE_IGNORED',
  CONFLICT = 'CONFLICT',
  REJECTED_POLICY = 'REJECTED_POLICY',
  FAILED = 'FAILED',
}

export enum MobileSyncOperationType {
  ATTENDANCE_RECORD_UPSERT = 'ATTENDANCE_RECORD_UPSERT',
  NOTIFICATION_MARK_READ = 'NOTIFICATION_MARK_READ',
  PARENT_MESSAGE_SEND = 'PARENT_MESSAGE_SEND',
}

export type MobilePersona = 'PARENT' | 'TEACHER' | 'STUDENT' | 'STAFF';

export interface MobileDeviceTokenDto {
  id: string;
  tenantId: string;
  institutionId: string | null;
  userId: string;
  deviceId: string;
  platform: MobilePlatform;
  expoPushToken: string;
  appVersion: string | null;
  isActive: boolean;
  lastSeenAt: string;
}

export interface MobileAttendanceSyncRecord {
  id: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  remarks: string | null;
  correctionStatus: CorrectionStatus;
  updatedAt: string;
}

export interface MobileSyncBootstrapDto {
  syncedAt: string;
  tenantId: string;
  institutionId: string | null;
  persona: MobilePersona;
  roles: string[];
  inbox: {
    unreadCount: number;
    notifications: NotificationDto[];
  };
  announcements: AnnouncementDto[];
  parent?: {
    linkedStudents: {
      studentId: string;
      admissionNumber: string;
      firstName: string;
      lastName: string;
      institutionName: string;
      relationship: string;
      isPrimary: boolean;
    }[];
    overviews: Record<string, ParentStudentOverviewDto>;
  };
  teacher?: TeacherPortalOverviewDto & {
    sessionRecords: Record<string, MobileAttendanceSyncRecord[]>;
  };
  student?: StudentPortalOverviewDto;
}

export interface MobileSyncPushMutationInput {
  clientMutationId: string;
  entityType: string;
  operationType: string;
  payload: Record<string, unknown>;
  baseUpdatedAt?: string | null;
}

export interface MobileSyncPushResultItem {
  clientMutationId: string;
  operationType: string;
  status: MobileSyncMutationStatus;
  serverEntityId: string | null;
  serverUpdatedAt?: string | null;
  conflictSnapshot?: Record<string, unknown> | null;
  errorMessage?: string | null;
}

export interface MobileSyncPushResponse {
  syncedAt: string;
  deviceId: string;
  appliedCount: number;
  duplicateCount: number;
  conflictCount: number;
  rejectedCount: number;
  results: MobileSyncPushResultItem[];
}

// ============================================================================
// PHASE 7 — SAAS SUBSCRIPTIONS, USAGE LIMITS, INTEGRATIONS & DOCUMENTS
// ============================================================================

export interface PlanDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthlyPrice: string;
  annualPrice: string;
  currency: string;
  maxInstitutions: number;
  maxCampuses: number;
  maxStudents: number;
  features: Record<string, unknown> | null;
  isActive: boolean;
}

export interface SubscriptionDto {
  id: string;
  tenantId: string;
  planId: string;
  status: string;
  currentPeriodStart: string;
  currentPeriodEnd: string | null;
  plan?: PlanDto;
  tenant?: { id: string; name: string; slug: string; status: string };
}

export interface TenantUsageQuotaDto {
  tenantId: string;
  tenantName: string;
  planCode: string;
  planName: string;
  subscriptionStatus: string;
  usage: {
    institutions: { used: number; limit: number; percent: number };
    campuses: { used: number; limit: number; percent: number };
    students: { used: number; limit: number; percent: number };
  };
  isWithinLimits: boolean;
  warnings: string[];
}

export interface IntegrationConfigDto {
  id: string;
  tenantId: string;
  institutionId: string | null;
  category: 'PAYMENT' | 'SMS' | 'EMAIL' | 'STORAGE';
  provider: string;
  displayName: string;
  environment: 'SANDBOX' | 'PRODUCTION';
  isEnabled: boolean;
  config: Record<string, unknown>;
  hasWebhookSecret: boolean;
  lastVerifiedAt: string | null;
  updatedAt: string;
}

export interface DocumentDto {
  id: string;
  tenantId: string;
  institutionId: string;
  ownerType: 'STUDENT' | 'ADMISSION' | 'INSTITUTION' | 'STAFF' | 'FINANCE';
  ownerId: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: string;
  storageKey: string;
  storageAccessScope?: string;
  sha256Checksum: string;
  isConfidential: boolean;
  expiresAt?: string | null;
  verifiedAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
}

// ============================================================================
// ADMISSIONS, REGISTRATION & ACADEMIC ENROLMENT WORKFLOW TYPES
// ============================================================================

export interface AdmissionRequirementDto {
  id: string;
  formVersionId: string;
  code: string;
  label: string;
  category: 'DOCUMENT' | 'EXAM' | 'INTERVIEW' | 'FEE' | 'CONSENT';
  description: string | null;
  isRequired: boolean;
  acceptedMimeTypes: string[] | null;
  maxSizeBytes: number | null;
  expiresInDays: number | null;
  sequence: number;
  config: Record<string, unknown> | null;
}

export interface AdmissionFormVersionDto {
  id: string;
  tenantId: string;
  institutionId: string;
  educationLevelCode: string;
  name: string;
  versionNumber: number;
  personalFieldsConfig: Record<string, unknown> | null;
  customQuestions: Array<Record<string, unknown>> | null;
  consentForms: Array<Record<string, unknown>> | null;
  subjectCombinationRules: Record<string, unknown> | null;
  eligibilityRules: Record<string, unknown> | null;
  isPublished: boolean;
  publishedAt: string | null;
  requirements?: AdmissionRequirementDto[];
  createdAt: string;
}

export interface AdmissionReviewDto {
  id: string;
  applicationId: string;
  stage: 'DOCUMENT_CHECK' | 'INTERVIEW' | 'ENTRANCE_EXAM' | 'ELIGIBILITY' | 'FINAL_DECISION';
  score: string | null;
  maxScore: string | null;
  outcome: string;
  notes: string | null;
  scheduledAt: string | null;
  completedAt: string | null;
  reviewerUserId: string | null;
  createdAt: string;
}

export interface AdmissionOfferDto {
  id: string;
  applicationId: string;
  offerNumber: string;
  programId: string | null;
  gradeLevelId: string | null;
  campusId: string | null;
  academicYearId: string | null;
  termId: string | null;
  studyMode: string | null;
  intakeLabel: string | null;
  conditions: string | null;
  status: OfferStatus;
  issuedAt: string;
  expiresAt: string | null;
  respondedAt: string | null;
  declineReason: string | null;
  deferUntilDate: string | null;
  documentId: string | null;
  program?: { id: string; name: string; code: string } | null;
  gradeLevel?: { id: string; name: string; code: string } | null;
  campus?: { id: string; name: string; code: string } | null;
  academicYear?: { id: string; name: string; code: string } | null;
}

export interface RegistrationRequirementItemDto {
  id: string;
  configId: string;
  code: string;
  label: string;
  category: 'DOCUMENT' | 'VERIFICATION' | 'CONSENT' | 'FEE' | 'QUESTION';
  description: string | null;
  isRequired: boolean;
  acceptedMimeTypes: string[] | null;
  maxSizeBytes: number | null;
  expiresInDays: number | null;
  sequence: number;
  config: Record<string, unknown> | null;
}

export interface RegistrationConfigurationDto {
  id: string;
  tenantId: string;
  institutionId: string;
  educationLevelCode: string;
  name: string;
  versionNumber: number;
  approvalStages: Array<{ name: string; sequence: number; requiredPermission?: string }> | null;
  paymentPolicy: PaymentPolicyMode;
  minimumDepositAmount: string | null;
  minimumDepositPercent: string | null;
  allowPartialPayment: boolean;
  allowFeeOverride: boolean;
  registrationFeeStructureId: string | null;
  applicationFeeStructureId: string | null;
  studentNumberFormat: string;
  studentNumberPadding: number;
  registrationDeadline: string | null;
  requireReturningDocRecheck: boolean;
  isPublished: boolean;
  publishedAt: string | null;
  items?: RegistrationRequirementItemDto[];
  createdAt: string;
}

export interface StudentRegistrationDocumentDto {
  id: string;
  registrationId: string | null;
  applicationId: string | null;
  requirementItemId: string | null;
  admissionRequirementId: string | null;
  documentId: string;
  label: string;
  reviewStatus: DocumentReviewStatus;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  expiresAt: string | null;
  document?: DocumentDto;
}

export interface StudentRegistrationApprovalDto {
  id: string;
  registrationId: string;
  stageName: string;
  sequence: number;
  status: string;
  actorUserId: string | null;
  reason: string | null;
  decidedAt: string | null;
}

export interface LifecycleStatusHistoryDto {
  id: string;
  entityType: 'ADMISSION' | 'REGISTRATION' | 'ENROLMENT' | 'TRANSFER';
  entityId: string;
  fromStatus: string | null;
  toStatus: string;
  actorUserId: string | null;
  actorEmail: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface StudentRegistrationDto {
  id: string;
  tenantId: string;
  institutionId: string;
  applicationId: string | null;
  studentId: string | null;
  configVersionId: string | null;
  registrationType: RegistrationType;
  academicYearId: string | null;
  termId: string | null;
  campusId: string | null;
  educationLevelId: string | null;
  gradeLevelId: string | null;
  programId: string | null;
  status: RegistrationStatus;
  generatedStudentNumber: string | null;
  invoiceId: string | null;
  feeCleared: boolean;
  feeOverrideByUserId: string | null;
  feeOverrideReason: string | null;
  consentSnapshot: Record<string, unknown> | null;
  formResponses: Record<string, unknown> | null;
  submittedAt: string | null;
  completedAt: string | null;
  cancelledReason: string | null;
  student?: {
    id: string;
    admissionNumber: string;
    firstName: string;
    lastName: string;
    status: StudentStatus;
  } | null;
  application?: {
    id: string;
    applicationNumber: string;
    firstName: string;
    lastName: string;
    status: AdmissionStatus;
  } | null;
  campus?: { id: string; name: string; code: string } | null;
  academicYear?: { id: string; name: string; code: string } | null;
  term?: { id: string; name: string; code: string } | null;
  gradeLevel?: { id: string; name: string; code: string } | null;
  program?: { id: string; name: string; code: string } | null;
  invoice?: {
    id: string;
    invoiceNumber: string;
    totalAmount: string;
    paidAmount: string;
    balance: string;
    status: string;
    currency: string;
  } | null;
  documents?: StudentRegistrationDocumentDto[];
  approvals?: StudentRegistrationApprovalDto[];
  history?: LifecycleStatusHistoryDto[];
  createdAt: string;
  updatedAt: string;
}

export interface CourseOfferingDto {
  id: string;
  tenantId: string;
  institutionId: string;
  courseId: string;
  academicYearId: string;
  termId: string | null;
  campusId: string | null;
  instructorId: string | null;
  capacity: number | null;
  isActive: boolean;
  course?: CourseDto & { program?: { id: string; name: string; code: string } };
  academicYear?: { id: string; name: string; code: string };
  term?: { id: string; name: string; code: string } | null;
  campus?: { id: string; name: string; code: string } | null;
  instructor?: { id: string; firstName: string; lastName: string } | null;
  _count?: { registrations: number };
}

export interface StudentCourseRegistrationDto {
  id: string;
  enrollmentId: string;
  studentId: string;
  courseOfferingId: string;
  status: CourseRegistrationStatus;
  creditValue: string;
  exemptionReason: string | null;
  registeredAt: string;
  droppedAt: string | null;
  courseOffering?: CourseOfferingDto;
}

export interface StudentTransferRecordDto {
  id: string;
  tenantId: string;
  institutionId: string;
  studentId: string;
  transferType: TransferType;
  status: string;
  fromCampusId: string | null;
  toCampusId: string | null;
  fromGradeLevelId: string | null;
  toGradeLevelId: string | null;
  fromClassGroupId: string | null;
  toClassGroupId: string | null;
  fromProgramId: string | null;
  toProgramId: string | null;
  externalInstitutionName: string | null;
  consentDocumentId: string | null;
  effectiveDate: string;
  reason: string;
  approvedByUserId: string | null;
  approvedAt: string | null;
  student?: { id: string; admissionNumber: string; firstName: string; lastName: string };
  fromCampus?: { id: string; name: string } | null;
  toCampus?: { id: string; name: string } | null;
  fromGradeLevel?: { id: string; name: string } | null;
  toGradeLevel?: { id: string; name: string } | null;
  fromProgram?: { id: string; name: string } | null;
  toProgram?: { id: string; name: string } | null;
  createdAt: string;
}

export interface AdmissionsRegistrationReportDto {
  totals: {
    applicationsReceived: number;
    applicationsApproved: number;
    applicationsRejected: number;
    applicationsPending: number;
    newRegistrations: number;
    returningRegistrations: number;
    activeEnrolments: number;
    incompleteDocuments: number;
    outstandingRegistrationFees: number;
    transfersAndWithdrawals: number;
  };
  applicationsByStatus: Array<{ status: string; count: number }>;
  applicationsByEducationLevel: Array<{ level: string; count: number }>;
  applicationsByCampus: Array<{ campus: string; count: number }>;
  enrolmentsByGradeLevel: Array<{ gradeLevel: string; count: number }>;
  enrolmentsByProgram: Array<{ program: string; count: number }>;
  courseEnrolments: Array<{ courseCode: string; courseName: string; count: number }>;
}
