import {
  AcademicCalendarType,
  AcademicYearStatus,
  AdmissionStatus,
  AnnouncementAudience,
  AssessmentStatus,
  AttendanceSessionType,
  AttendanceStatus,
  DayOfWeek,
  EnrollmentStatus,
  FeeFrequency,
  Gender,
  InstitutionOwnership,
  InstitutionType,
  InvoiceStatus,
  MembershipStatus,
  NotificationChannel,
  NotificationStatus,
  PaymentMethod,
  PaymentPolicyMode,
  PrismaClient,
  RoleScope,
  SettlementStatus,
  StaffType,
  StudentStatus,
  SubscriptionStatus,
  TenantStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';
import { PERMISSIONS, SYSTEM_ROLE_CODES } from '@zamedu/types';

const PERMISSION_CATALOG = [
  // Platform
  { code: PERMISSIONS.PLATFORM_DASHBOARD_VIEW, module: 'platform', name: 'View Platform Dashboard', description: 'Access platform-wide KPIs and analytics' },
  { code: PERMISSIONS.PLATFORM_TENANTS_READ, module: 'platform', name: 'Read All Tenants', description: 'List and inspect subscribing organisations' },
  { code: PERMISSIONS.PLATFORM_TENANTS_WRITE, module: 'platform', name: 'Manage Tenants', description: 'Create, update, and suspend organisations' },
  { code: PERMISSIONS.PLATFORM_PLANS_MANAGE, module: 'platform', name: 'Manage Plans & Subscriptions', description: 'Configure SaaS plans and billing tiers' },
  { code: PERMISSIONS.PLATFORM_AUDIT_READ, module: 'platform', name: 'Read Platform Audit Logs', description: 'Inspect global platform security logs' },

  // Tenant & Institution
  { code: PERMISSIONS.TENANT_READ, module: 'tenancy', name: 'Read Tenant Profile', description: 'View organisation profile and settings' },
  { code: PERMISSIONS.TENANT_UPDATE, module: 'tenancy', name: 'Update Tenant Profile', description: 'Edit organisation profile and defaults' },
  { code: PERMISSIONS.INSTITUTION_READ, module: 'institutions', name: 'Read Institutions', description: 'View institutions within authorised scope' },
  { code: PERMISSIONS.INSTITUTION_CREATE, module: 'institutions', name: 'Create Institutions', description: 'Add new institutions to a tenant' },
  { code: PERMISSIONS.INSTITUTION_UPDATE, module: 'institutions', name: 'Update Institutions', description: 'Modify institution settings and branding' },
  { code: PERMISSIONS.INSTITUTION_ONBOARD, module: 'institutions', name: 'Onboard Institutions', description: 'Execute end-to-end institution onboarding workflow' },

  // Campuses
  { code: PERMISSIONS.CAMPUS_READ, module: 'campuses', name: 'Read Campuses', description: 'View campus details' },
  { code: PERMISSIONS.CAMPUS_CREATE, module: 'campuses', name: 'Create Campuses', description: 'Register new campuses for an institution' },
  { code: PERMISSIONS.CAMPUS_UPDATE, module: 'campuses', name: 'Update Campuses', description: 'Modify campus information' },
  { code: PERMISSIONS.CAMPUS_DELETE, module: 'campuses', name: 'Archive Campuses', description: 'Deactivate or remove campuses' },

  // Users & RBAC
  { code: PERMISSIONS.USER_READ, module: 'access-control', name: 'Read Users', description: 'View user accounts and memberships' },
  { code: PERMISSIONS.USER_INVITE, module: 'access-control', name: 'Invite & Create Users', description: 'Create users and assign tenant memberships' },
  { code: PERMISSIONS.USER_UPDATE, module: 'access-control', name: 'Update Users', description: 'Modify user status and role assignments' },
  { code: PERMISSIONS.ROLE_READ, module: 'access-control', name: 'Read Roles', description: 'View system and custom roles' },
  { code: PERMISSIONS.ROLE_MANAGE, module: 'access-control', name: 'Manage Roles & Permissions', description: 'Create custom roles and edit permission matrices' },
  { code: PERMISSIONS.PERMISSION_READ, module: 'access-control', name: 'Read Permission Catalog', description: 'List available platform permissions' },

  // Audit
  { code: PERMISSIONS.AUDIT_READ, module: 'audit', name: 'Read Audit Logs', description: 'Inspect security and change history' },

  // Phase 2 — Students, Guardians, Admissions & Academics
  { code: PERMISSIONS.STUDENT_READ, module: 'students', name: 'Read Students', description: 'View student profiles and enrolment records' },
  { code: PERMISSIONS.STUDENT_WRITE, module: 'students', name: 'Manage Students', description: 'Register, update, import, and transfer students' },
  { code: PERMISSIONS.STUDENT_MEDICAL_READ, module: 'students', name: 'View Medical & Emergency Records', description: 'Access sensitive student medical notes and allergies' },
  { code: PERMISSIONS.GUARDIAN_READ, module: 'guardians', name: 'Read Guardians', description: 'View parent and guardian profiles' },
  { code: PERMISSIONS.GUARDIAN_WRITE, module: 'guardians', name: 'Manage Guardians', description: 'Create and link guardians to students' },
  { code: PERMISSIONS.ADMISSIONS_MANAGE, module: 'admissions', name: 'Manage Admissions', description: 'Review, approve, and convert admission applications' },
  { code: PERMISSIONS.ACADEMICS_MANAGE, module: 'academics', name: 'Manage Academics', description: 'Configure academic years, terms, levels, classes, streams, and subjects' },
  { code: PERMISSIONS.ENROLLMENT_MANAGE, module: 'enrollments', name: 'Manage Enrolments', description: 'Enrol students into academic years, classes, and streams' },

  // Phase 3 — Attendance, Assessments, Report Cards & Promotion
  { code: PERMISSIONS.ATTENDANCE_MANAGE, module: 'attendance', name: 'Manage Attendance', description: 'Record daily, class, and lecture attendance registers' },
  { code: PERMISSIONS.ATTENDANCE_APPROVE, module: 'attendance', name: 'Approve Attendance Corrections', description: 'Approve or reject attendance correction requests' },
  { code: PERMISSIONS.ASSESSMENTS_MANAGE, module: 'assessments', name: 'Manage Assessments & Marks', description: 'Create exams, configure grading scales, and enter marks' },
  { code: PERMISSIONS.ASSESSMENTS_APPROVE, module: 'assessments', name: 'Verify, Approve & Publish Results', description: 'Verify, approve, and publish official examination results' },
  { code: PERMISSIONS.REPORT_CARDS_MANAGE, module: 'report-cards', name: 'Manage Report Cards', description: 'Generate, comment on, and export PDF report cards' },
  { code: PERMISSIONS.PROMOTION_MANAGE, module: 'promotion', name: 'Promote Students', description: 'Execute end-of-year student promotions across academic years' },

  // Phase 4 — Finance & School Fees
  { code: PERMISSIONS.FINANCE_READ, module: 'finance', name: 'Read Financial Records', description: 'View fee structures, invoices, payments, and financial reports' },
  { code: PERMISSIONS.FINANCE_WRITE, module: 'finance', name: 'Manage Finance & Billing', description: 'Create fee structures, issue invoices, record/verify payments, and allocate funds' },
  { code: PERMISSIONS.FINANCE_REFUND_APPROVE, module: 'finance', name: 'Approve Financial Refunds', description: 'Approve or reject student fee refund requests' },

  // Phase 5 — Notifications & Portals
  { code: PERMISSIONS.NOTIFICATIONS_MANAGE, module: 'notifications', name: 'Dispatch Notifications', description: 'Send multi-channel in-app, email, SMS, and push notifications' },
  { code: PERMISSIONS.ANNOUNCEMENTS_MANAGE, module: 'notifications', name: 'Manage School Announcements', description: 'Publish targeted announcements for parents, teachers, and students' },

  // Phase 7 — SaaS Subscriptions, Integrations & Documents
  { code: PERMISSIONS.SUBSCRIPTIONS_MANAGE, module: 'saas', name: 'Manage Subscriptions & Quotas', description: 'View usage limits and upgrade or manage tenant subscription plans' },
  { code: PERMISSIONS.INTEGRATIONS_MANAGE, module: 'integrations', name: 'Manage External Integrations', description: 'Configure mobile money, SMS, email, and object storage connectors' },
  { code: PERMISSIONS.DOCUMENTS_MANAGE, module: 'documents', name: 'Manage Institutional Documents', description: 'Register, verify, and audit uploaded student and school documents' },

  // Granular Admissions, Registration & Enrolment Permissions
  { code: PERMISSIONS.ADMISSIONS_APPLICATION_CREATE, module: 'admissions', name: 'Create Admission Applications', description: 'Create or submit admission applications' },
  { code: PERMISSIONS.ADMISSIONS_APPLICATION_VIEW, module: 'admissions', name: 'View Admission Applications', description: 'View admission applications and status history' },
  { code: PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW, module: 'admissions', name: 'Review Admission Applications', description: 'Record document checks, interviews, and entrance assessments' },
  { code: PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE, module: 'admissions', name: 'Approve Admission Applications', description: 'Approve admission applications and issue offer letters' },
  { code: PERMISSIONS.ADMISSIONS_APPLICATION_REJECT, module: 'admissions', name: 'Reject Admission Applications', description: 'Reject or defer admission applications' },
  { code: PERMISSIONS.STUDENTS_REGISTRATION_CREATE, module: 'registration', name: 'Initiate Student Registration', description: 'Create student registration workflows' },
  { code: PERMISSIONS.STUDENTS_REGISTRATION_VIEW, module: 'registration', name: 'View Student Registrations', description: 'Inspect student registration status and records' },
  { code: PERMISSIONS.STUDENTS_REGISTRATION_VERIFY, module: 'registration', name: 'Verify Registration Documents', description: 'Verify or reject submitted registration documents' },
  { code: PERMISSIONS.STUDENTS_REGISTRATION_APPROVE, module: 'registration', name: 'Approve Student Registration', description: 'Approve registrations and issue official student numbers' },
  { code: PERMISSIONS.STUDENTS_REGISTRATION_CANCEL, module: 'registration', name: 'Cancel Student Registration', description: 'Cancel incomplete student registrations with reason' },
  { code: PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE, module: 'registration', name: 'Configure Registration Forms & Rules', description: 'Manage versioned admission forms, requirements, and payment policies' },
  { code: PERMISSIONS.STUDENTS_ENROLMENT_CREATE, module: 'enrollments', name: 'Create Academic Enrolments', description: 'Create annual, semester, or course enrolments' },
  { code: PERMISSIONS.STUDENTS_ENROLMENT_MANAGE, module: 'enrollments', name: 'Manage Academic Enrolments & Transfers', description: 'Manage enrolment statuses, transfers, and course registrations' },
  { code: PERMISSIONS.STUDENTS_DOCUMENTS_VIEW, module: 'documents', name: 'View Student Documents', description: 'Access authorised private student and admission documents via signed URLs' },
  { code: PERMISSIONS.STUDENTS_MEDICAL_VIEW, module: 'students', name: 'View Medical & Welfare Records', description: 'Access sensitive medical, welfare, and safeguarding information' },
  { code: PERMISSIONS.STUDENTS_NUMBERING_CONFIGURE, module: 'registration', name: 'Configure Student Numbering', description: 'Configure institution student number format templates and sequences' },

  // E-Library Permissions
  { code: PERMISSIONS.LIBRARY_ACCESS, module: 'library', name: 'Access E-Library', description: 'Open the institution digital library workspace' },
  { code: PERMISSIONS.LIBRARY_RESOURCE_VIEW, module: 'library', name: 'View Library Resources', description: 'Browse, search, and read authorised digital library resources' },
  { code: PERMISSIONS.LIBRARY_RESOURCE_UPLOAD, module: 'library', name: 'Upload Library Resources', description: 'Create resource metadata and upload digital files' },
  { code: PERMISSIONS.LIBRARY_RESOURCE_EDIT, module: 'library', name: 'Edit Library Resources', description: 'Update resource metadata, tags, and audiences' },
  { code: PERMISSIONS.LIBRARY_RESOURCE_ARCHIVE, module: 'library', name: 'Archive Library Resources', description: 'Archive outdated or retired library resources' },
  { code: PERMISSIONS.LIBRARY_RESOURCE_APPROVE, module: 'library', name: 'Approve Library Resources', description: 'Approve or reject submitted digital resources' },
  { code: PERMISSIONS.LIBRARY_RESOURCE_PUBLISH, module: 'library', name: 'Publish Library Resources', description: 'Publish approved resources to authorised audiences' },
  { code: PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD, module: 'library', name: 'Download Library Resources', description: 'Download resources where permitted by policy and licence' },
  { code: PERMISSIONS.LIBRARY_RESOURCE_MANAGE_LICENCE, module: 'library', name: 'Manage Library Copyright & Licences', description: 'Manage licence terms, expiry, complaints, and suspensions' },
  { code: PERMISSIONS.LIBRARY_CATEGORY_MANAGE, module: 'library', name: 'Manage Library Categories', description: 'Create and organise library categories and taxonomies' },
  { code: PERMISSIONS.LIBRARY_COLLECTION_MANAGE, module: 'library', name: 'Manage Library Collections', description: 'Curate featured and subject collections' },
  { code: PERMISSIONS.LIBRARY_READING_LIST_CREATE, module: 'library', name: 'Create Reading Lists', description: 'Create teacher and subject reading lists' },
  { code: PERMISSIONS.LIBRARY_READING_LIST_ASSIGN, module: 'library', name: 'Assign Reading Lists', description: 'Assign reading lists to classes, grades, subjects, or programmes' },
  { code: PERMISSIONS.LIBRARY_LOAN_MANAGE, module: 'library', name: 'Manage Digital Loans', description: 'Inspect, renew, and return digital borrowing records' },
  { code: PERMISSIONS.LIBRARY_RESERVATION_MANAGE, module: 'library', name: 'Manage Library Reservations', description: 'Manage waiting queues and reservation fulfilment' },
  { code: PERMISSIONS.LIBRARY_ANALYTICS_VIEW, module: 'library', name: 'View Library Analytics', description: 'View usage, reading engagement, and popular subject reports' },
  { code: PERMISSIONS.LIBRARY_SETTINGS_MANAGE, module: 'library', name: 'Manage Library Settings', description: 'Configure library policies, approval workflows, and borrowing rules' },
  { code: PERMISSIONS.LIBRARY_STORAGE_VIEW, module: 'library', name: 'View Library Storage', description: 'Inspect storage quota consumption and quarantined files' },
];

const ALL_PERMISSION_CODES = PERMISSION_CATALOG.map((p) => p.code);

const SYSTEM_ROLES: {
  code: string;
  name: string;
  description: string;
  scope: RoleScope;
  permissions: string[];
}[] = [
  // Platform-level roles
  {
    code: SYSTEM_ROLE_CODES.SUPER_ADMIN,
    name: 'Super Administrator',
    description: 'Full platform governance across all tenants, plans, and security controls',
    scope: RoleScope.PLATFORM,
    permissions: ALL_PERMISSION_CODES,
  },
  {
    code: SYSTEM_ROLE_CODES.PLATFORM_SUPPORT_ADMIN,
    name: 'Platform Support Administrator',
    description: 'Assists tenants with onboarding, diagnostics, and read-only audits',
    scope: RoleScope.PLATFORM,
    permissions: [
      PERMISSIONS.PLATFORM_DASHBOARD_VIEW,
      PERMISSIONS.PLATFORM_TENANTS_READ,
      PERMISSIONS.TENANT_READ,
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.INSTITUTION_ONBOARD,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.USER_READ,
      PERMISSIONS.ROLE_READ,
      PERMISSIONS.PERMISSION_READ,
      PERMISSIONS.AUDIT_READ,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.PLATFORM_FINANCE_ADMIN,
    name: 'Platform Finance Administrator',
    description: 'Manages SaaS subscription plans and tenant billing health',
    scope: RoleScope.PLATFORM,
    permissions: [
      PERMISSIONS.PLATFORM_DASHBOARD_VIEW,
      PERMISSIONS.PLATFORM_TENANTS_READ,
      PERMISSIONS.PLATFORM_PLANS_MANAGE,
      PERMISSIONS.SUBSCRIPTIONS_MANAGE,
      PERMISSIONS.TENANT_READ,
      PERMISSIONS.AUDIT_READ,
    ],
  },

  // Institution-level roles
  {
    code: SYSTEM_ROLE_CODES.INSTITUTION_OWNER,
    name: 'Institution Owner',
    description: 'Full administrative control across organisation institutions and campuses',
    scope: RoleScope.TENANT,
    permissions: [
      PERMISSIONS.TENANT_READ,
      PERMISSIONS.TENANT_UPDATE,
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.INSTITUTION_CREATE,
      PERMISSIONS.INSTITUTION_UPDATE,
      PERMISSIONS.INSTITUTION_ONBOARD,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.CAMPUS_CREATE,
      PERMISSIONS.CAMPUS_UPDATE,
      PERMISSIONS.CAMPUS_DELETE,
      PERMISSIONS.USER_READ,
      PERMISSIONS.USER_INVITE,
      PERMISSIONS.USER_UPDATE,
      PERMISSIONS.ROLE_READ,
      PERMISSIONS.ROLE_MANAGE,
      PERMISSIONS.PERMISSION_READ,
      PERMISSIONS.AUDIT_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.STUDENT_WRITE,
      PERMISSIONS.STUDENT_MEDICAL_READ,
      PERMISSIONS.GUARDIAN_READ,
      PERMISSIONS.GUARDIAN_WRITE,
      PERMISSIONS.ADMISSIONS_MANAGE,
      PERMISSIONS.ACADEMICS_MANAGE,
      PERMISSIONS.ENROLLMENT_MANAGE,
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.ATTENDANCE_APPROVE,
      PERMISSIONS.ASSESSMENTS_MANAGE,
      PERMISSIONS.ASSESSMENTS_APPROVE,
      PERMISSIONS.REPORT_CARDS_MANAGE,
      PERMISSIONS.PROMOTION_MANAGE,
      PERMISSIONS.FINANCE_READ,
      PERMISSIONS.FINANCE_WRITE,
      PERMISSIONS.FINANCE_REFUND_APPROVE,
      PERMISSIONS.NOTIFICATIONS_MANAGE,
      PERMISSIONS.ANNOUNCEMENTS_MANAGE,
      PERMISSIONS.SUBSCRIPTIONS_MANAGE,
      PERMISSIONS.INTEGRATIONS_MANAGE,
      PERMISSIONS.DOCUMENTS_MANAGE,
      PERMISSIONS.ADMISSIONS_APPLICATION_CREATE,
      PERMISSIONS.ADMISSIONS_APPLICATION_VIEW,
      PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW,
      PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE,
      PERMISSIONS.ADMISSIONS_APPLICATION_REJECT,
      PERMISSIONS.STUDENTS_REGISTRATION_CREATE,
      PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
      PERMISSIONS.STUDENTS_REGISTRATION_VERIFY,
      PERMISSIONS.STUDENTS_REGISTRATION_APPROVE,
      PERMISSIONS.STUDENTS_REGISTRATION_CANCEL,
      PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE,
      PERMISSIONS.STUDENTS_ENROLMENT_CREATE,
      PERMISSIONS.STUDENTS_ENROLMENT_MANAGE,
      PERMISSIONS.STUDENTS_DOCUMENTS_VIEW,
      PERMISSIONS.STUDENTS_MEDICAL_VIEW,
      PERMISSIONS.STUDENTS_NUMBERING_CONFIGURE,
      PERMISSIONS.LIBRARY_ACCESS,
      PERMISSIONS.LIBRARY_RESOURCE_VIEW,
      PERMISSIONS.LIBRARY_RESOURCE_UPLOAD,
      PERMISSIONS.LIBRARY_RESOURCE_EDIT,
      PERMISSIONS.LIBRARY_RESOURCE_ARCHIVE,
      PERMISSIONS.LIBRARY_RESOURCE_APPROVE,
      PERMISSIONS.LIBRARY_RESOURCE_PUBLISH,
      PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD,
      PERMISSIONS.LIBRARY_RESOURCE_MANAGE_LICENCE,
      PERMISSIONS.LIBRARY_CATEGORY_MANAGE,
      PERMISSIONS.LIBRARY_COLLECTION_MANAGE,
      PERMISSIONS.LIBRARY_READING_LIST_CREATE,
      PERMISSIONS.LIBRARY_READING_LIST_ASSIGN,
      PERMISSIONS.LIBRARY_LOAN_MANAGE,
      PERMISSIONS.LIBRARY_RESERVATION_MANAGE,
      PERMISSIONS.LIBRARY_ANALYTICS_VIEW,
      PERMISSIONS.LIBRARY_SETTINGS_MANAGE,
      PERMISSIONS.LIBRARY_STORAGE_VIEW,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.SCHOOL_ADMIN,
    name: 'School Administrator',
    description: 'Manages daily school operations, staff accounts, and campuses',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.TENANT_READ,
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.INSTITUTION_UPDATE,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.CAMPUS_CREATE,
      PERMISSIONS.CAMPUS_UPDATE,
      PERMISSIONS.USER_READ,
      PERMISSIONS.USER_INVITE,
      PERMISSIONS.ROLE_READ,
      PERMISSIONS.ROLE_MANAGE,
      PERMISSIONS.PERMISSION_READ,
      PERMISSIONS.AUDIT_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.STUDENT_WRITE,
      PERMISSIONS.STUDENT_MEDICAL_READ,
      PERMISSIONS.GUARDIAN_READ,
      PERMISSIONS.GUARDIAN_WRITE,
      PERMISSIONS.ADMISSIONS_MANAGE,
      PERMISSIONS.ACADEMICS_MANAGE,
      PERMISSIONS.ENROLLMENT_MANAGE,
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.ATTENDANCE_APPROVE,
      PERMISSIONS.ASSESSMENTS_MANAGE,
      PERMISSIONS.ASSESSMENTS_APPROVE,
      PERMISSIONS.REPORT_CARDS_MANAGE,
      PERMISSIONS.PROMOTION_MANAGE,
      PERMISSIONS.FINANCE_READ,
      PERMISSIONS.NOTIFICATIONS_MANAGE,
      PERMISSIONS.ANNOUNCEMENTS_MANAGE,
      PERMISSIONS.DOCUMENTS_MANAGE,
      PERMISSIONS.ADMISSIONS_APPLICATION_CREATE,
      PERMISSIONS.ADMISSIONS_APPLICATION_VIEW,
      PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW,
      PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE,
      PERMISSIONS.ADMISSIONS_APPLICATION_REJECT,
      PERMISSIONS.STUDENTS_REGISTRATION_CREATE,
      PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
      PERMISSIONS.STUDENTS_REGISTRATION_VERIFY,
      PERMISSIONS.STUDENTS_REGISTRATION_APPROVE,
      PERMISSIONS.STUDENTS_REGISTRATION_CANCEL,
      PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE,
      PERMISSIONS.STUDENTS_ENROLMENT_CREATE,
      PERMISSIONS.STUDENTS_ENROLMENT_MANAGE,
      PERMISSIONS.STUDENTS_DOCUMENTS_VIEW,
      PERMISSIONS.STUDENTS_MEDICAL_VIEW,
      PERMISSIONS.LIBRARY_ACCESS,
      PERMISSIONS.LIBRARY_RESOURCE_VIEW,
      PERMISSIONS.LIBRARY_RESOURCE_UPLOAD,
      PERMISSIONS.LIBRARY_RESOURCE_EDIT,
      PERMISSIONS.LIBRARY_RESOURCE_ARCHIVE,
      PERMISSIONS.LIBRARY_RESOURCE_APPROVE,
      PERMISSIONS.LIBRARY_RESOURCE_PUBLISH,
      PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD,
      PERMISSIONS.LIBRARY_RESOURCE_MANAGE_LICENCE,
      PERMISSIONS.LIBRARY_CATEGORY_MANAGE,
      PERMISSIONS.LIBRARY_COLLECTION_MANAGE,
      PERMISSIONS.LIBRARY_READING_LIST_CREATE,
      PERMISSIONS.LIBRARY_READING_LIST_ASSIGN,
      PERMISSIONS.LIBRARY_LOAN_MANAGE,
      PERMISSIONS.LIBRARY_RESERVATION_MANAGE,
      PERMISSIONS.LIBRARY_ANALYTICS_VIEW,
      PERMISSIONS.LIBRARY_SETTINGS_MANAGE,
      PERMISSIONS.LIBRARY_STORAGE_VIEW,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.HEADTEACHER,
    name: 'Headteacher',
    description: 'Academic and institutional leadership',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.TENANT_READ,
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.USER_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.STUDENT_MEDICAL_READ,
      PERMISSIONS.GUARDIAN_READ,
      PERMISSIONS.ACADEMICS_MANAGE,
      PERMISSIONS.ENROLLMENT_MANAGE,
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.ATTENDANCE_APPROVE,
      PERMISSIONS.ASSESSMENTS_MANAGE,
      PERMISSIONS.ASSESSMENTS_APPROVE,
      PERMISSIONS.REPORT_CARDS_MANAGE,
      PERMISSIONS.PROMOTION_MANAGE,
      PERMISSIONS.AUDIT_READ,
      PERMISSIONS.LIBRARY_ACCESS,
      PERMISSIONS.LIBRARY_RESOURCE_VIEW,
      PERMISSIONS.LIBRARY_RESOURCE_APPROVE,
      PERMISSIONS.LIBRARY_RESOURCE_PUBLISH,
      PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD,
      PERMISSIONS.LIBRARY_ANALYTICS_VIEW,
      PERMISSIONS.LIBRARY_STORAGE_VIEW,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.DEPUTY_HEADTEACHER,
    name: 'Deputy Headteacher',
    description: 'Supports academic oversight, timetables, and discipline',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.GUARDIAN_READ,
      PERMISSIONS.ACADEMICS_MANAGE,
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.ASSESSMENTS_MANAGE,
      PERMISSIONS.LIBRARY_ACCESS,
      PERMISSIONS.LIBRARY_RESOURCE_VIEW,
      PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD,
      PERMISSIONS.LIBRARY_ANALYTICS_VIEW,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.ADMISSIONS_OFFICER,
    name: 'Admissions Officer',
    description: 'Manages prospective applications, document checks, interviews, and reviews',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.GUARDIAN_READ,
      PERMISSIONS.ADMISSIONS_MANAGE,
      PERMISSIONS.ADMISSIONS_APPLICATION_CREATE,
      PERMISSIONS.ADMISSIONS_APPLICATION_VIEW,
      PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW,
      PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
      PERMISSIONS.STUDENTS_REGISTRATION_VERIFY,
      PERMISSIONS.STUDENTS_DOCUMENTS_VIEW,
      PERMISSIONS.DOCUMENTS_MANAGE,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.REGISTRAR,
    name: 'Registrar',
    description: 'Manages admissions, enrolments, and academic records',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.STUDENT_WRITE,
      PERMISSIONS.STUDENT_MEDICAL_READ,
      PERMISSIONS.GUARDIAN_READ,
      PERMISSIONS.GUARDIAN_WRITE,
      PERMISSIONS.ADMISSIONS_MANAGE,
      PERMISSIONS.ENROLLMENT_MANAGE,
      PERMISSIONS.DOCUMENTS_MANAGE,
      PERMISSIONS.ADMISSIONS_APPLICATION_CREATE,
      PERMISSIONS.ADMISSIONS_APPLICATION_VIEW,
      PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW,
      PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE,
      PERMISSIONS.ADMISSIONS_APPLICATION_REJECT,
      PERMISSIONS.STUDENTS_REGISTRATION_CREATE,
      PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
      PERMISSIONS.STUDENTS_REGISTRATION_VERIFY,
      PERMISSIONS.STUDENTS_REGISTRATION_APPROVE,
      PERMISSIONS.STUDENTS_REGISTRATION_CANCEL,
      PERMISSIONS.STUDENTS_ENROLMENT_CREATE,
      PERMISSIONS.STUDENTS_ENROLMENT_MANAGE,
      PERMISSIONS.STUDENTS_DOCUMENTS_VIEW,
      PERMISSIONS.STUDENTS_MEDICAL_VIEW,
      PERMISSIONS.STUDENTS_NUMBERING_CONFIGURE,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.BURSAR,
    name: 'Bursar',
    description: 'Oversees institutional fee structures, invoicing, and collections',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.FINANCE_READ,
      PERMISSIONS.FINANCE_WRITE,
      PERMISSIONS.FINANCE_REFUND_APPROVE,
      PERMISSIONS.NOTIFICATIONS_MANAGE,
      PERMISSIONS.ANNOUNCEMENTS_MANAGE,
      PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.ACCOUNTANT,
    name: 'Accountant',
    description: 'Manages financial reconciliations and payment allocations',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.FINANCE_READ,
      PERMISSIONS.FINANCE_WRITE,
      PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.TEACHER,
    name: 'Teacher',
    description: 'Class attendance, assessments, and student feedback',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.ASSESSMENTS_MANAGE,
      PERMISSIONS.LIBRARY_ACCESS,
      PERMISSIONS.LIBRARY_RESOURCE_VIEW,
      PERMISSIONS.LIBRARY_RESOURCE_UPLOAD,
      PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD,
      PERMISSIONS.LIBRARY_READING_LIST_CREATE,
      PERMISSIONS.LIBRARY_READING_LIST_ASSIGN,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.LECTURER,
    name: 'Lecturer',
    description: 'Tertiary course instruction, attendance, and grading',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.ASSESSMENTS_MANAGE,
      PERMISSIONS.LIBRARY_ACCESS,
      PERMISSIONS.LIBRARY_RESOURCE_VIEW,
      PERMISSIONS.LIBRARY_RESOURCE_UPLOAD,
      PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD,
      PERMISSIONS.LIBRARY_READING_LIST_CREATE,
      PERMISSIONS.LIBRARY_READING_LIST_ASSIGN,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.DEPARTMENT_HEAD,
    name: 'Department Head',
    description: 'Oversees subject/course faculty and grade verification',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.ACADEMICS_MANAGE,
      PERMISSIONS.ASSESSMENTS_MANAGE,
      PERMISSIONS.LIBRARY_ACCESS,
      PERMISSIONS.LIBRARY_RESOURCE_VIEW,
      PERMISSIONS.LIBRARY_RESOURCE_UPLOAD,
      PERMISSIONS.LIBRARY_RESOURCE_APPROVE,
      PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD,
      PERMISSIONS.LIBRARY_READING_LIST_CREATE,
      PERMISSIONS.LIBRARY_READING_LIST_ASSIGN,
      PERMISSIONS.LIBRARY_ANALYTICS_VIEW,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.LIBRARIAN,
    name: 'Librarian',
    description: 'Library resources, digital catalogue, licensing, and student circulation access',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.LIBRARY_ACCESS,
      PERMISSIONS.LIBRARY_RESOURCE_VIEW,
      PERMISSIONS.LIBRARY_RESOURCE_UPLOAD,
      PERMISSIONS.LIBRARY_RESOURCE_EDIT,
      PERMISSIONS.LIBRARY_RESOURCE_ARCHIVE,
      PERMISSIONS.LIBRARY_RESOURCE_APPROVE,
      PERMISSIONS.LIBRARY_RESOURCE_PUBLISH,
      PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD,
      PERMISSIONS.LIBRARY_RESOURCE_MANAGE_LICENCE,
      PERMISSIONS.LIBRARY_CATEGORY_MANAGE,
      PERMISSIONS.LIBRARY_COLLECTION_MANAGE,
      PERMISSIONS.LIBRARY_READING_LIST_CREATE,
      PERMISSIONS.LIBRARY_READING_LIST_ASSIGN,
      PERMISSIONS.LIBRARY_LOAN_MANAGE,
      PERMISSIONS.LIBRARY_RESERVATION_MANAGE,
      PERMISSIONS.LIBRARY_ANALYTICS_VIEW,
      PERMISSIONS.LIBRARY_SETTINGS_MANAGE,
      PERMISSIONS.LIBRARY_STORAGE_VIEW,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.SCHOOL_NURSE,
    name: 'School Nurse',
    description: 'Authorised student medical, allergy, and welfare records without financial or admin access',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.STUDENT_MEDICAL_READ,
      PERMISSIONS.STUDENTS_MEDICAL_VIEW,
      PERMISSIONS.GUARDIAN_READ,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.RECEPTIONIST,
    name: 'Receptionist',
    description: 'Front-desk basic student and guardian directory without medical, financial, or approval access',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.CAMPUS_READ,
      PERMISSIONS.STUDENT_READ,
      PERMISSIONS.GUARDIAN_READ,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.TRANSPORT_MANAGER,
    name: 'Transport Manager',
    description: 'School transport routes and student logistics',
    scope: RoleScope.INSTITUTION,
    permissions: [PERMISSIONS.INSTITUTION_READ, PERMISSIONS.CAMPUS_READ, PERMISSIONS.STUDENT_READ],
  },
  {
    code: SYSTEM_ROLE_CODES.HOSTEL_MANAGER,
    name: 'Hostel Manager',
    description: 'Boarding facilities and residential student welfare',
    scope: RoleScope.INSTITUTION,
    permissions: [PERMISSIONS.INSTITUTION_READ, PERMISSIONS.CAMPUS_READ, PERMISSIONS.STUDENT_READ],
  },
  {
    code: SYSTEM_ROLE_CODES.PARENT,
    name: 'Parent',
    description: 'Parent portal access to linked learners',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.ADMISSIONS_APPLICATION_CREATE,
      PERMISSIONS.ADMISSIONS_APPLICATION_VIEW,
      PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
      PERMISSIONS.STUDENTS_DOCUMENTS_VIEW,
      PERMISSIONS.LIBRARY_ACCESS,
      PERMISSIONS.LIBRARY_RESOURCE_VIEW,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.GUARDIAN,
    name: 'Guardian',
    description: 'Guardian portal access to linked learners',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.ADMISSIONS_APPLICATION_CREATE,
      PERMISSIONS.ADMISSIONS_APPLICATION_VIEW,
      PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
      PERMISSIONS.STUDENTS_DOCUMENTS_VIEW,
      PERMISSIONS.LIBRARY_ACCESS,
      PERMISSIONS.LIBRARY_RESOURCE_VIEW,
    ],
  },
  {
    code: SYSTEM_ROLE_CODES.STUDENT,
    name: 'Student',
    description: 'Student portal access to timetables, results, and attendance',
    scope: RoleScope.INSTITUTION,
    permissions: [
      PERMISSIONS.INSTITUTION_READ,
      PERMISSIONS.ADMISSIONS_APPLICATION_VIEW,
      PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
      PERMISSIONS.STUDENTS_ENROLMENT_CREATE,
      PERMISSIONS.STUDENTS_DOCUMENTS_VIEW,
      PERMISSIONS.LIBRARY_ACCESS,
      PERMISSIONS.LIBRARY_RESOURCE_VIEW,
      PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD,
    ],
  },
];

export async function seedCoreCatalog(prisma: PrismaClient) {
  console.log('[Seed] Upserting permissions catalog...');
  const permMap = new Map<string, string>();
  for (const perm of PERMISSION_CATALOG) {
    const record = await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, name: perm.name, description: perm.description },
      create: perm,
    });
    permMap.set(record.code, record.id);
  }

  console.log('[Seed] Upserting system roles and role-permission mappings...');
  for (const roleDef of SYSTEM_ROLES) {
    let role = await prisma.role.findFirst({
      where: { tenantId: null, code: roleDef.code },
    });

    if (!role) {
      role = await prisma.role.create({
        data: {
          tenantId: null,
          code: roleDef.code,
          name: roleDef.name,
          description: roleDef.description,
          scope: roleDef.scope,
          isSystem: true,
        },
      });
    } else {
      role = await prisma.role.update({
        where: { id: role.id },
        data: {
          name: roleDef.name,
          description: roleDef.description,
          scope: roleDef.scope,
          isSystem: true,
        },
      });
    }

    for (const permCode of roleDef.permissions) {
      const permissionId = permMap.get(permCode);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId,
        },
      });
    }
  }

  console.log('[Seed] Upserting SaaS subscription plans...');
  const plans = [
    {
      code: 'STARTER',
      name: 'Starter School',
      description: 'Single-campus primary or early childhood school',
      monthlyPrice: '1500.00',
      annualPrice: '15000.00',
      currency: 'ZMW',
      maxInstitutions: 1,
      maxCampuses: 1,
      maxStudents: 500,
    },
    {
      code: 'STANDARD',
      name: 'Standard Institution',
      description: 'Multi-campus primary, secondary, or combined school',
      monthlyPrice: '4500.00',
      annualPrice: '45000.00',
      currency: 'ZMW',
      maxInstitutions: 3,
      maxCampuses: 6,
      maxStudents: 2500,
    },
    {
      code: 'ENTERPRISE',
      name: 'Education Group & Tertiary',
      description: 'Large school groups, colleges, and universities across multiple campuses',
      monthlyPrice: '12500.00',
      annualPrice: '125000.00',
      currency: 'ZMW',
      maxInstitutions: 25,
      maxCampuses: 100,
      maxStudents: 50000,
    },
  ];

  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { code: plan.code },
      update: {
        name: plan.name,
        description: plan.description,
        monthlyPrice: plan.monthlyPrice,
        annualPrice: plan.annualPrice,
        currency: plan.currency,
        maxInstitutions: plan.maxInstitutions,
        maxCampuses: plan.maxCampuses,
        maxStudents: plan.maxStudents,
      },
      create: plan,
    });
  }
}

