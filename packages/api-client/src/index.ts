import type {
  AcademicYearDto,
  AdmissionApplicationDto,
  AdmissionFormVersionDto,
  AdmissionOfferDto,
  AdmissionReviewDto,
  AdmissionsRegistrationReportDto,
  AnnouncementDto,
  CourseOfferingDto,
  LifecycleStatusHistoryDto,
  RegistrationConfigurationDto,
  StudentCourseRegistrationDto,
  StudentRegistrationDto,
  StudentTransferRecordDto,
  AssessmentDto,
  AttendanceRecordDto,
  AttendanceSessionDto,
  AuditLogDto,
  AuthTokensResponse,
  AuthUserSummary,
  BulkStudentImportResult,
  CampusDto,
  ClassGroupDto,
  ClassSubjectDto,
  CurriculumDto,
  DocumentDto,
  EducationLevelDto,
  EnrollmentDto,
  FeeCategoryDto,
  FeeStructureDto,
  FinanceSummaryReportDto,
  GradeLevelDto,
  GradingScaleDto,
  GuardianDto,
  InstitutionDto,
  InstitutionDashboardStats,
  IntegrationConfigDto,
  InvoiceDto,
  MobileDeviceTokenDto,
  MobileSyncBootstrapDto,
  MobileSyncPushMutationInput,
  MobileSyncPushResponse,
  NotificationDto,
  PaginatedResponse,
  ParentStudentOverviewDto,
  PaymentDto,
  PermissionDto,
  PlanDto,
  PlatformOverviewStats,
  PortalMessageDto,
  ProgramDto,
  RefundDto,
  ReportCardDto,
  RoleDto,
  StaffProfileDto,
  StreamDto,
  StudentDto,
  StudentPortalOverviewDto,
  SubjectDto,
  SubscriptionDto,
  TeacherPortalOverviewDto,
  TenantDto,
  TenantUsageQuotaDto,
  TermDto,
  TimetableSlotDto,
} from '@zamedu/types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  getTenantId: () => string | null;
  getInstitutionId: () => string | null;
  onTokensRefreshed?: (tokens: { accessToken: string; refreshToken: string }) => void;
  onAuthFailure?: () => void;
}

export class ZameduApiClient {
  private refreshPromise: Promise<boolean> | null = null;

  constructor(private readonly config: ApiClientConfig) {}

  private async request<T>(
    path: string,
    init: RequestInit = {},
    allowRefresh = true,
  ): Promise<T> {
    const headers = new Headers(init.headers);
    if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }

    const token = this.config.getAccessToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const tenantId = this.config.getTenantId();
    if (tenantId) {
      headers.set('X-Tenant-Id', tenantId);
    }

    const institutionId = this.config.getInstitutionId();
    if (institutionId) {
      headers.set('X-Institution-Id', institutionId);
    }

    const response = await fetch(`${this.config.baseUrl}${path}`, {
      ...init,
      headers,
    });

    if (response.status === 401 && allowRefresh && this.config.getRefreshToken()) {
      const refreshed = await this.tryRefresh();
      if (refreshed) {
        return this.request<T>(path, init, false);
      }
      this.config.onAuthFailure?.();
    }

    if (!response.ok) {
      let message = `Request failed with status ${response.status}`;
      let details: unknown = undefined;
      try {
        const body = (await response.json()) as { message?: string | string[]; error?: string };
        details = body;
        if (Array.isArray(body.message)) {
          message = body.message.join('; ');
        } else if (typeof body.message === 'string') {
          message = body.message;
        }
      } catch {
        // Non-JSON response body
      }
      throw new ApiError(response.status, message, details);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  }