async function seedDevelopmentDemoData(prisma: PrismaClient) {
  if (process.env.NODE_ENV === 'production' || process.env.ZAMEDU_ALLOW_DEMO_SEED !== 'true') {
    console.log('[Seed] Skipping demo seed (requires NODE_ENV !== production and ZAMEDU_ALLOW_DEMO_SEED=true).');
    return;
  }

  console.log('[Seed] Seeding DEVELOPMENT/DEMO accounts and tenants...');

  const hash = (pw: string) =>
    argon2.hash(pw, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

  // 1) Platform Super Admin
  const superAdminRole = await prisma.role.findFirstOrThrow({
    where: { tenantId: null, code: SYSTEM_ROLE_CODES.SUPER_ADMIN },
  });
  const ownerRole = await prisma.role.findFirstOrThrow({
    where: { tenantId: null, code: SYSTEM_ROLE_CODES.INSTITUTION_OWNER },
  });
  const standardPlan = await prisma.plan.findUniqueOrThrow({ where: { code: 'STANDARD' } });
  const enterprisePlan = await prisma.plan.findUniqueOrThrow({ where: { code: 'ENTERPRISE' } });

  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@zamedu.zm' },
    update: {},
    create: {
      email: 'superadmin@zamedu.zm',
      passwordHash: await hash('ZameduAdmin#2026!'),
      firstName: 'Chanda',
      lastName: 'Mulenga',
      phone: '+260977000100',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.userPlatformRole.upsert({
    where: { userId_roleId: { userId: superAdmin.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: superAdmin.id, roleId: superAdminRole.id },
  });

  // 2) Demo Tenant A: Lusaka Heritage Schools Group
  const tenantA = await prisma.tenant.upsert({
    where: { slug: 'lusaka-heritage-schools' },
    update: {},
    create: {
      name: 'Lusaka Heritage Schools Group',
      slug: 'lusaka-heritage-schools',
      status: TenantStatus.ACTIVE,
      countryCode: 'ZM',
      defaultCurrency: 'ZMW',
      defaultTimezone: 'Africa/Lusaka',
      billingEmail: 'finance@lusakaheritage.edu.zm',
      phone: '+260211254800',
    },
  });

  const existingSubA = await prisma.subscription.findFirst({ where: { tenantId: tenantA.id } });
  if (!existingSubA) {
    await prisma.subscription.create({
      data: {
        tenantId: tenantA.id,
        planId: enterprisePlan.id,
        status: SubscriptionStatus.ACTIVE,
      },
    });
  }

  const instA1 = await prisma.institution.upsert({
    where: { tenantId_code: { tenantId: tenantA.id, code: 'LHA-MAIN' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      name: 'Lusaka Heritage Academy',
      code: 'LHA-MAIN',
      slug: 'lusaka-heritage-academy',
      type: InstitutionType.COMBINED_SCHOOL,
      ownership: InstitutionOwnership.PRIVATE,
      registrationNumber: 'MOE-LSK-2018-0421',
      email: 'info@lusakaheritage.edu.zm',
      phone: '+260211254801',
      address: 'Plot 412 Kabulonga Road',
      city: 'Lusaka',
      province: 'Lusaka',
      countryCode: 'ZM',
      timezone: 'Africa/Lusaka',
      currency: 'ZMW',
      academicCalendarType: AcademicCalendarType.TERMS,
      primaryColor: '#173B65',
      secondaryColor: '#0D9488',
      motto: 'Excellence Through Integrity',
      onboardingCompletedAt: new Date(),
    },
  });

  const campusKabulonga = await prisma.campus.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: tenantA.id,
        institutionId: instA1.id,
        code: 'KABULONGA',
      },
    },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      name: 'Kabulonga Main Campus',
      code: 'KABULONGA',
      isPrimary: true,
      address: 'Plot 412 Kabulonga Road',
      city: 'Lusaka',
      province: 'Lusaka',
      phone: '+260211254801',
    },
  });

  await prisma.campus.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: tenantA.id,
        institutionId: instA1.id,
        code: 'WOODLANDS',
      },
    },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      name: 'Woodlands Secondary Annex',
      code: 'WOODLANDS',
      isPrimary: false,
      address: 'Plot 89 Independence Avenue, Woodlands',
      city: 'Lusaka',
      province: 'Lusaka',
      phone: '+260211254802',
    },
  });

  const ownerA = await prisma.user.upsert({
    where: { email: 'owner@lusakaheritage.edu.zm' },
    update: {},
    create: {
      email: 'owner@lusakaheritage.edu.zm',
      passwordHash: await hash('HeritageOwner#2026!'),
      firstName: 'Mwamba',
      lastName: 'Phiri',
      phone: '+260977111222',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });

  const existingMembershipA = await prisma.membership.findFirst({
    where: { userId: ownerA.id, tenantId: tenantA.id, institutionId: null },
  });
  if (!existingMembershipA) {
    const mA = await prisma.membership.create({
      data: {
        userId: ownerA.id,
        tenantId: tenantA.id,
        institutionId: null,
        status: MembershipStatus.ACTIVE,
      },
    });
    await prisma.membershipRole.create({
      data: { tenantId: tenantA.id, membershipId: mA.id, roleId: ownerRole.id },
    });
  }

  // 3) Demo Tenant B: Copperbelt Institute of Technology
  const tenantB = await prisma.tenant.upsert({
    where: { slug: 'copperbelt-institute-tech' },
    update: {},
    create: {
      name: 'Copperbelt Institute of Technology',
      slug: 'copperbelt-institute-tech',
      status: TenantStatus.TRIAL,
      countryCode: 'ZM',
      defaultCurrency: 'ZMW',
      defaultTimezone: 'Africa/Lusaka',
      billingEmail: 'accounts@copperbelttech.edu.zm',
      phone: '+260212221900',
    },
  });

  const existingSubB = await prisma.subscription.findFirst({ where: { tenantId: tenantB.id } });
  if (!existingSubB) {
    await prisma.subscription.create({
      data: {
        tenantId: tenantB.id,
        planId: standardPlan.id,
        status: SubscriptionStatus.TRIALING,
      },
    });
  }

  const instB1 = await prisma.institution.upsert({
    where: { tenantId_code: { tenantId: tenantB.id, code: 'CIT-KITWE' } },
    update: {},
    create: {
      tenantId: tenantB.id,
      name: 'Copperbelt Institute of Technology — Kitwe',
      code: 'CIT-KITWE',
      slug: 'copperbelt-institute-kitwe',
      type: InstitutionType.COLLEGE,
      ownership: InstitutionOwnership.GRANT_AIDED,
      registrationNumber: 'TEVETA-CB-2020-0118',
      email: 'registrar@copperbelttech.edu.zm',
      phone: '+260212221901',
      address: 'Jambo Drive, Riverside',
      city: 'Kitwe',
      province: 'Copperbelt',
      countryCode: 'ZM',
      timezone: 'Africa/Lusaka',
      currency: 'ZMW',
      academicCalendarType: AcademicCalendarType.SEMESTERS,
      primaryColor: '#1E3A8A',
      secondaryColor: '#2563EB',
      motto: 'Skills for Industrial Transformation',
      onboardingCompletedAt: new Date(),
    },
  });

  await prisma.campus.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: tenantB.id,
        institutionId: instB1.id,
        code: 'RIVERSIDE',
      },
    },
    update: {},
    create: {
      tenantId: tenantB.id,
      institutionId: instB1.id,
      name: 'Riverside Main Campus',
      code: 'RIVERSIDE',
      isPrimary: true,
      address: 'Jambo Drive, Riverside',
      city: 'Kitwe',
      province: 'Copperbelt',
      phone: '+260212221901',
    },
  });

  const ownerB = await prisma.user.upsert({
    where: { email: 'registrar@copperbelttech.edu.zm' },
    update: {},
    create: {
      email: 'registrar@copperbelttech.edu.zm',
      passwordHash: await hash('Copperbelt#2026!'),
      firstName: 'Bwalya',
      lastName: 'Chileshe',
      phone: '+260966333444',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });

  const existingMembershipB = await prisma.membership.findFirst({
    where: { userId: ownerB.id, tenantId: tenantB.id, institutionId: null },
  });
  if (!existingMembershipB) {
    const mB = await prisma.membership.create({
      data: {
        userId: ownerB.id,
        tenantId: tenantB.id,
        institutionId: null,
        status: MembershipStatus.ACTIVE,
      },
    });
    await prisma.membershipRole.create({
      data: { tenantId: tenantB.id, membershipId: mB.id, roleId: ownerRole.id },
    });
  }

  // 4) Phase 2 Demo Academic Structure, Students, Guardians & Admissions for Lusaka Heritage Academy
  const ay2026 = await prisma.academicYear.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'AY-2026' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      name: '2026 Academic Year',
      code: 'AY-2026',
      startDate: new Date('2026-01-12'),
      endDate: new Date('2026-12-04'),
      isCurrent: true,
      status: AcademicYearStatus.ACTIVE,
    },
  });

  for (const term of [
    { code: 'T1-2026', name: 'Term 1', sequence: 1, start: '2026-01-12', end: '2026-04-10', current: false },
    { code: 'T2-2026', name: 'Term 2', sequence: 2, start: '2026-05-04', end: '2026-08-07', current: false },
    { code: 'T3-2026', name: 'Term 3', sequence: 3, start: '2026-09-07', end: '2026-12-04', current: true },
  ]) {
    await prisma.term.upsert({
      where: { tenantId_academicYearId_code: { tenantId: tenantA.id, academicYearId: ay2026.id, code: term.code } },
      update: {},
      create: {
        tenantId: tenantA.id,
        institutionId: instA1.id,
        academicYearId: ay2026.id,
        name: term.name,
        code: term.code,
        sequence: term.sequence,
        startDate: new Date(term.start),
        endDate: new Date(term.end),
        isCurrent: term.current,
      },
    });
  }

  const levelPrimary = await prisma.educationLevel.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'PRIMARY' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      name: 'Primary School',
      code: 'PRIMARY',
      sequence: 1,
      description: 'Grades 1 to 7 foundation curriculum',
    },
  });

  const levelSecondary = await prisma.educationLevel.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'SECONDARY' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      name: 'Secondary School',
      code: 'SECONDARY',
      sequence: 2,
      description: 'Grades 8 to 12 junior and senior secondary',
    },
  });

  const grade7 = await prisma.gradeLevel.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'G7' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      educationLevelId: levelPrimary.id,
      name: 'Grade 7',
      code: 'G7',
      sequence: 7,
    },
  });

  const grade8 = await prisma.gradeLevel.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'G8' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      educationLevelId: levelSecondary.id,
      name: 'Grade 8',
      code: 'G8',
      sequence: 8,
    },
  });

  const grade10 = await prisma.gradeLevel.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'G10' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      educationLevelId: levelSecondary.id,
      name: 'Grade 10',
      code: 'G10',
      sequence: 10,
    },
  });

  const classG8 = await prisma.classGroup.upsert({
    where: {
      tenantId_academicYearId_campusId_code: {
        tenantId: tenantA.id,
        academicYearId: ay2026.id,
        campusId: campusKabulonga.id,
        code: 'G8-2026',
      },
    },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      campusId: campusKabulonga.id,
      academicYearId: ay2026.id,
      gradeLevelId: grade8.id,
      name: 'Grade 8 (2026)',
      code: 'G8-2026',
      capacity: 80,
    },
  });

  const stream8A = await prisma.stream.upsert({
    where: { tenantId_classGroupId_code: { tenantId: tenantA.id, classGroupId: classG8.id, code: '8A' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      classGroupId: classG8.id,
      name: 'Stream 8A (STEM)',
      code: '8A',
      capacity: 40,
    },
  });

  await prisma.stream.upsert({
    where: { tenantId_classGroupId_code: { tenantId: tenantA.id, classGroupId: classG8.id, code: '8B' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      classGroupId: classG8.id,
      name: 'Stream 8B (General)',
      code: '8B',
      capacity: 40,
    },
  });

  for (const subj of [
    { code: 'MATH', name: 'Mathematics', department: 'Sciences', isCore: true, levelId: levelSecondary.id },
    { code: 'ENG', name: 'English Language', department: 'Languages', isCore: true, levelId: levelSecondary.id },
    { code: 'SCI', name: 'Integrated Science', department: 'Sciences', isCore: true, levelId: levelSecondary.id },
    { code: 'CS', name: 'Computer Studies', department: 'Technology', isCore: false, levelId: levelSecondary.id },
    { code: 'CIV', name: 'Civic Education', department: 'Humanities', isCore: true, levelId: levelSecondary.id },
  ]) {
    await prisma.subject.upsert({
      where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: subj.code } },
      update: {},
      create: {
        tenantId: tenantA.id,
        institutionId: instA1.id,
        educationLevelId: subj.levelId,
        name: subj.name,
        code: subj.code,
        department: subj.department,
        isCore: subj.isCore,
      },
    });
  }

  const student1 = await prisma.student.upsert({
    where: {
      tenantId_institutionId_admissionNumber: {
        tenantId: tenantA.id,
        institutionId: instA1.id,
        admissionNumber: 'LHA-2026-0001',
      },
    },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      campusId: campusKabulonga.id,
      admissionNumber: 'LHA-2026-0001',
      firstName: 'Natasha',
      middleName: 'Mutale',
      lastName: 'Banda',
      dateOfBirth: new Date('2012-06-14'),
      gender: Gender.FEMALE,
      address: 'Plot 18 Leopards Hill Road, Lusaka',
      previousSchool: 'Kabulonga Primary School',
      bloodGroup: 'O+',
      allergies: 'None reported',
      emergencyContactName: 'Grace Banda',
      emergencyContactPhone: '+260977456100',
      emergencyContactRelation: 'Mother',
      status: StudentStatus.ACTIVE,
    },
  });

  const student2 = await prisma.student.upsert({
    where: {
      tenantId_institutionId_admissionNumber: {
        tenantId: tenantA.id,
        institutionId: instA1.id,
        admissionNumber: 'LHA-2026-0002',
      },
    },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      campusId: campusKabulonga.id,
      admissionNumber: 'LHA-2026-0002',
      firstName: 'Kabwe',
      lastName: 'Mwanza',
      dateOfBirth: new Date('2012-03-22'),
      gender: Gender.MALE,
      address: 'Plot 77 Roma Park, Lusaka',
      previousSchool: 'Northmead Primary',
      bloodGroup: 'A+',
      emergencyContactName: 'Joseph Mwanza',
      emergencyContactPhone: '+260966789200',
      emergencyContactRelation: 'Father',
      status: StudentStatus.ACTIVE,
    },
  });

  let guardian1 = await prisma.guardian.findFirst({
    where: { tenantId: tenantA.id, institutionId: instA1.id, phone: '+260977456100' },
  });
  if (!guardian1) {
    guardian1 = await prisma.guardian.create({
      data: {
        tenantId: tenantA.id,
        institutionId: instA1.id,
        firstName: 'Grace',
        lastName: 'Banda',
        phone: '+260977456100',
        email: 'grace.banda@example.zm',
        occupation: 'Civil Engineer',
        address: 'Plot 18 Leopards Hill Road, Lusaka',
      },
    });
  }

  await prisma.studentGuardian.upsert({
    where: { tenantId_studentId_guardianId: { tenantId: tenantA.id, studentId: student1.id, guardianId: guardian1.id } },
    update: {},
    create: {
      tenantId: tenantA.id,
      studentId: student1.id,
      guardianId: guardian1.id,
      relationship: 'Mother',
      isPrimary: true,
      isFinanciallyResponsible: true,
      canPickup: true,
    },
  });

  for (const st of [student1, student2]) {
    const existingEnroll = await prisma.enrollment.findFirst({
      where: { tenantId: tenantA.id, studentId: st.id, academicYearId: ay2026.id, termId: null },
    });
    if (!existingEnroll) {
      await prisma.enrollment.create({
        data: {
          tenantId: tenantA.id,
          institutionId: instA1.id,
          studentId: st.id,
          academicYearId: ay2026.id,
          campusId: campusKabulonga.id,
          gradeLevelId: grade8.id,
          classGroupId: classG8.id,
          streamId: stream8A.id,
          status: EnrollmentStatus.ACTIVE,
        },
      });
    }
  }

  await prisma.admissionApplication.upsert({
    where: {
      tenantId_institutionId_applicationNumber: {
        tenantId: tenantA.id,
        institutionId: instA1.id,
        applicationNumber: 'APP-2026-0001',
      },
    },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      campusId: campusKabulonga.id,
      academicYearId: ay2026.id,
      targetGradeLevelId: grade10.id,
      applicationNumber: 'APP-2026-0001',
      firstName: 'Chisomo',
      lastName: 'Tembo',
      dateOfBirth: new Date('2010-09-05'),
      gender: Gender.FEMALE,
      previousSchool: 'Munali Junior Secondary',
      guardianName: 'Patrick Tembo',
      guardianRelationship: 'Father',
      guardianPhone: '+260977889900',
      guardianEmail: 'patrick.tembo@example.zm',
      admissionFeeAmount: '500.00',
      admissionFeePaid: true,
      status: AdmissionStatus.APPROVED,
      reviewNotes: 'All ECZ Grade 9 transcripts verified. Ready for enrolment.',
      reviewedAt: new Date(),
    },
  });

  await prisma.admissionApplication.upsert({
    where: {
      tenantId_institutionId_applicationNumber: {
        tenantId: tenantA.id,
        institutionId: instA1.id,
        applicationNumber: 'APP-2026-0002',
      },
    },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      campusId: campusKabulonga.id,
      academicYearId: ay2026.id,
      targetGradeLevelId: grade7.id,
      applicationNumber: 'APP-2026-0002',
      firstName: 'Lombe',
      lastName: 'Kalumba',
      dateOfBirth: new Date('2014-01-19'),
      gender: Gender.MALE,
      previousSchool: 'Woodlands B Primary',
      guardianName: 'Miriam Kalumba',
      guardianRelationship: 'Mother',
      guardianPhone: '+260955112233',
      admissionFeeAmount: '500.00',
      admissionFeePaid: false,
      status: AdmissionStatus.SUBMITTED,
    },
  });

  // 5) Phase 3 Demo Data: Curriculum, Staff, Timetable, Grading Scale, Attendance & Assessments
  const curr = await prisma.curriculum.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'LHA-SEC' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      name: 'Secondary Competency Framework',
      code: 'LHA-SEC',
      description: 'Configurable secondary curriculum supporting STEM and Humanities tracks',
    },
  });

  await prisma.curriculumVersion.upsert({
    where: { tenantId_curriculumId_versionLabel: { tenantId: tenantA.id, curriculumId: curr.id, versionLabel: 'v2026.1' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      curriculumId: curr.id,
      versionLabel: 'v2026.1',
      effectiveFrom: new Date('2026-01-12'),
      learningAreas: ['Mathematics & Numeracy', 'Natural Sciences', 'Languages & Literacy', 'Digital Skills'],
      learningOutcomes: ['Critical problem solving', 'Scientific inquiry', 'Effective written communication'],
    },
  });

  const teacher1 = await prisma.staffProfile.upsert({
    where: { tenantId_institutionId_employeeNumber: { tenantId: tenantA.id, institutionId: instA1.id, employeeNumber: 'STF-001' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      campusId: campusKabulonga.id,
      employeeNumber: 'STF-001',
      firstName: 'Kelvin',
      lastName: 'Mwila',
      email: 'k.mwila@lusakaheritage.edu.zm',
      phone: '+260977220011',
      staffType: StaffType.TEACHER,
      department: 'Sciences',
      specialization: 'Mathematics & Physics',
    },
  });

  const teacher2 = await prisma.staffProfile.upsert({
    where: { tenantId_institutionId_employeeNumber: { tenantId: tenantA.id, institutionId: instA1.id, employeeNumber: 'STF-002' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      campusId: campusKabulonga.id,
      employeeNumber: 'STF-002',
      firstName: 'Theresa',
      lastName: 'Chanda',
      email: 't.chanda@lusakaheritage.edu.zm',
      phone: '+260977220022',
      staffType: StaffType.TEACHER,
      department: 'Languages',
      specialization: 'English Language & Literature',
    },
  });

  const mathSubj = await prisma.subject.findFirstOrThrow({
    where: { tenantId: tenantA.id, institutionId: instA1.id, code: 'MATH' },
  });
  const engSubj = await prisma.subject.findFirstOrThrow({
    where: { tenantId: tenantA.id, institutionId: instA1.id, code: 'ENG' },
  });
  const term3 = await prisma.term.findFirstOrThrow({
    where: { tenantId: tenantA.id, academicYearId: ay2026.id, code: 'T3-2026' },
  });

  const csMath = await prisma.classSubject.upsert({
    where: {
      tenantId_classGroupId_streamId_subjectId: {
        tenantId: tenantA.id,
        classGroupId: classG8.id,
        streamId: stream8A.id,
        subjectId: mathSubj.id,
      },
    },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      academicYearId: ay2026.id,
      classGroupId: classG8.id,
      streamId: stream8A.id,
      subjectId: mathSubj.id,
      teacherId: teacher1.id,
      periodsPerWeek: 5,
    },
  });

  const csEng = await prisma.classSubject.upsert({
    where: {
      tenantId_classGroupId_streamId_subjectId: {
        tenantId: tenantA.id,
        classGroupId: classG8.id,
        streamId: stream8A.id,
        subjectId: engSubj.id,
      },
    },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      academicYearId: ay2026.id,
      classGroupId: classG8.id,
      streamId: stream8A.id,
      subjectId: engSubj.id,
      teacherId: teacher2.id,
      periodsPerWeek: 5,
    },
  });

  const existingSlot = await prisma.timetableSlot.findFirst({
    where: { tenantId: tenantA.id, classSubjectId: csMath.id },
  });
  if (!existingSlot) {
    await prisma.timetableSlot.createMany({
      data: [
        { tenantId: tenantA.id, classSubjectId: csMath.id, dayOfWeek: DayOfWeek.MONDAY, startTime: '08:00', endTime: '08:45', room: 'Room 101' },
        { tenantId: tenantA.id, classSubjectId: csEng.id, dayOfWeek: DayOfWeek.MONDAY, startTime: '08:45', endTime: '09:30', room: 'Room 101' },
        { tenantId: tenantA.id, classSubjectId: csMath.id, dayOfWeek: DayOfWeek.WEDNESDAY, startTime: '10:00', endTime: '10:45', room: 'Lab B' },
      ],
    });
  }

  // Configurable Grading Scale (Distinction -> Fail)
  const scale = await prisma.gradingScale.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'STD-100' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      name: 'Standard Percentage Scale (A–F)',
      code: 'STD-100',
      description: 'Configurable 100-point institutional grading scale',
      isDefault: true,
    },
  });

  const existingBands = await prisma.gradeBand.count({ where: { tenantId: tenantA.id, gradingScaleId: scale.id } });
  if (existingBands === 0) {
    await prisma.gradeBand.createMany({
      data: [
        { tenantId: tenantA.id, gradingScaleId: scale.id, grade: 'A+', minScore: '90.00', maxScore: '100.00', gradePoint: '4.00', remark: 'Distinction', isPassing: true },
        { tenantId: tenantA.id, gradingScaleId: scale.id, grade: 'A', minScore: '80.00', maxScore: '89.99', gradePoint: '3.70', remark: 'Excellent', isPassing: true },
        { tenantId: tenantA.id, gradingScaleId: scale.id, grade: 'B', minScore: '70.00', maxScore: '79.99', gradePoint: '3.00', remark: 'Merit', isPassing: true },
        { tenantId: tenantA.id, gradingScaleId: scale.id, grade: 'C', minScore: '60.00', maxScore: '69.99', gradePoint: '2.50', remark: 'Credit', isPassing: true },
        { tenantId: tenantA.id, gradingScaleId: scale.id, grade: 'D', minScore: '50.00', maxScore: '59.99', gradePoint: '2.00', remark: 'Pass', isPassing: true },
        { tenantId: tenantA.id, gradingScaleId: scale.id, grade: 'F', minScore: '0.00', maxScore: '49.99', gradePoint: '0.00', remark: 'Fail', isPassing: false },
      ],
    });
  }

  // Seed one sample attendance session & published Math assessment so Report Cards work out-of-the-box
  const existingAtt = await prisma.attendanceSession.findFirst({
    where: { tenantId: tenantA.id, classGroupId: classG8.id },
  });
  if (!existingAtt) {
    const sess = await prisma.attendanceSession.create({
      data: {
        tenantId: tenantA.id,
        institutionId: instA1.id,
        campusId: campusKabulonga.id,
        academicYearId: ay2026.id,
        termId: term3.id,
        classGroupId: classG8.id,
        streamId: stream8A.id,
        sessionDate: new Date('2026-10-12'),
        sessionType: AttendanceSessionType.DAILY,
        status: 'SUBMITTED',
      },
    });
    await prisma.attendanceRecord.createMany({
      data: [
        { tenantId: tenantA.id, sessionId: sess.id, studentId: student1.id, status: AttendanceStatus.PRESENT },
        { tenantId: tenantA.id, sessionId: sess.id, studentId: student2.id, status: AttendanceStatus.PRESENT },
      ],
    });
  }

  const existingAssessment = await prisma.assessment.findFirst({
    where: { tenantId: tenantA.id, classGroupId: classG8.id, subjectId: mathSubj.id },
  });
  if (!existingAssessment) {
    const bands = await prisma.gradeBand.findMany({ where: { gradingScaleId: scale.id } });
    const mathExam = await prisma.assessment.create({
      data: {
        tenantId: tenantA.id,
        institutionId: instA1.id,
        academicYearId: ay2026.id,
        termId: term3.id,
        classGroupId: classG8.id,
        subjectId: mathSubj.id,
        gradingScaleId: scale.id,
        name: 'Term 3 Mathematics Final',
        status: AssessmentStatus.PUBLISHED,
        gradingScaleSnapshot: { scaleName: scale.name, bands },
        publishedAt: new Date(),
      },
    });
    const compCa = await prisma.assessmentComponent.create({
      data: { tenantId: tenantA.id, assessmentId: mathExam.id, name: 'Continuous Assessment', category: 'CA', maxScore: '30.00', weight: '30.00', sequence: 1 },
    });
    const compExam = await prisma.assessmentComponent.create({
      data: { tenantId: tenantA.id, assessmentId: mathExam.id, name: 'End of Term Exam', category: 'EXAM', maxScore: '70.00', weight: '70.00', sequence: 2 },
    });
    await prisma.assessmentResult.createMany({
      data: [
        {
          tenantId: tenantA.id,
          assessmentId: mathExam.id,
          studentId: student1.id,
          componentScores: { [compCa.id]: 26, [compExam.id]: 61 },
          weightedTotal: '87.00',
          percentage: '87.00',
          grade: 'A',
          gradePoint: '3.70',
          remark: 'Excellent',
          teacherComment: 'Strong analytical work in algebra and geometry.',
        },
        {
          tenantId: tenantA.id,
          assessmentId: mathExam.id,
          studentId: student2.id,
          componentScores: { [compCa.id]: 22, [compExam.id]: 52 },
          weightedTotal: '74.00',
          percentage: '74.00',
          grade: 'B',
          gradePoint: '3.00',
          remark: 'Merit',
          teacherComment: 'Consistent effort; practice word problems.',
        },
      ],
    });
  }

  // Tertiary Programme & Courses for Copperbelt Institute of Technology
  const dipEng = await prisma.program.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantB.id, institutionId: instB1.id, code: 'DIP-EEE' } },
    update: {},
    create: {
      tenantId: tenantB.id,
      institutionId: instB1.id,
      name: 'Diploma in Electrical & Electronics Engineering',
      code: 'DIP-EEE',
      awardLevel: 'Diploma',
      durationYears: 3,
    },
  });

  await prisma.course.upsert({
    where: { tenantId_programId_code: { tenantId: tenantB.id, programId: dipEng.id, code: 'EEE-101' } },
    update: {},
    create: {
      tenantId: tenantB.id,
      programId: dipEng.id,
      name: 'Circuit Theory I',
      code: 'EEE-101',
      creditValue: '4.00',
      semesterNumber: 1,
    },
  });

  // 6) Phase 4 Demo Finance Data (ZMW) for Lusaka Heritage Academy
  const catTuition = await prisma.feeCategory.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'TUITION' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      name: 'Tuition Fee',
      code: 'TUITION',
      description: 'Core term tuition fee',
      isMandatory: true,
    },
  });

  const catLab = await prisma.feeCategory.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'LAB-ICT' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      name: 'Science & ICT Lab Levy',
      code: 'LAB-ICT',
      description: 'Laboratory consumables and computer lab access',
      isMandatory: true,
    },
  });

  const catTransport = await prisma.feeCategory.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'TRANSPORT' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      name: 'School Bus Transport',
      code: 'TRANSPORT',
      description: 'Optional Lusaka route school bus transport',
      isMandatory: false,
    },
  });

  const feeStruct = await prisma.feeStructure.upsert({
    where: { tenantId_institutionId_code: { tenantId: tenantA.id, institutionId: instA1.id, code: 'G8-T3-2026' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      academicYearId: ay2026.id,
      termId: term3.id,
      gradeLevelId: grade8.id,
      name: 'Grade 8 Term 3 Fees (2026)',
      code: 'G8-T3-2026',
      frequency: FeeFrequency.TERM,
      currency: 'ZMW',
      totalAmount: '8750.00',
    },
  });

  const existingStructItems = await prisma.feeStructureItem.count({
    where: { tenantId: tenantA.id, feeStructureId: feeStruct.id },
  });
  if (existingStructItems === 0) {
    await prisma.feeStructureItem.createMany({
      data: [
        { tenantId: tenantA.id, feeStructureId: feeStruct.id, feeCategoryId: catTuition.id, description: 'Grade 8 Term 3 Tuition', amount: '7500.00' },
        { tenantId: tenantA.id, feeStructureId: feeStruct.id, feeCategoryId: catLab.id, description: 'Science & ICT Lab Levy', amount: '1250.00' },
      ],
    });
  }

  const inv1 = await prisma.invoice.upsert({
    where: { tenantId_institutionId_invoiceNumber: { tenantId: tenantA.id, institutionId: instA1.id, invoiceNumber: 'INV-2026-0001' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      studentId: student1.id,
      academicYearId: ay2026.id,
      termId: term3.id,
      feeStructureId: feeStruct.id,
      invoiceNumber: 'INV-2026-0001',
      currency: 'ZMW',
      subtotal: '8750.00',
      discountTotal: '0.00',
      totalAmount: '8750.00',
      paidAmount: '5000.00',
      balance: '3750.00',
      status: InvoiceStatus.PARTIALLY_PAID,
      dueDate: new Date('2026-10-15'),
      items: {
        create: [
          { feeCategoryId: catTuition.id, description: 'Grade 8 Term 3 Tuition', quantity: 1, unitAmount: '7500.00', lineTotal: '7500.00', isDiscount: false },
          { feeCategoryId: catLab.id, description: 'Science & ICT Lab Levy', quantity: 1, unitAmount: '1250.00', lineTotal: '1250.00', isDiscount: false },
        ],
      },
    },
  });

  await prisma.invoice.upsert({
    where: { tenantId_institutionId_invoiceNumber: { tenantId: tenantA.id, institutionId: instA1.id, invoiceNumber: 'INV-2026-0002' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      studentId: student2.id,
      academicYearId: ay2026.id,
      termId: term3.id,
      feeStructureId: feeStruct.id,
      invoiceNumber: 'INV-2026-0002',
      currency: 'ZMW',
      subtotal: '10250.00',
      discountTotal: '1000.00',
      totalAmount: '9250.00',
      paidAmount: '0.00',
      balance: '9250.00',
      status: InvoiceStatus.ISSUED,
      dueDate: new Date('2026-10-15'),
      items: {
        create: [
          { feeCategoryId: catTuition.id, description: 'Grade 8 Term 3 Tuition', quantity: 1, unitAmount: '7500.00', lineTotal: '7500.00', isDiscount: false },
          { feeCategoryId: catLab.id, description: 'Science & ICT Lab Levy', quantity: 1, unitAmount: '1250.00', lineTotal: '1250.00', isDiscount: false },
          { feeCategoryId: catTransport.id, description: 'School Bus Transport (Roma Route)', quantity: 1, unitAmount: '1500.00', lineTotal: '1500.00', isDiscount: false },
          { description: 'Academic Merit Bursary', quantity: 1, unitAmount: '1000.00', lineTotal: '1000.00', isDiscount: true, discountType: 'BURSARY' },
        ],
      },
    },
  });

  const pay1 = await prisma.payment.upsert({
    where: { tenantId_institutionId_receiptNumber: { tenantId: tenantA.id, institutionId: instA1.id, receiptNumber: 'RCP-2026-0001' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      studentId: student1.id,
      receiptNumber: 'RCP-2026-0001',
      currency: 'ZMW',
      amount: '5000.00',
      allocatedAmount: '5000.00',
      unallocatedAmount: '0.00',
      method: PaymentMethod.BANK_TRANSFER,
      providerName: 'Bank Transfer (ZANACO / FNB / Stanbic)',
      providerReference: 'ZNCO-20260918-88412',
      externalTransactionId: 'BANK-CONF-88412',
      settlementStatus: SettlementStatus.SETTLED,
      settledAt: new Date('2026-09-18'),
      payerName: 'Grace Banda',
      payerPhone: '+260977456100',
    },
  });

  const existingAlloc = await prisma.paymentAllocation.count({
    where: { tenantId: tenantA.id, paymentId: pay1.id },
  });
  if (existingAlloc === 0) {
    await prisma.paymentAllocation.create({
      data: {
        tenantId: tenantA.id,
        paymentId: pay1.id,
        invoiceId: inv1.id,
        amount: '5000.00',
      },
    });
  }

  // Pending MTN Mobile Money payment awaiting server-side verification
  await prisma.payment.upsert({
    where: { tenantId_institutionId_receiptNumber: { tenantId: tenantA.id, institutionId: instA1.id, receiptNumber: 'RCP-2026-0002' } },
    update: {},
    create: {
      tenantId: tenantA.id,
      institutionId: instA1.id,
      studentId: student2.id,
      receiptNumber: 'RCP-2026-0002',
      currency: 'ZMW',
      amount: '4500.00',
      allocatedAmount: '0.00',
      unallocatedAmount: '4500.00',
      method: PaymentMethod.MTN_MOMO,
      providerName: 'MTN Mobile Money Zambia',
      providerReference: 'MOMO-ZM-993012',
      settlementStatus: SettlementStatus.PENDING_VERIFICATION,
      payerName: 'Joseph Mwanza',
      payerPhone: '+260966789200',
    },
  });

  // 7) Phase 5 Demo Portal Accounts (Parent, Teacher, Student) + Announcements & Notifications
  const parentRole = await prisma.role.findFirstOrThrow({
    where: { tenantId: null, code: SYSTEM_ROLE_CODES.PARENT },
  });
  const teacherRole = await prisma.role.findFirstOrThrow({
    where: { tenantId: null, code: SYSTEM_ROLE_CODES.TEACHER },
  });
  const studentRole = await prisma.role.findFirstOrThrow({
    where: { tenantId: null, code: SYSTEM_ROLE_CODES.STUDENT },
  });

  // Parent User linked to Grace Banda (Guardian of Natasha Banda)
  const parentUser = await prisma.user.upsert({
    where: { email: 'grace.banda@example.zm' },
    update: {},
    create: {
      email: 'grace.banda@example.zm',
      passwordHash: await hash('ParentPortal#2026!'),
      firstName: 'Grace',
      lastName: 'Banda',
      phone: '+260977456100',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });
  await prisma.guardian.update({
    where: { id: guardian1.id },
    data: { userId: parentUser.id },
  });
  const existingParentMem = await prisma.membership.findFirst({
    where: { userId: parentUser.id, tenantId: tenantA.id, institutionId: instA1.id },
  });
  if (!existingParentMem) {
    const pm = await prisma.membership.create({
      data: { userId: parentUser.id, tenantId: tenantA.id, institutionId: instA1.id, status: MembershipStatus.ACTIVE },
    });
    await prisma.membershipRole.create({
      data: { tenantId: tenantA.id, membershipId: pm.id, roleId: parentRole.id },
    });
  }

  // Teacher User linked to Kelvin Mwila (StaffProfile STF-001)
  const teacherUser = await prisma.user.upsert({
    where: { email: 'k.mwila@lusakaheritage.edu.zm' },
    update: {},
    create: {
      email: 'k.mwila@lusakaheritage.edu.zm',
      passwordHash: await hash('TeacherPortal#2026!'),
      firstName: 'Kelvin',
      lastName: 'Mwila',
      phone: '+260977220011',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });
  await prisma.staffProfile.update({
    where: { id: teacher1.id },
    data: { userId: teacherUser.id },
  });
  const existingTeacherMem = await prisma.membership.findFirst({
    where: { userId: teacherUser.id, tenantId: tenantA.id, institutionId: instA1.id },
  });
  if (!existingTeacherMem) {
    const tm = await prisma.membership.create({
      data: { userId: teacherUser.id, tenantId: tenantA.id, institutionId: instA1.id, status: MembershipStatus.ACTIVE },
    });
    await prisma.membershipRole.create({
      data: { tenantId: tenantA.id, membershipId: tm.id, roleId: teacherRole.id },
    });
  }

  // Student User linked to Natasha Banda (LHA-2026-0001)
  const studentUser = await prisma.user.upsert({
    where: { email: 'natasha.banda@student.lusakaheritage.edu.zm' },
    update: {},
    create: {
      email: 'natasha.banda@student.lusakaheritage.edu.zm',
      passwordHash: await hash('StudentPortal#2026!'),
      firstName: 'Natasha',
      lastName: 'Banda',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });
  await prisma.student.update({
    where: { id: student1.id },
    data: { userId: studentUser.id },
  });
  const existingStudentMem = await prisma.membership.findFirst({
    where: { userId: studentUser.id, tenantId: tenantA.id, institutionId: instA1.id },
  });
  if (!existingStudentMem) {
    const sm = await prisma.membership.create({
      data: { userId: studentUser.id, tenantId: tenantA.id, institutionId: instA1.id, status: MembershipStatus.ACTIVE },
    });
    await prisma.membershipRole.create({
      data: { tenantId: tenantA.id, membershipId: sm.id, roleId: studentRole.id },
    });
  }

  // Sample School Announcements & Welcome Notifications
  const existingAnn = await prisma.announcement.count({ where: { tenantId: tenantA.id, institutionId: instA1.id } });
  if (existingAnn === 0) {
    await prisma.announcement.createMany({
      data: [
        {
          tenantId: tenantA.id,
          institutionId: instA1.id,
          audience: AnnouncementAudience.ALL,
          title: 'Term 3 Parent-Teacher Consultation Day',
          body: 'Parent-Teacher conferences will be held on Friday 20th November from 08:30 to 15:00 at Kabulonga Main Campus. Please review your child’s published term results prior to the meeting.',
          publishedByUserId: ownerA.id,
          isPinned: true,
        },
        {
          tenantId: tenantA.id,
          institutionId: instA1.id,
          audience: AnnouncementAudience.PARENTS,
          title: 'Term 3 School Fee Settlement Reminder',
          body: 'Parents and guardians are reminded that Mobile Money (MTN / Airtel) and bank transfer references are verified within 24 hours by the Bursar office.',
          publishedByUserId: ownerA.id,
          isPinned: false,
        },
      ],
    });
  }

  const existingNotif = await prisma.notification.count({ where: { tenantId: tenantA.id, recipientUserId: parentUser.id } });
  if (existingNotif === 0) {
    await prisma.notification.createMany({
      data: [
        {
          tenantId: tenantA.id,
          institutionId: instA1.id,
          recipientUserId: parentUser.id,
          channel: NotificationChannel.IN_APP,
          status: NotificationStatus.SENT,
          title: 'Term 3 Mathematics Results Published',
          body: 'Natasha Banda scored 87.0% (Grade A) in Term 3 Mathematics Final. Open the Parent Portal to inspect full results.',
          category: 'ACADEMICS',
          linkUrl: '/portal/parent',
          providerName: 'ZAMEDU In-App Inbox',
        },
        {
          tenantId: tenantA.id,
          institutionId: instA1.id,
          recipientUserId: parentUser.id,
          channel: NotificationChannel.IN_APP,
          status: NotificationStatus.SENT,
          title: 'Bank Payment Verified — RCP-2026-0001',
          body: 'Your payment of ZMW 5,000.00 has been settled and allocated to invoice INV-2026-0001.',
          category: 'FINANCE',
          linkUrl: '/portal/parent',
          providerName: 'ZAMEDU In-App Inbox',
        },
      ],
    });
  }

  console.log('[Seed] Development/demo seed complete.');
}

async function seedLubonoCollegeDemo(prisma: PrismaClient) {
  const hash = (pw: string) =>
    argon2.hash(pw, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

  const ownerRole = await prisma.role.findFirstOrThrow({
    where: { tenantId: null, code: SYSTEM_ROLE_CODES.INSTITUTION_OWNER },
  });
  const standardPlan = await prisma.plan.findUniqueOrThrow({ where: { code: 'STANDARD' } });

  // Tenant: Lubono College of Business and Education
  const lubonoTenant = await prisma.tenant.upsert({
    where: { slug: 'lubono-college-business-education' },
    update: {},
    create: {
      name: 'Lubono College of Business and Education',
      slug: 'lubono-college-business-education',
      status: TenantStatus.ACTIVE,
      countryCode: 'ZM',
      defaultCurrency: 'ZMW',
      defaultTimezone: 'Africa/Lusaka',
      billingEmail: 'lubonocollege24@gmail.com',
      phone: '+260962750301',
    },
  });

  const existingSub = await prisma.subscription.findFirst({
    where: { tenantId: lubonoTenant.id },
  });
  if (!existingSub) {
    await prisma.subscription.create({
      data: {
        tenantId: lubonoTenant.id,
        planId: standardPlan.id,
        status: SubscriptionStatus.ACTIVE,
      },
    });
  }

  const lubonoInstitution = await prisma.institution.upsert({
    where: { tenantId_code: { tenantId: lubonoTenant.id, code: 'LCBE-LUA' } },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      name: 'Lubono College of Business and Education',
      code: 'LCBE-LUA',
      slug: 'lubono-college-business-education',
      type: InstitutionType.COLLEGE,
      ownership: InstitutionOwnership.PRIVATE,
      registrationNumber: 'PACRA-2024-02-08',
      email: 'lubonocollege24@gmail.com',
      phone: '+260962750301',
      address: '1361, Off 16th Street, Town Centre',
      city: 'Luanshya',
      province: 'Copperbelt',
      countryCode: 'ZM',
      timezone: 'Africa/Lusaka',
      currency: 'ZMW',
      academicCalendarType: AcademicCalendarType.TERMS,
      primaryColor: '#173B65',
      secondaryColor: '#0D9488',
      motto: 'An Educated Mind Discovers Opportunities.',
      settings: {
        vision:
          'To become a higher producer of Discipline and Qualified Human Resource, Both in Zambia and at Global Market.',
        mission:
          'To provide High-Quality Education programs that prepare Students for the challenges of the 21st century and promote Excellence in Teaching, Research and service that inspire students to become lifelong Learners and Leaders in their Communities.',
        history:
          'Lubono College of Business and Education was registered under PACRA on 8th February, 2024 and complies with all regulatory authorities including Local Government (Council). It stands out as an exceptional College of Excellence upholding total quality education in Zambia.',
        registeredDate: '2024-02-08',
        regulatoryCompliance: [
          { body: 'PACRA', status: 'REGISTERED' },
          { body: 'ZRA', status: 'COMPLIANT' },
          { body: 'NAPSA', status: 'COMPLIANT' },
          { body: 'Local Government (Council)', status: 'COMPLIANT' },
          { body: 'TEVETA', status: 'COMPLIANT' },
          { body: 'HEA', status: 'IN_PROCESS' },
        ],
        contacts: {
          primaryCell: '0962750301',
          secondaryCell: '0974594423',
          whatsapp: '0962750301',
          facebook: 'Lubono College of Business and Education',
          email: 'lubonocollege24@gmail.com',
          address: '1361, Off 16th Street, Town Centre, Luanshya',
        },
        admissions: {
          applicationFee: 150,
          currency: 'ZMW',
          procedure: 'Buy an application form at K150, then proceed to admission review.',
          requirements: {
            DIPLOMA: '5 O Levels including English, Mathematics, and Science',
            CERTIFICATE: '3 O Levels and Grade 9 Results',
          },
          januaryIntakeDeadlineNote: '31/01/37 (recorded as provided; confirm intake year)',
        },
      },
      onboardingCompletedAt: new Date(),
    },
  });

  const lubonoCampus = await prisma.campus.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'MAIN-LUA',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: 'Luanshya Town Centre Campus',
      code: 'MAIN-LUA',
      isPrimary: true,
      address: '1361, Off 16th Street, Town Centre',
      city: 'Luanshya',
      province: 'Copperbelt',
      phone: '+260962750301',
      email: 'lubonocollege24@gmail.com',
    },
  });

  // Institution Owner demo login
  const lubonoOwner = await prisma.user.upsert({
    where: { email: 'lubonocollege24@gmail.com' },
    update: {},
    create: {
      email: 'lubonocollege24@gmail.com',
      passwordHash: await hash('Lubono#2026!'),
      firstName: 'Lubono',
      lastName: 'Administrator',
      phone: '+260962750301',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });

  const existingMembership = await prisma.membership.findFirst({
    where: {
      userId: lubonoOwner.id,
      tenantId: lubonoTenant.id,
      institutionId: null,
    },
  });
  if (!existingMembership) {
    const m = await prisma.membership.create({
      data: {
        userId: lubonoOwner.id,
        tenantId: lubonoTenant.id,
        institutionId: null,
        status: MembershipStatus.ACTIVE,
      },
    });
    await prisma.membershipRole.create({
      data: { tenantId: lubonoTenant.id, membershipId: m.id, roleId: ownerRole.id },
    });
  }

  // Academic Year & January Intake Term
  const ay2027 = await prisma.academicYear.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'AY-2027',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: '2027 Academic Year',
      code: 'AY-2027',
      startDate: new Date('2027-01-11'),
      endDate: new Date('2027-12-03'),
      isCurrent: true,
      status: AcademicYearStatus.ACTIVE,
    },
  });

  const term1 = await prisma.term.upsert({
    where: {
      tenantId_academicYearId_code: {
        tenantId: lubonoTenant.id,
        academicYearId: ay2027.id,
        code: 'T1-2027',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      academicYearId: ay2027.id,
      name: 'Term 1 (January Intake)',
      code: 'T1-2027',
      sequence: 1,
      startDate: new Date('2027-01-11'),
      endDate: new Date('2027-04-09'),
      isCurrent: true,
    },
  });

  // Education Levels: Diploma & Certificate
  const levelDiploma = await prisma.educationLevel.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'DIPLOMA',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: 'Diploma',
      code: 'DIPLOMA',
      description: 'Entry Requirement: 5 O Levels including English, Mathematics, and Science.',
      sequence: 1,
    },
  });

  await prisma.educationLevel.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'CERTIFICATE',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: 'Certificate',
      code: 'CERTIFICATE',
      description: 'Entry Requirement: 3 O Levels and Grade 9 Results.',
      sequence: 2,
    },
  });

  // Sample Programmes (Business & Education)
  await prisma.program.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'DIP-BUS',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: 'Diploma in Business Administration',
      code: 'DIP-BUS',
      awardLevel: 'Diploma',
      durationYears: 3,
    },
  });

  await prisma.program.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'CERT-EDU',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: 'Certificate in Education & Teaching',
      code: 'CERT-EDU',
      awardLevel: 'Certificate',
      durationYears: 1,
    },
  });

  // Fee Categories: Application Form & Tuition
  const catAppForm = await prisma.feeCategory.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'APP-FORM',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: 'Application Form Fee',
      code: 'APP-FORM',
      description: 'Non-refundable admission application form fee (K150).',
      isMandatory: true,
    },
  });

  const catTuition = await prisma.feeCategory.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'TUITION',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: 'Term Tuition Fee',
      code: 'TUITION',
      description: 'Per-term tuition fee (Diploma K3,500 / Certificate K2,500).',
      isMandatory: true,
    },
  });

  // Fee Structures: Application Form (K150), Diploma (K3,500/term), Certificate (K2,500/term)
  const fsAppForm = await prisma.feeStructure.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'LCBE-APP-2027',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      academicYearId: ay2027.id,
      termId: term1.id,
      name: 'Admission Application Form Fee',
      code: 'LCBE-APP-2027',
      frequency: FeeFrequency.ONE_TIME,
      currency: 'ZMW',
      totalAmount: '150.00',
    },
  });

  if (
    (await prisma.feeStructureItem.count({
      where: { tenantId: lubonoTenant.id, feeStructureId: fsAppForm.id },
    })) === 0
  ) {
    await prisma.feeStructureItem.create({
      data: {
        tenantId: lubonoTenant.id,
        feeStructureId: fsAppForm.id,
        feeCategoryId: catAppForm.id,
        description: 'Official Admission Application Form',
        amount: '150.00',
      },
    });
  }

  const fsDiploma = await prisma.feeStructure.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'LCBE-DIP-TERM',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      academicYearId: ay2027.id,
      termId: term1.id,
      name: 'Diploma Tuition Fee (Per Term)',
      code: 'LCBE-DIP-TERM',
      frequency: FeeFrequency.TERM,
      currency: 'ZMW',
      totalAmount: '3500.00',
    },
  });

  if (
    (await prisma.feeStructureItem.count({
      where: { tenantId: lubonoTenant.id, feeStructureId: fsDiploma.id },
    })) === 0
  ) {
    await prisma.feeStructureItem.create({
      data: {
        tenantId: lubonoTenant.id,
        feeStructureId: fsDiploma.id,
        feeCategoryId: catTuition.id,
        description: 'Diploma Programme Tuition (Per Term)',
        amount: '3500.00',
      },
    });
  }

  const fsCertificate = await prisma.feeStructure.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'LCBE-CERT-TERM',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      academicYearId: ay2027.id,
      termId: term1.id,
      name: 'Certificate Tuition Fee (Per Term)',
      code: 'LCBE-CERT-TERM',
      frequency: FeeFrequency.TERM,
      currency: 'ZMW',
      totalAmount: '2500.00',
    },
  });

  if (
    (await prisma.feeStructureItem.count({
      where: { tenantId: lubonoTenant.id, feeStructureId: fsCertificate.id },
    })) === 0
  ) {
    await prisma.feeStructureItem.create({
      data: {
        tenantId: lubonoTenant.id,
        feeStructureId: fsCertificate.id,
        feeCategoryId: catTuition.id,
        description: 'Certificate Programme Tuition (Per Term)',
        amount: '2500.00',
      },
    });
  }

  // Admissions & January Intake Announcement
  const existingAnnouncements = await prisma.announcement.count({
    where: { tenantId: lubonoTenant.id, institutionId: lubonoInstitution.id },
  });
  if (existingAnnouncements === 0) {
    await prisma.announcement.create({
      data: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        audience: AnnouncementAudience.ALL,
        title: 'January Intake Admissions Open — Diploma & Certificate Programmes',
        body: [
          'Welcome to Lubono College of Business and Education — "An Educated Mind Discovers Opportunities."',
          '',
          'Entry Requirements:',
          '• Diploma: 5 O Levels including English, Mathematics, and Science.',
          '• Certificate: 3 O Levels and Grade 9 Results.',
          '',
          'Application Procedure & Fees:',
          '• Purchase an application form at K150, then submit for admission review.',
          '• Diploma Tuition: K3,500 per term.',
          '• Certificate Tuition: K2,500 per term.',
          '• January Intake closing date noted as 31/01/37 (confirm year with Admissions).',
          '',
          'Contact: 1361, Off 16th Street, Town Centre, Luanshya | Call/WhatsApp: 0962750301 / 0974594423 | Email: lubonocollege24@gmail.com | Facebook: Lubono College of Business and Education.',
        ].join('\n'),
        publishedByUserId: lubonoOwner.id,
        isPinned: true,
      },
    });
  }

  // Demo Student Account & Academic Data for Lubono College (Student Portal Ready)
  const studentRole = await prisma.role.findFirstOrThrow({
    where: { tenantId: null, code: SYSTEM_ROLE_CODES.STUDENT },
  });

  const dipYear1Grade = await prisma.gradeLevel.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'DIP-Y1',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      educationLevelId: levelDiploma.id,
      name: 'Diploma Year 1',
      code: 'DIP-Y1',
      sequence: 1,
    },
  });

  const dipBusClass = await prisma.classGroup.upsert({
    where: {
      tenantId_academicYearId_campusId_code: {
        tenantId: lubonoTenant.id,
        academicYearId: ay2027.id,
        campusId: lubonoCampus.id,
        code: 'DIP-BUS-Y1',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      campusId: lubonoCampus.id,
      academicYearId: ay2027.id,
      gradeLevelId: dipYear1Grade.id,
      name: 'DIP-BUS Year 1 (Jan Intake)',
      code: 'DIP-BUS-Y1',
      capacity: 45,
    },
  });

  const subjMgmt = await prisma.subject.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'BUS-101',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: 'Principles of Management',
      code: 'BUS-101',
      isCore: true,
    },
  });

  const subjAcc = await prisma.subject.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'ACC-101',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: 'Financial Accounting I',
      code: 'ACC-101',
      isCore: true,
    },
  });

  const lecturer = await prisma.staffProfile.upsert({
    where: {
      tenantId_institutionId_employeeNumber: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        employeeNumber: 'LCBE-STF-001',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      campusId: lubonoCampus.id,
      employeeNumber: 'LCBE-STF-001',
      firstName: 'Chishimba',
      lastName: 'Musonda',
      email: 'c.musonda@lubonocollege.edu.zm',
      phone: '+260974594423',
      staffType: StaffType.LECTURER,
      department: 'Business Studies',
      specialization: 'Management & Accounting',
    },
  });

  const csMgmt =
    (await prisma.classSubject.findFirst({
      where: {
        tenantId: lubonoTenant.id,
        classGroupId: dipBusClass.id,
        streamId: null,
        subjectId: subjMgmt.id,
      },
    })) ??
    (await prisma.classSubject.create({
      data: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        academicYearId: ay2027.id,
        classGroupId: dipBusClass.id,
        subjectId: subjMgmt.id,
        teacherId: lecturer.id,
        periodsPerWeek: 4,
      },
    }));

  const csAcc = await prisma.classSubject.findFirst({
    where: {
      tenantId: lubonoTenant.id,
      classGroupId: dipBusClass.id,
      streamId: null,
      subjectId: subjAcc.id,
    },
  }) ?? (await prisma.classSubject.create({
    data: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      academicYearId: ay2027.id,
      classGroupId: dipBusClass.id,
      subjectId: subjAcc.id,
      teacherId: lecturer.id,
      periodsPerWeek: 4,
    },
  }));

  if (
    (await prisma.timetableSlot.count({
      where: { tenantId: lubonoTenant.id, classSubjectId: csMgmt.id },
    })) === 0
  ) {
    await prisma.timetableSlot.createMany({
      data: [
        {
          tenantId: lubonoTenant.id,
          classSubjectId: csMgmt.id,
          dayOfWeek: DayOfWeek.MONDAY,
          startTime: '08:30',
          endTime: '10:00',
          room: 'Lecture Hall A',
        },
        {
          tenantId: lubonoTenant.id,
          classSubjectId: csAcc.id,
          dayOfWeek: DayOfWeek.TUESDAY,
          startTime: '10:30',
          endTime: '12:00',
          room: 'Lecture Hall B',
        },
        {
          tenantId: lubonoTenant.id,
          classSubjectId: csMgmt.id,
          dayOfWeek: DayOfWeek.THURSDAY,
          startTime: '14:00',
          endTime: '15:30',
          room: 'Lecture Hall A',
        },
      ],
    });
  }

  const lubonoStudentUser = await prisma.user.upsert({
    where: { email: 'mwape.banda@student.lubonocollege.edu.zm' },
    update: {},
    create: {
      email: 'mwape.banda@student.lubonocollege.edu.zm',
      passwordHash: await hash('StudentLCBE#2026!'),
      firstName: 'Mwape',
      lastName: 'Banda',
      phone: '+260966123456',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });

  const existingStudentMem = await prisma.membership.findFirst({
    where: {
      userId: lubonoStudentUser.id,
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
    },
  });
  if (!existingStudentMem) {
    const sm = await prisma.membership.create({
      data: {
        userId: lubonoStudentUser.id,
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        status: MembershipStatus.ACTIVE,
      },
    });
    await prisma.membershipRole.create({
      data: { tenantId: lubonoTenant.id, membershipId: sm.id, roleId: studentRole.id },
    });
  }

  const lubonoStudent = await prisma.student.upsert({
    where: {
      tenantId_institutionId_admissionNumber: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        admissionNumber: 'LCBE-2027-0001',
      },
    },
    update: { userId: lubonoStudentUser.id },
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      campusId: lubonoCampus.id,
      userId: lubonoStudentUser.id,
      admissionNumber: 'LCBE-2027-0001',
      firstName: 'Mwape',
      lastName: 'Banda',
      gender: Gender.FEMALE,
      dateOfBirth: new Date('2004-06-18'),
      email: 'mwape.banda@student.lubonocollege.edu.zm',
      phone: '+260966123456',
      address: 'Mikomfwa, Luanshya, Copperbelt',
      status: StudentStatus.ACTIVE,
    },
  });

  const existingLubonoEnroll = await prisma.enrollment.findFirst({
    where: {
      tenantId: lubonoTenant.id,
      studentId: lubonoStudent.id,
      academicYearId: ay2027.id,
      termId: null,
    },
  });
  if (!existingLubonoEnroll) {
    await prisma.enrollment.create({
      data: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        campusId: lubonoCampus.id,
        studentId: lubonoStudent.id,
        academicYearId: ay2027.id,
        gradeLevelId: dipYear1Grade.id,
        classGroupId: dipBusClass.id,
        status: EnrollmentStatus.ACTIVE,
      },
    });
  }

  // Sample Curriculum (visible on Student Portal)
  const lcbeCurr = await prisma.curriculum.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'LCBE-DIP-BUS-CURR',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: 'TEVETA Business Administration Curriculum',
      code: 'LCBE-DIP-BUS-CURR',
      description: 'Core Year 1 syllabus covering Management, Financial Accounting, and Business Communication.',
    },
  });

  if (
    (await prisma.curriculumVersion.count({
      where: { tenantId: lubonoTenant.id, curriculumId: lcbeCurr.id },
    })) === 0
  ) {
    await prisma.curriculumVersion.create({
      data: {
        tenantId: lubonoTenant.id,
        curriculumId: lcbeCurr.id,
        versionLabel: 'v2027.1',
        effectiveFrom: new Date('2027-01-11'),
        learningAreas: ['Principles of Management', 'Financial Accounting I', 'Business Law'],
        learningOutcomes: ['Apply core management principles', 'Prepare trial balances and ledgers'],
        isActive: true,
      },
    });
  }

  // Sample Attendance Records
  const existingLcbeAtt = await prisma.attendanceSession.count({
    where: { tenantId: lubonoTenant.id, classGroupId: dipBusClass.id },
  });
  if (existingLcbeAtt === 0) {
    const sess1 = await prisma.attendanceSession.create({
      data: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        campusId: lubonoCampus.id,
        academicYearId: ay2027.id,
        termId: term1.id,
        classGroupId: dipBusClass.id,
        subjectId: subjMgmt.id,
        sessionDate: new Date('2027-01-18'),
        sessionType: AttendanceSessionType.LECTURE,
        status: 'SUBMITTED',
      },
    });
    const sess2 = await prisma.attendanceSession.create({
      data: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        campusId: lubonoCampus.id,
        academicYearId: ay2027.id,
        termId: term1.id,
        classGroupId: dipBusClass.id,
        subjectId: subjAcc.id,
        sessionDate: new Date('2027-01-19'),
        sessionType: AttendanceSessionType.LECTURE,
        status: 'SUBMITTED',
      },
    });
    await prisma.attendanceRecord.createMany({
      data: [
        { tenantId: lubonoTenant.id, sessionId: sess1.id, studentId: lubonoStudent.id, status: AttendanceStatus.PRESENT },
        { tenantId: lubonoTenant.id, sessionId: sess2.id, studentId: lubonoStudent.id, status: AttendanceStatus.PRESENT },
      ],
    });
  }

  // Grading Scale, Published Assessment & Report Card (PDF downloadable in Student Portal)
  const lcbeScale = await prisma.gradingScale.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        code: 'LCBE-100',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      name: 'LCBE College Grading Scale',
      code: 'LCBE-100',
      description: 'Percentage grading scale for Diploma & Certificate programmes.',
      isDefault: true,
    },
  });

  if (
    (await prisma.gradeBand.count({
      where: { tenantId: lubonoTenant.id, gradingScaleId: lcbeScale.id },
    })) === 0
  ) {
    await prisma.gradeBand.createMany({
      data: [
        { tenantId: lubonoTenant.id, gradingScaleId: lcbeScale.id, grade: 'A', minScore: '80.00', maxScore: '100.00', gradePoint: '4.00', remark: 'Distinction', isPassing: true },
        { tenantId: lubonoTenant.id, gradingScaleId: lcbeScale.id, grade: 'B', minScore: '65.00', maxScore: '79.99', gradePoint: '3.00', remark: 'Merit', isPassing: true },
        { tenantId: lubonoTenant.id, gradingScaleId: lcbeScale.id, grade: 'C', minScore: '50.00', maxScore: '64.99', gradePoint: '2.00', remark: 'Credit', isPassing: true },
        { tenantId: lubonoTenant.id, gradingScaleId: lcbeScale.id, grade: 'F', minScore: '0.00', maxScore: '49.99', gradePoint: '0.00', remark: 'Refer', isPassing: false },
      ],
    });
  }

  const existingLcbeAsmt = await prisma.assessment.findFirst({
    where: { tenantId: lubonoTenant.id, classGroupId: dipBusClass.id, subjectId: subjMgmt.id },
  });
  if (!existingLcbeAsmt) {
    const bands = await prisma.gradeBand.findMany({ where: { gradingScaleId: lcbeScale.id } });
    const asmt = await prisma.assessment.create({
      data: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        academicYearId: ay2027.id,
        termId: term1.id,
        classGroupId: dipBusClass.id,
        subjectId: subjMgmt.id,
        gradingScaleId: lcbeScale.id,
        name: 'Term 1 Principles of Management Mid-Term',
        status: AssessmentStatus.PUBLISHED,
        gradingScaleSnapshot: { scaleName: lcbeScale.name, bands },
        publishedAt: new Date(),
      },
    });
    const compCa = await prisma.assessmentComponent.create({
      data: {
        tenantId: lubonoTenant.id,
        assessmentId: asmt.id,
        name: 'Continuous Assessment',
        category: 'CA',
        maxScore: '40.00',
        weight: '40.00',
        sequence: 1,
      },
    });
    const compExam = await prisma.assessmentComponent.create({
      data: {
        tenantId: lubonoTenant.id,
        assessmentId: asmt.id,
        name: 'Mid-Term Test',
        category: 'EXAM',
        maxScore: '60.00',
        weight: '60.00',
        sequence: 2,
      },
    });
    await prisma.assessmentResult.create({
      data: {
        tenantId: lubonoTenant.id,
        assessmentId: asmt.id,
        studentId: lubonoStudent.id,
        componentScores: { [compCa.id]: 34, [compExam.id]: 48 },
        weightedTotal: '82.00',
        percentage: '82.00',
        grade: 'A',
        gradePoint: '4.00',
        remark: 'Distinction',
        teacherComment: 'Excellent grasp of planning and organisational leadership concepts.',
      },
    });
  }

  await prisma.reportCard.upsert({
    where: {
      tenantId_studentId_academicYearId_termId: {
        tenantId: lubonoTenant.id,
        studentId: lubonoStudent.id,
        academicYearId: ay2027.id,
        termId: term1.id,
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      studentId: lubonoStudent.id,
      academicYearId: ay2027.id,
      termId: term1.id,
      classGroupId: dipBusClass.id,
      overallAverage: '82.00',
      overallGrade: 'A',
      classRank: 1,
      totalStudents: 1,
      attendancePresent: 2,
      attendanceTotal: 2,
      classTeacherComment: 'Strong academic start to the January intake.',
      headteacherComment: 'Keep up the excellence. Well done!',
      subjectsSnapshot: [
        {
          subjectCode: 'BUS-101',
          subjectName: 'Principles of Management',
          percentage: 82,
          grade: 'A',
          remark: 'Distinction',
          teacherComment: 'Excellent grasp of planning and organisational leadership concepts.',
        },
      ],
      publishedAt: new Date(),
    },
  });

  // Sample Diploma Term 1 Tuition Invoice (K3,500.00)
  await prisma.invoice.upsert({
    where: {
      tenantId_institutionId_invoiceNumber: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        invoiceNumber: 'LCBE-INV-2027-0001',
      },
    },
    update: {},
    create: {
      tenantId: lubonoTenant.id,
      institutionId: lubonoInstitution.id,
      studentId: lubonoStudent.id,
      academicYearId: ay2027.id,
      termId: term1.id,
      feeStructureId: fsDiploma.id,
      invoiceNumber: 'LCBE-INV-2027-0001',
      currency: 'ZMW',
      subtotal: '3500.00',
      discountTotal: '0.00',
      totalAmount: '3500.00',
      paidAmount: '0.00',
      balance: '3500.00',
      status: InvoiceStatus.ISSUED,
      dueDate: new Date('2027-02-28'),
      notes: 'Diploma in Business Administration — Term 1 Tuition',
      items: {
        create: [
          {
            feeCategoryId: catTuition.id,
            description: 'Diploma Tuition Fee (Per Term)',
            quantity: 1,
            unitAmount: '3500.00',
            lineTotal: '3500.00',
            isDiscount: false,
          },
        ],
      },
    },
  });

  // Welcome Notification for LCBE Student
  const existingStudentNotif = await prisma.notification.count({
    where: { tenantId: lubonoTenant.id, recipientUserId: lubonoStudentUser.id },
  });
  if (existingStudentNotif === 0) {
    await prisma.notification.create({
      data: {
        tenantId: lubonoTenant.id,
        institutionId: lubonoInstitution.id,
        recipientUserId: lubonoStudentUser.id,
        channel: NotificationChannel.IN_APP,
        status: NotificationStatus.SENT,
        title: 'Welcome to Lubono College of Business and Education',
        body: 'Your Student Portal is active for Diploma in Business Administration (Year 1, January Intake). Check your timetable, results, and announcements.',
        category: 'GENERAL',
        linkUrl: '/portal/student',
        providerName: 'ZAMEDU In-App Inbox',
      },
    });
  }

  console.log('[Seed] Lubono College of Business and Education demo tenant ready.');
}