  private async tryRefresh(): Promise<boolean> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      const refreshToken = this.config.getRefreshToken();
      if (!refreshToken) return false;
      try {
        const res = await fetch(`${this.config.baseUrl}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return false;
        const data = (await res.json()) as AuthTokensResponse;
        if (data.accessToken && data.refreshToken) {
          this.config.onTokensRefreshed?.({
            accessToken: data.accessToken,
            refreshToken: data.refreshToken,
          });
          return true;
        }
        return false;
      } catch {
        return false;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  // Auth
  login(payload: {
    email: string;
    password: string;
    mfaCode?: string;
    institutionSlug?: string;
  }) {
    return this.request<AuthTokensResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, false);
  }

  verifyMfa(payload: {
    mfaChallengeToken: string;
    code: string;
    institutionSlug?: string;
  }) {
    return this.request<AuthTokensResponse>('/auth/mfa/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, false);
  }

  logout(refreshToken?: string) {
    return this.request<{ success: boolean }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }, false);
  }

  me() {
    return this.request<AuthUserSummary>('/auth/me');
  }

  setupMfa() {
    return this.request<{ secret: string; otpauthUrl: string }>('/auth/mfa/setup', {
      method: 'POST',
    });
  }

  enableMfa(code: string) {
    return this.request<{ enabled: boolean }>('/auth/mfa/enable', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  }

  // Platform Overview & Tenants
  getPlatformOverview() {
    return this.request<PlatformOverviewStats>('/tenants/platform/overview');
  }

  listTenants(params?: { search?: string; status?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<TenantDto>>(`/tenants${qs ? `?${qs}` : ''}`);
  }

  createTenant(payload: Record<string, unknown>) {
    return this.request<TenantDto>('/tenants', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateTenant(id: string, payload: Record<string, unknown>) {
    return this.request<TenantDto>(`/tenants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  // Institutions & Onboarding
  listInstitutions(params?: {
    search?: string;
    tenantId?: string;
    type?: string;
    page?: number;
    limit?: number;
  }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.tenantId) query.set('tenantId', params.tenantId);
    if (params?.type) query.set('type', params.type);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<InstitutionDto>>(`/institutions${qs ? `?${qs}` : ''}`);
  }

  getInstitution(id: string) {
    return this.request<InstitutionDto>(`/institutions/${id}`);
  }

  onboardInstitution(payload: Record<string, unknown>) {
    return this.request<{
      tenant: TenantDto;
      institution: InstitutionDto;
      campuses: CampusDto[];
      adminUser: { id: string; email: string; firstName: string; lastName: string } | null;
    }>('/institutions/onboard', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateInstitution(id: string, payload: Record<string, unknown>) {
    return this.request<InstitutionDto>(`/institutions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  // Campuses
  listCampuses(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<CampusDto[]>(`/campuses${qs}`);
  }

  createCampus(payload: Record<string, unknown>) {
    return this.request<CampusDto>('/campuses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Access Control (Roles & Permissions)
  listPermissions() {
    return this.request<PermissionDto[]>('/access-control/permissions');
  }

  listRoles(tenantId?: string) {
    const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
    return this.request<RoleDto[]>(`/access-control/roles${qs}`);
  }

  createRole(payload: Record<string, unknown>) {
    return this.request<RoleDto>('/access-control/roles', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateRolePermissions(roleId: string, permissionCodes: string[]) {
    return this.request<RoleDto>(`/access-control/roles/${roleId}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissionCodes }),
    });
  }

  // Users
  listUsers(params?: { search?: string; tenantId?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.tenantId) query.set('tenantId', params.tenantId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<AuthUserSummary>>(`/users${qs ? `?${qs}` : ''}`);
  }

  // Audit Logs
  listAuditLogs(params?: { action?: string; tenantId?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params?.action) query.set('action', params.action);
    if (params?.tenantId) query.set('tenantId', params.tenantId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<AuditLogDto>>(`/audit-logs${qs ? `?${qs}` : ''}`);
  }

  // =========================================================================
  // PHASE 2 — ACADEMICS, ADMISSIONS, STUDENTS & GUARDIANS
  // =========================================================================

  // Academic Years & Terms
  listAcademicYears(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<AcademicYearDto[]>(`/academics/years${qs}`);
  }

  createAcademicYear(payload: Record<string, unknown>) {
    return this.request<AcademicYearDto>('/academics/years', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createTerm(academicYearId: string, payload: Record<string, unknown>) {
    return this.request<TermDto>(`/academics/years/${academicYearId}/terms`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Education Levels & Grade Levels
  listEducationLevels(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<EducationLevelDto[]>(`/academics/education-levels${qs}`);
  }

  createEducationLevel(payload: Record<string, unknown>) {
    return this.request<EducationLevelDto>('/academics/education-levels', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createGradeLevel(payload: Record<string, unknown>) {
    return this.request<GradeLevelDto>('/academics/grade-levels', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Classes & Streams
  listClassGroups(params?: { institutionId?: string; academicYearId?: string; gradeLevelId?: string }) {
    const query = new URLSearchParams();
    if (params?.institutionId) query.set('institutionId', params.institutionId);
    if (params?.academicYearId) query.set('academicYearId', params.academicYearId);
    if (params?.gradeLevelId) query.set('gradeLevelId', params.gradeLevelId);
    const qs = query.toString();
    return this.request<ClassGroupDto[]>(`/academics/classes${qs ? `?${qs}` : ''}`);
  }

  createClassGroup(payload: Record<string, unknown>) {
    return this.request<ClassGroupDto>('/academics/classes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createStream(classGroupId: string, payload: Record<string, unknown>) {
    return this.request<StreamDto>(`/academics/classes/${classGroupId}/streams`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Subjects
  listSubjects(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<SubjectDto[]>(`/academics/subjects${qs}`);
  }

  createSubject(payload: Record<string, unknown>) {
    return this.request<SubjectDto>('/academics/subjects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Students
  listStudents(params?: {
    search?: string;
    status?: string;
    institutionId?: string;
    gradeLevelId?: string;
    classGroupId?: string;
    page?: number;
    limit?: number;
  }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.institutionId) query.set('institutionId', params.institutionId);
    if (params?.gradeLevelId) query.set('gradeLevelId', params.gradeLevelId);
    if (params?.classGroupId) query.set('classGroupId', params.classGroupId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<StudentDto>>(`/students${qs ? `?${qs}` : ''}`);
  }

  getStudent(id: string) {
    return this.request<StudentDto>(`/students/${id}`);
  }

  createStudent(payload: Record<string, unknown>) {
    return this.request<StudentDto>('/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateStudent(id: string, payload: Record<string, unknown>) {
    return this.request<StudentDto>(`/students/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  transitionStudentStatus(id: string, payload: { status: string; reason: string }) {
    return this.request<StudentDto>(`/students/${id}/status`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  enrollStudent(studentId: string, payload: Record<string, unknown>) {
    return this.request<EnrollmentDto>(`/students/${studentId}/enrollments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  importStudentsCsv(payload: { institutionId?: string; campusId?: string; csvContent: string }) {
    return this.request<BulkStudentImportResult>('/students/import/csv', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Guardians
  listGuardians(params?: { search?: string; institutionId?: string }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.institutionId) query.set('institutionId', params.institutionId);
    const qs = query.toString();
    return this.request<GuardianDto[]>(`/guardians${qs ? `?${qs}` : ''}`);
  }

  createGuardian(payload: Record<string, unknown>) {
    return this.request<GuardianDto>('/guardians', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  linkGuardianToStudent(studentId: string, payload: Record<string, unknown>) {
    return this.request<StudentDto>(`/students/${studentId}/guardians`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Admissions
  listAdmissions(params?: {
    search?: string;
    status?: string;
    institutionId?: string;
    page?: number;
    limit?: number;
  }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.institutionId) query.set('institutionId', params.institutionId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<AdmissionApplicationDto>>(
      `/admissions${qs ? `?${qs}` : ''}`,
    );
  }

  createAdmission(payload: Record<string, unknown>) {
    return this.request<AdmissionApplicationDto>('/admissions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  reviewAdmission(id: string, payload: { status: string; reviewNotes?: string; admissionFeePaid?: boolean }) {
    return this.request<AdmissionApplicationDto>(`/admissions/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  convertAdmissionToStudent(id: string, payload?: Record<string, unknown>) {
    return this.request<{ application: AdmissionApplicationDto; student: StudentDto }>(
      `/admissions/${id}/convert`,
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      },
    );
  }

  // =========================================================================
  // PHASE 3 — CURRICULUM, TIMETABLES, ATTENDANCE, EXAMS & REPORT CARDS
  // =========================================================================

  listCurricula(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<CurriculumDto[]>(`/curriculum${qs}`);
  }

  createCurriculum(payload: Record<string, unknown>) {
    return this.request<CurriculumDto>('/curriculum', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createCurriculumVersion(curriculumId: string, payload: Record<string, unknown>) {
    return this.request(`/curriculum/${curriculumId}/versions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listPrograms(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<ProgramDto[]>(`/curriculum/programs${qs}`);
  }

  createProgram(payload: Record<string, unknown>) {
    return this.request<ProgramDto>('/curriculum/programs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createCourse(programId: string, payload: Record<string, unknown>) {
    return this.request(`/curriculum/programs/${programId}/courses`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listStaff(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<StaffProfileDto[]>(`/timetables/staff${qs}`);
  }

  createStaff(payload: Record<string, unknown>) {
    return this.request<StaffProfileDto>('/timetables/staff', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listClassSubjects(params?: { institutionId?: string; classGroupId?: string }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.classGroupId) q.set('classGroupId', params.classGroupId);
    const qs = q.toString();
    return this.request<ClassSubjectDto[]>(`/timetables/allocations${qs ? `?${qs}` : ''}`);
  }

  createClassSubject(payload: Record<string, unknown>) {
    return this.request<ClassSubjectDto>('/timetables/allocations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listTimetableSlots(params?: { institutionId?: string; classGroupId?: string }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.classGroupId) q.set('classGroupId', params.classGroupId);
    const qs = q.toString();
    return this.request<TimetableSlotDto[]>(`/timetables/slots${qs ? `?${qs}` : ''}`);
  }

  createTimetableSlot(payload: Record<string, unknown>) {
    return this.request<TimetableSlotDto>('/timetables/slots', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Attendance
  listAttendanceSessions(params?: { institutionId?: string; classGroupId?: string }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.classGroupId) q.set('classGroupId', params.classGroupId);
    const qs = q.toString();
    return this.request<AttendanceSessionDto[]>(`/attendance/sessions${qs ? `?${qs}` : ''}`);
  }

  getAttendanceSession(id: string) {
    return this.request<AttendanceSessionDto>(`/attendance/sessions/${id}`);
  }

  createAttendanceSession(payload: Record<string, unknown>) {
    return this.request<AttendanceSessionDto>('/attendance/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  submitBulkAttendance(
    sessionId: string,
    records: { studentId: string; status: string; remarks?: string }[],
  ) {
    return this.request<AttendanceSessionDto>(`/attendance/sessions/${sessionId}/records/bulk`, {
      method: 'POST',
      body: JSON.stringify({ records }),
    });
  }

  requestAttendanceCorrection(
    recordId: string,
    payload: { requestedStatus: string; reason: string },
  ) {
    return this.request<AttendanceRecordDto>(`/attendance/records/${recordId}/request-correction`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  approveAttendanceCorrection(recordId: string, approve: boolean) {
    return this.request<AttendanceRecordDto>(`/attendance/records/${recordId}/approve-correction`, {
      method: 'PATCH',
      body: JSON.stringify({ approve }),
    });
  }

  getAttendanceReport(params: { institutionId?: string; classGroupId?: string }) {
    const q = new URLSearchParams();
    if (params.institutionId) q.set('institutionId', params.institutionId);
    if (params.classGroupId) q.set('classGroupId', params.classGroupId);
    const qs = q.toString();
    return this.request<{
      totalRecords: number;
      present: number;
      absent: number;
      late: number;
      excused: number;
      attendanceRate: number;
    }>(`/attendance/reports/summary${qs ? `?${qs}` : ''}`);
  }

  // Assessments & Grading
  listGradingScales(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<GradingScaleDto[]>(`/assessments/grading-scales${qs}`);
  }

  createGradingScale(payload: Record<string, unknown>) {
    return this.request<GradingScaleDto>('/assessments/grading-scales', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listAssessments(params?: { institutionId?: string; termId?: string; classGroupId?: string }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.termId) q.set('termId', params.termId);
    if (params?.classGroupId) q.set('classGroupId', params.classGroupId);
    const qs = q.toString();
    return this.request<AssessmentDto[]>(`/assessments${qs ? `?${qs}` : ''}`);
  }

  getAssessment(id: string) {
    return this.request<AssessmentDto>(`/assessments/${id}`);
  }

  createAssessment(payload: Record<string, unknown>) {
    return this.request<AssessmentDto>('/assessments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  submitAssessmentMarks(
    assessmentId: string,
    entries: {
      studentId: string;
      componentScores: Record<string, number>;
      teacherComment?: string;
    }[],
  ) {
    return this.request<AssessmentDto>(`/assessments/${assessmentId}/marks`, {
      method: 'POST',
      body: JSON.stringify({ entries }),
    });
  }

  transitionAssessmentStatus(assessmentId: string, status: string) {
    return this.request<AssessmentDto>(`/assessments/${assessmentId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  // Report Cards & Promotion
  listReportCards(params?: {
    institutionId?: string;
    academicYearId?: string;
    termId?: string;
    classGroupId?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.academicYearId) q.set('academicYearId', params.academicYearId);
    if (params?.termId) q.set('termId', params.termId);
    if (params?.classGroupId) q.set('classGroupId', params.classGroupId);
    const qs = q.toString();
    return this.request<ReportCardDto[]>(`/report-cards${qs ? `?${qs}` : ''}`);
  }

  generateReportCards(payload: {
    academicYearId: string;
    termId: string;
    classGroupId: string;
    classTeacherComment?: string;
    headteacherComment?: string;
  }) {
    return this.request<ReportCardDto[]>('/report-cards/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateReportCardComments(
    id: string,
    payload: { classTeacherComment?: string; headteacherComment?: string; promotionStatus?: string },
  ) {
    return this.request<ReportCardDto>(`/report-cards/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async downloadReportCardPdf(id: string): Promise<Blob> {
    const headers = new Headers();
    const token = this.config.getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const tenantId = this.config.getTenantId();
    if (tenantId) headers.set('X-Tenant-Id', tenantId);
    const res = await fetch(`${this.config.baseUrl}/report-cards/${id}/pdf`, { headers });
    if (!res.ok) {
      throw new ApiError(res.status, `Failed to download PDF report card (${res.status})`);
    }
    return res.blob();
  }

  promoteStudents(payload: {
    sourceAcademicYearId: string;
    targetAcademicYearId: string;
    targetCampusId: string;
    targetGradeLevelId: string;
    targetClassGroupId?: string;
    targetStreamId?: string;
    studentIds: string[];
  }) {
    return this.request<{ promotedCount: number; enrollments: EnrollmentDto[] }>(
      '/report-cards/promote',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  }

  // =========================================================================
  // PHASE 4 — FINANCE & SCHOOL FEES
  // =========================================================================

  listFeeCategories(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<FeeCategoryDto[]>(`/finance/fee-categories${qs}`);
  }

  createFeeCategory(payload: Record<string, unknown>) {
    return this.request<FeeCategoryDto>('/finance/fee-categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listFeeStructures(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<FeeStructureDto[]>(`/finance/fee-structures${qs}`);
  }

  createFeeStructure(payload: Record<string, unknown>) {
    return this.request<FeeStructureDto>('/finance/fee-structures', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listInvoices(params?: {
    institutionId?: string;
    studentId?: string;
    status?: string;
    search?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.studentId) q.set('studentId', params.studentId);
    if (params?.status) q.set('status', params.status);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString();
    return this.request<InvoiceDto[]>(`/finance/invoices${qs ? `?${qs}` : ''}`);
  }

  createInvoice(payload: Record<string, unknown>) {
    return this.request<InvoiceDto>('/finance/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  generateClassInvoices(payload: {
    feeStructureId: string;
    classGroupId: string;
    dueDate?: string;
  }) {
    return this.request<{ createdCount: number; invoices: InvoiceDto[] }>(
      '/finance/invoices/generate-class',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  }

  applyInvoiceDiscount(
    invoiceId: string,
    payload: {
      discountType: string;
      description: string;
      amount?: string;
      percentage?: number;
    },
  ) {
    return this.request<InvoiceDto>(`/finance/invoices/${invoiceId}/discounts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listPayments(params?: { institutionId?: string; studentId?: string; settlementStatus?: string }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.studentId) q.set('studentId', params.studentId);
    if (params?.settlementStatus) q.set('settlementStatus', params.settlementStatus);
    const qs = q.toString();
    return this.request<PaymentDto[]>(`/finance/payments${qs ? `?${qs}` : ''}`);
  }

  recordPayment(payload: Record<string, unknown>) {
    return this.request<PaymentDto>('/finance/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  verifyPaymentSettlement(
    paymentId: string,
    payload: { externalTransactionId?: string; settled: boolean; notes?: string },
  ) {
    return this.request<PaymentDto>(`/finance/payments/${paymentId}/verify-settlement`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  allocatePayment(
    paymentId: string,
    allocations: { invoiceId: string; amount: string }[],
  ) {
    return this.request<PaymentDto>(`/finance/payments/${paymentId}/allocate`, {
      method: 'POST',
      body: JSON.stringify({ allocations }),
    });
  }

  async downloadReceiptPdf(paymentId: string): Promise<Blob> {
    const headers = new Headers();
    const token = this.config.getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const tenantId = this.config.getTenantId();
    if (tenantId) headers.set('X-Tenant-Id', tenantId);
    const res = await fetch(`${this.config.baseUrl}/finance/payments/${paymentId}/receipt/pdf`, {
      headers,
    });
    if (!res.ok) {
      throw new ApiError(res.status, `Failed to download receipt PDF (${res.status})`);
    }
    return res.blob();
  }

  listRefunds(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<RefundDto[]>(`/finance/refunds${qs}`);
  }

  requestRefund(payload: { paymentId: string; amount: string; reason: string }) {
    return this.request<RefundDto>('/finance/refunds', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  decideRefund(refundId: string, payload: { approve: boolean; reviewNotes?: string }) {
    return this.request<RefundDto>(`/finance/refunds/${refundId}/decision`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  getFinanceSummary(params?: { institutionId?: string; currency?: string }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.currency) q.set('currency', params.currency);
    const qs = q.toString();
    return this.request<FinanceSummaryReportDto>(`/finance/reports/summary${qs ? `?${qs}` : ''}`);
  }

  // =========================================================================
  // PHASE 5 — NOTIFICATIONS, ANNOUNCEMENTS & ROLE PORTALS
  // =========================================================================

  getInbox() {
    return this.request<{ unreadCount: number; notifications: NotificationDto[] }>(
      '/notifications/inbox',
    );
  }

  markNotificationRead(id: string) {
    return this.request<NotificationDto>(`/notifications/${id}/read`, { method: 'PATCH' });
  }

  markAllNotificationsRead() {
    return this.request<{ updatedCount: number }>('/notifications/read-all', { method: 'POST' });
  }

  dispatchNotification(payload: {
    institutionId?: string;
    recipientUserId: string;
    channels: string[];
    title: string;
    body: string;
    category?: string;
    linkUrl?: string;
  }) {
    return this.request<NotificationDto[]>('/notifications/dispatch', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listAnnouncements(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<AnnouncementDto[]>(`/notifications/announcements${qs}`);
  }

  createAnnouncement(payload: {
    institutionId?: string;
    audience: string;
    title: string;
    body: string;
    isPinned?: boolean;
    notifyAudience?: boolean;
  }) {
    return this.request<AnnouncementDto>('/notifications/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Parent Portal
  getParentLinkedStudents() {
    return this.request<
      {
        studentId: string;
        admissionNumber: string;
        firstName: string;
        lastName: string;
        institutionName: string;
        relationship: string;
        isPrimary: boolean;
      }[]
    >('/portals/parent/students');
  }

  getParentStudentOverview(studentId: string) {
    return this.request<ParentStudentOverviewDto>(`/portals/parent/students/${studentId}/overview`);
  }

  async downloadParentReportCardPdf(studentId: string, reportCardId: string): Promise<Blob> {
    const headers = new Headers();
    const token = this.config.getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const tenantId = this.config.getTenantId();
    if (tenantId) headers.set('X-Tenant-Id', tenantId);
    const res = await fetch(
      `${this.config.baseUrl}/portals/parent/students/${studentId}/report-cards/${reportCardId}/pdf`,
      { headers },
    );
    if (!res.ok) throw new ApiError(res.status, `Failed to download report card PDF (${res.status})`);
    return res.blob();
  }

  async downloadParentReceiptPdf(studentId: string, paymentId: string): Promise<Blob> {
    const headers = new Headers();
    const token = this.config.getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const tenantId = this.config.getTenantId();
    if (tenantId) headers.set('X-Tenant-Id', tenantId);
    const res = await fetch(
      `${this.config.baseUrl}/portals/parent/students/${studentId}/payments/${paymentId}/receipt/pdf`,
      { headers },
    );
    if (!res.ok) throw new ApiError(res.status, `Failed to download receipt PDF (${res.status})`);
    return res.blob();
  }

  listParentMessages() {
    return this.request<PortalMessageDto[]>('/portals/parent/messages');
  }

  sendParentMessage(payload: { studentId?: string; subject: string; body: string }) {
    return this.request<PortalMessageDto>('/portals/parent/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Teacher Portal
  getTeacherPortalOverview() {
    return this.request<TeacherPortalOverviewDto>('/portals/teacher/overview');
  }

  // Student Portal
  getStudentPortalOverview() {
    return this.request<StudentPortalOverviewDto>('/portals/student/overview');
  }

  async downloadStudentReportCardPdf(reportCardId: string): Promise<Blob> {
    const headers = new Headers();
    const token = this.config.getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const tenantId = this.config.getTenantId();
    if (tenantId) headers.set('X-Tenant-Id', tenantId);
    const res = await fetch(
      `${this.config.baseUrl}/portals/student/report-cards/${reportCardId}/pdf`,
      { headers },
    );
    if (!res.ok) throw new ApiError(res.status, `Failed to download report card PDF (${res.status})`);
    return res.blob();
  }

  // =========================================================================
  // PHASE 6 — MOBILE PUSH TOKENS & OFFLINE SYNCHRONISATION
  // =========================================================================

  registerMobilePushToken(payload: {
    deviceId: string;
    platform: 'IOS' | 'ANDROID' | 'WEB';
    expoPushToken: string;
    institutionId?: string;
    appVersion?: string;
  }) {
    return this.request<MobileDeviceTokenDto>('/mobile-sync/push-tokens', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listMobilePushTokens() {
    return this.request<MobileDeviceTokenDto[]>('/mobile-sync/push-tokens');
  }

  unregisterMobilePushToken(deviceId: string) {
    return this.request<{ deactivated: boolean }>(
      `/mobile-sync/push-tokens/${encodeURIComponent(deviceId)}`,
      {
        method: 'DELETE',
      },
    );
  }

  getMobileBootstrap(params?: { deviceId?: string; appVersion?: string }) {
    const q = new URLSearchParams();
    if (params?.deviceId) q.set('deviceId', params.deviceId);
    if (params?.appVersion) q.set('appVersion', params.appVersion);
    const qs = q.toString();
    return this.request<MobileSyncBootstrapDto>(`/mobile-sync/bootstrap${qs ? `?${qs}` : ''}`);
  }

  pushMobileMutations(payload: {
    deviceId: string;
    appVersion?: string;
    mutations: MobileSyncPushMutationInput[];
  }) {
    return this.request<MobileSyncPushResponse>('/mobile-sync/push', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // =========================================================================
  // PHASE 7 — SAAS SUBSCRIPTIONS, USAGE LIMITS, INTEGRATIONS & DOCUMENTS
  // =========================================================================

  listPlans() {
    return this.request<PlanDto[]>('/subscriptions/plans');
  }

  listSubscriptions() {
    return this.request<SubscriptionDto[]>('/subscriptions');
  }

  getTenantUsageQuota(tenantId?: string) {
    const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
    return this.request<TenantUsageQuotaDto>(`/subscriptions/usage${qs}`);
  }

  assignTenantPlan(payload: { tenantId: string; planCode: string; status?: string }) {
    return this.request<SubscriptionDto>('/subscriptions/assign', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listIntegrations(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<IntegrationConfigDto[]>(`/integrations${qs}`);
  }

  upsertIntegration(payload: {
    institutionId?: string;
    category: 'PAYMENT' | 'SMS' | 'EMAIL' | 'STORAGE';
    provider: string;
    displayName: string;
    environment: 'SANDBOX' | 'PRODUCTION';
    isEnabled: boolean;
    config?: Record<string, unknown>;
    webhookSecret?: string;
  }) {
    return this.request<IntegrationConfigDto>('/integrations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listDocuments(params?: { institutionId?: string; ownerType?: string }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.ownerType) q.set('ownerType', params.ownerType);
    const qs = q.toString();
    return this.request<DocumentDto[]>(`/documents${qs ? `?${qs}` : ''}`);
  }

  registerDocument(payload: {
    institutionId?: string;
    ownerType: 'STUDENT' | 'ADMISSION' | 'INSTITUTION' | 'STAFF' | 'FINANCE';
    ownerId?: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    contentBase64?: string;
    isConfidential?: boolean;
  }) {
    return this.request<DocumentDto>('/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getDocumentSignedUrl(id: string) {
    return this.request<{
      documentId: string;
      fileName: string;
      mimeType: string;
      expiresAt: string;
      downloadUrl: string;
    }>(`/documents/${id}/signed-url`);
  }

  // =========================================================================
  // ADMISSIONS, REGISTRATION, ENROLMENT, COURSES, TRANSFERS & REPORTS
  // =========================================================================

  getAdmission(id: string) {
    return this.request<
      AdmissionApplicationDto & {
        reviews?: AdmissionReviewDto[];
        offers?: AdmissionOfferDto[];
        history?: LifecycleStatusHistoryDto[];
        registrations?: StudentRegistrationDto[];
        formVersion?: AdmissionFormVersionDto | null;
      }
    >(`/admissions/${id}`);
  }

  listAdmissionFormVersions(params?: { institutionId?: string; educationLevelCode?: string }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.educationLevelCode) q.set('educationLevelCode', params.educationLevelCode);
    const qs = q.toString();
    return this.request<AdmissionFormVersionDto[]>(`/admissions/form-versions${qs ? `?${qs}` : ''}`);
  }

  createAdmissionFormVersion(payload: Record<string, unknown>) {
    return this.request<AdmissionFormVersionDto>('/admissions/form-versions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  publishAdmissionFormVersion(id: string) {
    return this.request<AdmissionFormVersionDto>(`/admissions/form-versions/${id}/publish`, {
      method: 'POST',
    });
  }

  addAdmissionReview(applicationId: string, payload: Record<string, unknown>) {
    return this.request<AdmissionReviewDto>(`/admissions/${applicationId}/reviews`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  decideAdmission(applicationId: string, payload: { status: string; reviewNotes?: string; admissionFeePaid?: boolean; deferredUntil?: string }) {
    return this.request<AdmissionApplicationDto>(`/admissions/${applicationId}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  issueAdmissionOffer(applicationId: string, payload: Record<string, unknown>) {
    return this.request<AdmissionOfferDto>(`/admissions/${applicationId}/offers`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  respondAdmissionOffer(
    applicationId: string,
    offerId: string,
    payload: { response: 'ACCEPT' | 'DECLINE' | 'DEFER'; reason?: string; deferUntilDate?: string },
  ) {
    return this.request<{ offer: AdmissionOfferDto; registration: StudentRegistrationDto | null }>(
      `/admissions/${applicationId}/offers/${offerId}/respond`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  }

  // Registration Configurations & Student Numbering
  listRegistrationConfigs(params?: { institutionId?: string; educationLevelCode?: string }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.educationLevelCode) q.set('educationLevelCode', params.educationLevelCode);
    const qs = q.toString();
    return this.request<RegistrationConfigurationDto[]>(`/registration-configs${qs ? `?${qs}` : ''}`);
  }

  createRegistrationConfig(payload: Record<string, unknown>) {
    return this.request<RegistrationConfigurationDto>('/registration-configs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  publishRegistrationConfig(id: string) {
    return this.request<RegistrationConfigurationDto>(`/registration-configs/${id}/publish`, {
      method: 'POST',
    });
  }

  getStudentNumberingConfig(institutionId: string) {
    return this.request<{
      institutionId: string;
      institutionCode: string;
      format: string;
      padding: number;
      preview: string;
    }>(`/institutions/${institutionId}/student-numbering-config`);
  }

  updateStudentNumberingConfig(institutionId: string, payload: { format: string; padding?: number }) {
    return this.request<{
      institutionId: string;
      institutionCode: string;
      format: string;
      padding: number;
      preview: string;
    }>(`/institutions/${institutionId}/student-numbering-config`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  // Student Registrations
  listRegistrations(params?: {
    institutionId?: string;
    status?: string;
    registrationType?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.status) q.set('status', params.status);
    if (params?.registrationType) q.set('registrationType', params.registrationType);
    if (params?.search) q.set('search', params.search);
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return this.request<PaginatedResponse<StudentRegistrationDto>>(
      `/registrations${qs ? `?${qs}` : ''}`,
    );
  }

  getRegistration(id: string) {
    return this.request<StudentRegistrationDto>(`/registrations/${id}`);
  }

  initiateRegistration(payload: Record<string, unknown>) {
    return this.request<StudentRegistrationDto>('/registrations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  initiateReturningRegistration(payload: Record<string, unknown>) {
    return this.request<{
      registration: StudentRegistrationDto;
      outstandingInvoices: Array<{ id: string; invoiceNumber: string; balance: string; currency: string }>;
      outstandingBalance: string;
    }>('/registrations/returning', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  saveRegistrationDraft(id: string, payload: Record<string, unknown>) {
    return this.request<StudentRegistrationDto>(`/registrations/${id}/draft`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  assessRegistrationFees(id: string, payload: Record<string, unknown>) {
    return this.request<{ registration: StudentRegistrationDto; invoice: InvoiceDto | null }>(
      `/registrations/${id}/assess-fees`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  }

  overrideRegistrationFee(id: string, reason: string) {
    return this.request<StudentRegistrationDto>(`/registrations/${id}/fee-override`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  submitRegistration(id: string) {
    return this.request<StudentRegistrationDto>(`/registrations/${id}/submit`, {
      method: 'POST',
    });
  }

  approveRegistration(id: string, payload?: { reason?: string; customStudentNumber?: string }) {
    return this.request<StudentRegistrationDto>(`/registrations/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
  }

  cancelRegistration(id: string, reason: string) {
    return this.request<StudentRegistrationDto>(`/registrations/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  // Enrolments & Tertiary Course Registration
  listEnrollments(params?: {
    institutionId?: string;
    academicYearId?: string;
    termId?: string;
    studentId?: string;
    status?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.academicYearId) q.set('academicYearId', params.academicYearId);
    if (params?.termId) q.set('termId', params.termId);
    if (params?.studentId) q.set('studentId', params.studentId);
    if (params?.status) q.set('status', params.status);
    const qs = q.toString();
    return this.request<Array<EnrollmentDto & { courseRegistrations?: StudentCourseRegistrationDto[] }>>(
      `/enrollments${qs ? `?${qs}` : ''}`,
    );
  }

  createAcademicEnrollment(payload: Record<string, unknown>) {
    return this.request<EnrollmentDto>('/enrollments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateEnrollmentStatus(id: string, payload: { status: string; reason?: string }) {
    return this.request<EnrollmentDto>(`/enrollments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  listCourseOfferings(params?: { institutionId?: string; academicYearId?: string; termId?: string }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.academicYearId) q.set('academicYearId', params.academicYearId);
    if (params?.termId) q.set('termId', params.termId);
    const qs = q.toString();
    return this.request<CourseOfferingDto[]>(`/course-offerings${qs ? `?${qs}` : ''}`);
  }

  createCourseOffering(payload: Record<string, unknown>) {
    return this.request<CourseOfferingDto>('/course-offerings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  registerCourse(enrollmentId: string, payload: { courseOfferingId: string; status?: string; exemptionReason?: string }) {
    return this.request<StudentCourseRegistrationDto>(
      `/enrollments/${enrollmentId}/course-registrations`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  }

  dropCourse(enrollmentId: string, regId: string) {
    return this.request<StudentCourseRegistrationDto>(
      `/enrollments/${enrollmentId}/course-registrations/${regId}`,
      { method: 'DELETE' },
    );
  }

  // Transfers
  listTransfers(params?: { institutionId?: string; studentId?: string }) {
    const q = new URLSearchParams();
    if (params?.institutionId) q.set('institutionId', params.institutionId);
    if (params?.studentId) q.set('studentId', params.studentId);
    const qs = q.toString();
    return this.request<StudentTransferRecordDto[]>(`/transfers${qs ? `?${qs}` : ''}`);
  }

  createStudentTransfer(studentId: string, payload: Record<string, unknown>) {
    return this.request<StudentTransferRecordDto>(`/students/${studentId}/transfers`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  approveStudentTransfer(studentId: string, transferId: string, payload?: { approve?: boolean; notes?: string }) {
    return this.request<StudentTransferRecordDto>(
      `/students/${studentId}/transfers/${transferId}/approve`,
      { method: 'POST', body: JSON.stringify(payload ?? { approve: true }) },
    );
  }

  // Reports
  getAdmissionsRegistrationReport(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<AdmissionsRegistrationReportDto>(
      `/reports/admissions-registration${qs}`,
    );
  }

  getInstitutionDashboard(institutionId?: string) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return this.request<InstitutionDashboardStats>(`/tenants/dashboard/institution${qs}`);
  }

  switchContext(payload: { tenantId: string; institutionId?: string | null; campusId?: string | null }) {
    return this.request<{
      tenantId: string;
      institutionId: string | null;
      campusId: string | null;
      membershipId: string | null;
      roles: Array<{ id: string; code: string; name: string; scope: string }>;
      permissions: string[];
    }>('/auth/switch-context', {
      method: 'POST',
      body: JSON.stringify({
        tenantId: payload.tenantId,
        institutionId: payload.institutionId ?? undefined,
        campusId: payload.campusId ?? undefined,
      }),
    });
  }

  async downloadAdmissionsReportCsv(institutionId?: string): Promise<Blob> {
    const headers = new Headers();
    const token = this.config.getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const tenantId = this.config.getTenantId();
    if (tenantId) headers.set('X-Tenant-Id', tenantId);
    const qs = institutionId
      ? `?institutionId=${encodeURIComponent(institutionId)}&format=csv`
      : '?format=csv';
    const res = await fetch(`${this.config.baseUrl}/reports/admissions-registration${qs}`, {
      headers,
    });
    if (!res.ok) throw new ApiError(res.status, 'Failed to export admissions CSV report');
    return res.blob();
  }
}