async function seedPinnacleCollegeDemo(prisma: PrismaClient) {
  const hash = (pw: string) =>
    argon2.hash(pw, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

  const ownerRole = await prisma.role.findFirstOrThrow({
    where: { tenantId: null, code: SYSTEM_ROLE_CODES.INSTITUTION_OWNER },
  });
  const studentRole = await prisma.role.findFirstOrThrow({
    where: { tenantId: null, code: SYSTEM_ROLE_CODES.STUDENT },
  });
  const standardPlan = await prisma.plan.findUniqueOrThrow({ where: { code: 'STANDARD' } });

  // Tenant: Pinnacle College of Business and Technology
  const pinnacleTenant = await prisma.tenant.upsert({
    where: { slug: 'pinnacle-college-business-technology' },
    update: {},
    create: {
      name: 'Pinnacle College of Business and Technology',
      slug: 'pinnacle-college-business-technology',
      status: TenantStatus.ACTIVE,
      countryCode: 'ZM',
      defaultCurrency: 'ZMW',
      defaultTimezone: 'Africa/Lusaka',
      billingEmail: 'pinnaclecollegebat@gmail.com',
      phone: '+260777971685',
    },
  });

  const existingSub = await prisma.subscription.findFirst({
    where: { tenantId: pinnacleTenant.id },
  });
  if (!existingSub) {
    await prisma.subscription.create({
      data: {
        tenantId: pinnacleTenant.id,
        planId: standardPlan.id,
        status: SubscriptionStatus.ACTIVE,
      },
    });
  }

  const pinnacleInstitution = await prisma.institution.upsert({
    where: { tenantId_code: { tenantId: pinnacleTenant.id, code: 'PCBT' } },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      name: 'Pinnacle College of Business and Technology',
      code: 'PCBT',
      slug: 'pinnacle-college-business-technology',
      type: InstitutionType.COLLEGE,
      ownership: InstitutionOwnership.PRIVATE,
      email: 'pinnaclecollegebat@gmail.com',
      phone: '+260777971685',
      address: 'Plot No. 1410, Chachacha Road',
      city: 'Luanshya',
      province: 'Copperbelt',
      countryCode: 'ZM',
      timezone: 'Africa/Lusaka',
      currency: 'ZMW',
      academicCalendarType: AcademicCalendarType.TERMS,
      primaryColor: '#24130A',
      secondaryColor: '#B25016',
      motto: 'Excellence • Integrity • Innovation',
      settings: {
        mission:
          'To provide accessible, innovative, high-quality education in Business and Technology, equipping students with practical skills, critical thinking and ethical principles to excel in Zambia and the global market. We are committed to offering flexible learning pathways — including Online Courses, Professional Short Programs and Abridged Degrees — to meet diverse learner needs and promote lifelong learning.',
        vision:
          'To be a premier center of excellence and innovation in Business and Technology education in Zambia, renowned for our industry-relevant programs, flexible learning options, exceptional student outcomes and profound community impact.',
        coreValues: [
          {
            name: 'Excellence',
            description:
              'A relentless commitment to the highest standards in teaching, research and institutional operations.',
          },
          {
            name: 'Integrity',
            description:
              'Upholding transparency, honesty and ethical conduct as the bedrock of our community.',
          },
          {
            name: 'Innovation',
            description:
              'Fostering a culture of creativity, embracing emerging technologies and pioneering modern teaching methods.',
          },
          {
            name: 'Student-Centricity',
            description:
              'Placing the holistic development, well-being and success of our students at the core of every decision.',
          },
          {
            name: 'Accessibility',
            description:
              'Championing inclusive and affordable education through flexible multi-platform learning options.',
          },
          {
            name: 'Community Engagement',
            description:
              'Actively partnering with local industries, alumni and civic organizations to create shared value and drive regional development.',
          },
        ],
        departments: [
          'Department of Business & Leadership',
          'Department of Education & Agriculture',
          'Department of Technology & Engineering',
        ],
        learningPathways: ['Online Courses', 'Professional Short Programs', 'Abridged Degrees'],
        contacts: {
          cell: '0777971685',
          whatsapp: '0777971685',
          email: 'PINNACLECOLLEGEBAT@gmail.com',
          address: 'Plot No. 1410, Chachacha Road, Luanshya, Zambia',
        },
        admissions: {
          entryRequirement: 'Grade 12 certificate with credits or better in 5 "O" levels.',
          feePolicy: {
            firstTimeEnrollmentPercent: 100,
            furtherTermsPercent: 90,
            summary:
              '100% payment for first-time enrolment; 90% payment to qualify to attend classes for further terms.',
          },
          reportingDeadline: 'Students must report within two weeks of registration commencement.',
        },
      },
      onboardingCompletedAt: new Date(),
    },
  });

  const pinnacleCampus = await prisma.campus.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        code: 'MAIN-PCBT',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      name: 'Chachacha Road Main Campus',
      code: 'MAIN-PCBT',
      isPrimary: true,
      address: 'Plot No. 1410, Chachacha Road',
      city: 'Luanshya',
      province: 'Copperbelt',
      phone: '+260777971685',
      email: 'pinnaclecollegebat@gmail.com',
    },
  });

  // Test Account 1: Institution Owner / Admin
  const pinnacleOwner = await prisma.user.upsert({
    where: { email: 'pinnaclecollegebat@gmail.com' },
    update: {},
    create: {
      email: 'pinnaclecollegebat@gmail.com',
      passwordHash: await hash('Pinnacle#2026!'),
      firstName: 'Pinnacle',
      lastName: 'Administrator',
      phone: '+260777971685',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });

  const existingOwnerMem = await prisma.membership.findFirst({
    where: {
      userId: pinnacleOwner.id,
      tenantId: pinnacleTenant.id,
      institutionId: null,
    },
  });
  if (!existingOwnerMem) {
    const m = await prisma.membership.create({
      data: {
        userId: pinnacleOwner.id,
        tenantId: pinnacleTenant.id,
        institutionId: null,
        status: MembershipStatus.ACTIVE,
      },
    });
    await prisma.membershipRole.create({
      data: { tenantId: pinnacleTenant.id, membershipId: m.id, roleId: ownerRole.id },
    });
  }

  // Academic Year & Term
  const ay2027 = await prisma.academicYear.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        code: 'AY-2027',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      name: '2027 Academic Year',
      code: 'AY-2027',
      startDate: new Date('2027-01-11'),
      endDate: new Date('2027-12-03'),
      isCurrent: true,
      status: AcademicYearStatus.ACTIVE,
    },
  });

  const term1 = await prisma.term.upsert({
    where: {
      tenantId_academicYearId_code: {
        tenantId: pinnacleTenant.id,
        academicYearId: ay2027.id,
        code: 'T1-2027',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      academicYearId: ay2027.id,
      name: 'Term 1 (2027 Intake)',
      code: 'T1-2027',
      sequence: 1,
      startDate: new Date('2027-01-11'),
      endDate: new Date('2027-04-09'),
      isCurrent: true,
    },
  });

  // Education Levels
  const levelDiploma = await prisma.educationLevel.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        code: 'DIPLOMA',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      name: 'Diploma',
      code: 'DIPLOMA',
      description: 'Entry requirement: Grade 12 certificate with credits or better in 5 "O" levels.',
      sequence: 1,
    },
  });

  await prisma.educationLevel.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        code: 'SHORT-PROG',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      name: 'Professional Short Program',
      code: 'SHORT-PROG',
      description: 'Flexible practical short courses and online skills pathways.',
      sequence: 2,
    },
  });

  await prisma.educationLevel.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        code: 'ABRIDGED-DEG',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      name: 'Abridged Degree',
      code: 'ABRIDGED-DEG',
      description: 'Accelerated degree pathway for eligible learners.',
      sequence: 3,
    },
  });

  // Programmes across the 3 Departments & Flexible Pathways
  const programsData = [
    { code: 'DIP-BUS', name: 'Diploma in Business & Leadership', awardLevel: 'Diploma', durationYears: 3 },
    { code: 'DIP-EDU', name: 'Diploma in Education & Agriculture', awardLevel: 'Diploma', durationYears: 3 },
    { code: 'DIP-TECH', name: 'Diploma in Technology & Engineering', awardLevel: 'Diploma', durationYears: 3 },
    { code: 'SHORT-IT', name: 'Professional Short Program in Information Technology', awardLevel: 'Short Program', durationYears: 1 },
    { code: 'DEG-BUS', name: 'Abridged Degree in Business Administration', awardLevel: 'Abridged Degree', durationYears: 2 },
  ];
  for (const prog of programsData) {
    await prisma.program.upsert({
      where: {
        tenantId_institutionId_code: {
          tenantId: pinnacleTenant.id,
          institutionId: pinnacleInstitution.id,
          code: prog.code,
        },
      },
      update: {},
      create: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        ...prog,
      },
    });
  }

  // Registration Configuration (100% first-time enrolment fee policy & PCBT-YEAR-SEQ format)
  await prisma.registrationConfiguration.upsert({
    where: {
      tenantId_institutionId_educationLevelCode_versionNumber: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        educationLevelCode: 'TERTIARY',
        versionNumber: 1,
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      educationLevelCode: 'TERTIARY',
      name: 'PCBT Tertiary Registration Policy v1',
      versionNumber: 1,
      paymentPolicy: PaymentPolicyMode.FULL_REQUIRED,
      minimumDepositPercent: '100.00',
      allowPartialPayment: false,
      allowFeeOverride: true,
      studentNumberFormat: '{INST}-{YEAR}-{SEQ:4}',
      studentNumberPadding: 4,
      registrationDeadline: new Date('2027-01-25'),
      requireReturningDocRecheck: false,
      isPublished: true,
      publishedAt: new Date(),
    },
  });

  // Grade Level, Class, Subjects & Timetable
  const dipY1Grade = await prisma.gradeLevel.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        code: 'DIP-Y1',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      educationLevelId: levelDiploma.id,
      name: 'Diploma Year 1',
      code: 'DIP-Y1',
      sequence: 1,
    },
  });

  const dipBusClass = await prisma.classGroup.upsert({
    where: {
      tenantId_academicYearId_campusId_code: {
        tenantId: pinnacleTenant.id,
        academicYearId: ay2027.id,
        campusId: pinnacleCampus.id,
        code: 'PCBT-DBL-Y1',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      campusId: pinnacleCampus.id,
      academicYearId: ay2027.id,
      gradeLevelId: dipY1Grade.id,
      name: 'Business & Leadership Year 1',
      code: 'PCBT-DBL-Y1',
      capacity: 45,
    },
  });

  const subjMgmt = await prisma.subject.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        code: 'BUS-101',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      name: 'Principles of Management & Leadership',
      code: 'BUS-101',
      isCore: true,
    },
  });

  const subjIct = await prisma.subject.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        code: 'ICT-101',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      name: 'Computing & Digital Systems',
      code: 'ICT-101',
      isCore: true,
    },
  });

  const lecturer = await prisma.staffProfile.upsert({
    where: {
      tenantId_institutionId_employeeNumber: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        employeeNumber: 'PCBT-STF-001',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      campusId: pinnacleCampus.id,
      employeeNumber: 'PCBT-STF-001',
      firstName: 'Mutale',
      lastName: 'Mwansa',
      email: 'm.mwansa@pinnaclecollege.edu.zm',
      phone: '+260777971685',
      staffType: StaffType.LECTURER,
      department: 'Department of Business & Leadership',
      specialization: 'Management & Digital Systems',
    },
  });

  const csMgmt =
    (await prisma.classSubject.findFirst({
      where: {
        tenantId: pinnacleTenant.id,
        classGroupId: dipBusClass.id,
        streamId: null,
        subjectId: subjMgmt.id,
      },
    })) ??
    (await prisma.classSubject.create({
      data: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        academicYearId: ay2027.id,
        classGroupId: dipBusClass.id,
        subjectId: subjMgmt.id,
        teacherId: lecturer.id,
        periodsPerWeek: 4,
      },
    }));

  const csIct =
    (await prisma.classSubject.findFirst({
      where: {
        tenantId: pinnacleTenant.id,
        classGroupId: dipBusClass.id,
        streamId: null,
        subjectId: subjIct.id,
      },
    })) ??
    (await prisma.classSubject.create({
      data: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        academicYearId: ay2027.id,
        classGroupId: dipBusClass.id,
        subjectId: subjIct.id,
        teacherId: lecturer.id,
        periodsPerWeek: 4,
      },
    }));

  if (
    (await prisma.timetableSlot.count({
      where: { tenantId: pinnacleTenant.id, classSubjectId: csMgmt.id },
    })) === 0
  ) {
    await prisma.timetableSlot.createMany({
      data: [
        {
          tenantId: pinnacleTenant.id,
          classSubjectId: csMgmt.id,
          dayOfWeek: DayOfWeek.MONDAY,
          startTime: '08:30',
          endTime: '10:00',
          room: 'Room 101',
        },
        {
          tenantId: pinnacleTenant.id,
          classSubjectId: csIct.id,
          dayOfWeek: DayOfWeek.WEDNESDAY,
          startTime: '10:30',
          endTime: '12:00',
          room: 'Computer Lab',
        },
        {
          tenantId: pinnacleTenant.id,
          classSubjectId: csMgmt.id,
          dayOfWeek: DayOfWeek.FRIDAY,
          startTime: '14:00',
          endTime: '15:30',
          room: 'Room 101',
        },
      ],
    });
  }

  // Admissions & Policy Announcement
  if (
    (await prisma.announcement.count({
      where: { tenantId: pinnacleTenant.id, institutionId: pinnacleInstitution.id },
    })) === 0
  ) {
    await prisma.announcement.create({
      data: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        audience: AnnouncementAudience.ALL,
        title: 'Admissions Requirements, Fee Policy & Reporting Deadline',
        body: [
          'Welcome to Pinnacle College of Business and Technology — Plot No. 1410, Chachacha Road, Luanshya, Zambia.',
          '',
          'Admissions Requirements:',
          '• Grade 12 certificate with credits or better in 5 "O" levels.',
          '',
          'School Fees Policy:',
          '• First-time enrolment: 100% fee payment required.',
          '• Further terms: 90% fee payment required to qualify to attend classes.',
          '',
          'Admissions Deadline:',
          '• Students must report within two weeks of registration commencement.',
          '',
          'Contact: Cell 0777 971 685 | Email: PINNACLECOLLEGEBAT@gmail.com',
        ].join('\n'),
        publishedByUserId: pinnacleOwner.id,
        isPinned: true,
      },
    });
  }

  // Test Account 2: Student Portal Demo Account
  const pinnacleStudentUser = await prisma.user.upsert({
    where: { email: 'chileshe.phiri@student.pinnaclecollege.edu.zm' },
    update: {},
    create: {
      email: 'chileshe.phiri@student.pinnaclecollege.edu.zm',
      passwordHash: await hash('StudentPCBT#2026!'),
      firstName: 'Chileshe',
      lastName: 'Phiri',
      phone: '+260977001410',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });

  const existingStudentMem = await prisma.membership.findFirst({
    where: {
      userId: pinnacleStudentUser.id,
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
    },
  });
  if (!existingStudentMem) {
    const sm = await prisma.membership.create({
      data: {
        userId: pinnacleStudentUser.id,
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        status: MembershipStatus.ACTIVE,
      },
    });
    await prisma.membershipRole.create({
      data: { tenantId: pinnacleTenant.id, membershipId: sm.id, roleId: studentRole.id },
    });
  }

  const pinnacleStudent = await prisma.student.upsert({
    where: {
      tenantId_institutionId_admissionNumber: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        admissionNumber: 'PCBT-2027-0001',
      },
    },
    update: { userId: pinnacleStudentUser.id },
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      campusId: pinnacleCampus.id,
      userId: pinnacleStudentUser.id,
      admissionNumber: 'PCBT-2027-0001',
      firstName: 'Chileshe',
      lastName: 'Phiri',
      gender: Gender.FEMALE,
      dateOfBirth: new Date('2004-09-12'),
      email: 'chileshe.phiri@student.pinnaclecollege.edu.zm',
      phone: '+260977001410',
      address: 'Luanshya, Copperbelt Province',
      status: StudentStatus.ACTIVE,
    },
  });

  // Sync student number sequence so next generated ID starts at PCBT-2027-0002
  await prisma.studentNumberSequence.upsert({
    where: {
      tenantId_institutionId_scopeKey: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        scopeKey: 'PCBT-2027',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      scopeKey: 'PCBT-2027',
      lastValue: 1,
    },
  });

  const existingEnroll = await prisma.enrollment.findFirst({
    where: {
      tenantId: pinnacleTenant.id,
      studentId: pinnacleStudent.id,
      academicYearId: ay2027.id,
      termId: null,
    },
  });
  if (!existingEnroll) {
    await prisma.enrollment.create({
      data: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        campusId: pinnacleCampus.id,
        studentId: pinnacleStudent.id,
        academicYearId: ay2027.id,
        gradeLevelId: dipY1Grade.id,
        classGroupId: dipBusClass.id,
        status: EnrollmentStatus.ACTIVE,
      },
    });
  }

  // Attendance, Grading Scale, Published Assessment, Report Card & Welcome Notification
  if (
    (await prisma.attendanceSession.count({
      where: { tenantId: pinnacleTenant.id, classGroupId: dipBusClass.id },
    })) === 0
  ) {
    const sess1 = await prisma.attendanceSession.create({
      data: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        campusId: pinnacleCampus.id,
        academicYearId: ay2027.id,
        termId: term1.id,
        classGroupId: dipBusClass.id,
        subjectId: subjMgmt.id,
        sessionDate: new Date('2027-01-18'),
        sessionType: AttendanceSessionType.LECTURE,
        status: 'SUBMITTED',
      },
    });
    const sess2 = await prisma.attendanceSession.create({
      data: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        campusId: pinnacleCampus.id,
        academicYearId: ay2027.id,
        termId: term1.id,
        classGroupId: dipBusClass.id,
        subjectId: subjIct.id,
        sessionDate: new Date('2027-01-20'),
        sessionType: AttendanceSessionType.PRACTICAL,
        status: 'SUBMITTED',
      },
    });
    await prisma.attendanceRecord.createMany({
      data: [
        { tenantId: pinnacleTenant.id, sessionId: sess1.id, studentId: pinnacleStudent.id, status: AttendanceStatus.PRESENT },
        { tenantId: pinnacleTenant.id, sessionId: sess2.id, studentId: pinnacleStudent.id, status: AttendanceStatus.PRESENT },
      ],
    });
  }

  const pcbtScale = await prisma.gradingScale.upsert({
    where: {
      tenantId_institutionId_code: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        code: 'PCBT-100',
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      name: 'PCBT College Grading Scale',
      code: 'PCBT-100',
      description: 'Percentage grading scale for Diploma, Short Program & Abridged Degree courses.',
      isDefault: true,
    },
  });

  if (
    (await prisma.gradeBand.count({
      where: { tenantId: pinnacleTenant.id, gradingScaleId: pcbtScale.id },
    })) === 0
  ) {
    await prisma.gradeBand.createMany({
      data: [
        { tenantId: pinnacleTenant.id, gradingScaleId: pcbtScale.id, grade: 'A', minScore: '80.00', maxScore: '100.00', gradePoint: '4.00', remark: 'Distinction', isPassing: true },
        { tenantId: pinnacleTenant.id, gradingScaleId: pcbtScale.id, grade: 'B', minScore: '65.00', maxScore: '79.99', gradePoint: '3.00', remark: 'Merit', isPassing: true },
        { tenantId: pinnacleTenant.id, gradingScaleId: pcbtScale.id, grade: 'C', minScore: '50.00', maxScore: '64.99', gradePoint: '2.00', remark: 'Credit', isPassing: true },
        { tenantId: pinnacleTenant.id, gradingScaleId: pcbtScale.id, grade: 'F', minScore: '0.00', maxScore: '49.99', gradePoint: '0.00', remark: 'Refer', isPassing: false },
      ],
    });
  }

  const existingAsmt = await prisma.assessment.findFirst({
    where: { tenantId: pinnacleTenant.id, classGroupId: dipBusClass.id, subjectId: subjIct.id },
  });
  if (!existingAsmt) {
    const bands = await prisma.gradeBand.findMany({ where: { gradingScaleId: pcbtScale.id } });
    const asmt = await prisma.assessment.create({
      data: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        academicYearId: ay2027.id,
        termId: term1.id,
        classGroupId: dipBusClass.id,
        subjectId: subjIct.id,
        gradingScaleId: pcbtScale.id,
        name: 'Term 1 Computing & Digital Systems Practical',
        status: AssessmentStatus.PUBLISHED,
        gradingScaleSnapshot: { scaleName: pcbtScale.name, bands },
        publishedAt: new Date(),
      },
    });
    const compCa = await prisma.assessmentComponent.create({
      data: {
        tenantId: pinnacleTenant.id,
        assessmentId: asmt.id,
        name: 'Lab Practical',
        category: 'CA',
        maxScore: '40.00',
        weight: '40.00',
        sequence: 1,
      },
    });
    const compExam = await prisma.assessmentComponent.create({
      data: {
        tenantId: pinnacleTenant.id,
        assessmentId: asmt.id,
        name: 'Theory Test',
        category: 'EXAM',
        maxScore: '60.00',
        weight: '60.00',
        sequence: 2,
      },
    });
    await prisma.assessmentResult.create({
      data: {
        tenantId: pinnacleTenant.id,
        assessmentId: asmt.id,
        studentId: pinnacleStudent.id,
        componentScores: { [compCa.id]: 35, [compExam.id]: 49 },
        weightedTotal: '84.00',
        percentage: '84.00',
        grade: 'A',
        gradePoint: '4.00',
        remark: 'Distinction',
        teacherComment: 'Strong practical fluency in the computer laboratory.',
      },
    });
  }

  await prisma.reportCard.upsert({
    where: {
      tenantId_studentId_academicYearId_termId: {
        tenantId: pinnacleTenant.id,
        studentId: pinnacleStudent.id,
        academicYearId: ay2027.id,
        termId: term1.id,
      },
    },
    update: {},
    create: {
      tenantId: pinnacleTenant.id,
      institutionId: pinnacleInstitution.id,
      studentId: pinnacleStudent.id,
      academicYearId: ay2027.id,
      termId: term1.id,
      classGroupId: dipBusClass.id,
      overallAverage: '84.00',
      overallGrade: 'A',
      classRank: 1,
      totalStudents: 1,
      attendancePresent: 2,
      attendanceTotal: 2,
      classTeacherComment: 'Consistent performance in both lectures and lab practicals.',
      headteacherComment: 'Exemplary start at Pinnacle College.',
      subjectsSnapshot: [
        {
          subjectCode: 'ICT-101',
          subjectName: 'Computing & Digital Systems',
          percentage: 84,
          grade: 'A',
          remark: 'Distinction',
          teacherComment: 'Strong practical fluency in the computer laboratory.',
        },
      ],
      publishedAt: new Date(),
    },
  });

  if (
    (await prisma.notification.count({
      where: { tenantId: pinnacleTenant.id, recipientUserId: pinnacleStudentUser.id },
    })) === 0
  ) {
    await prisma.notification.create({
      data: {
        tenantId: pinnacleTenant.id,
        institutionId: pinnacleInstitution.id,
        recipientUserId: pinnacleStudentUser.id,
        channel: NotificationChannel.IN_APP,
        status: NotificationStatus.SENT,
        title: 'Welcome to Pinnacle College of Business and Technology',
        body: 'Your Student Portal is active for Diploma in Business & Leadership (Year 1). Check your timetable, results, and announcements.',
        category: 'GENERAL',
        linkUrl: '/portal/student',
        providerName: 'ZAMEDU In-App Inbox',
      },
    });
  }

  console.log('[Seed] Pinnacle College of Business and Technology demo tenant ready.');
}

async function main() {
  const prisma = new PrismaClient();
  try {
    await seedCoreCatalog(prisma);
    await seedDevelopmentDemoData(prisma);
    if (process.env.ZAMEDU_ALLOW_DEMO_SEED === 'true' && process.env.NODE_ENV !== 'production') {
      await seedLubonoCollegeDemo(prisma);
      await seedPinnacleCollegeDemo(prisma);
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[Seed] Failed:', err);
    process.exit(1);
  });
}
