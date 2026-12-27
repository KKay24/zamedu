const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';

async function libraryFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('zamedu_access_token');
  const tenantId = localStorage.getItem('zamedu_tenant_id');
  const institutionId = localStorage.getItem('zamedu_institution_id');

  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (tenantId) headers.set('x-tenant-id', tenantId);
  if (institutionId) headers.set('x-institution-id', institutionId);

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (Array.isArray(body?.message)) {
        message = body.message.join(', ');
      } else if (body?.message) {
        message = String(body.message);
      }
    } catch {
      // Keep fallback message
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export interface LibrarySettings {
  id: string;
  name: string;
  description: string | null;
  isEnabled: boolean;
  storageQuotaBytes: number;
  storageUsedBytes: number;
  maxFileSizeBytes: number;
  borrowingEnabled: boolean;
  defaultLoanDays: number;
  maxActiveLoans: number;
  maxRenewals: number;
  allowParentAccess: boolean;
  allowTeacherUploads: boolean;
  requireApproval: boolean;
  maxConcurrentDefault: number | null;
}

export interface LibraryFileItem {
  id: string;
  fileName: string;
  mimeType: string;
  fileExtension: string;
  sizeBytes: number;
  sha256Checksum?: string;
  status: string;
  scanStatus: string;
  scanDetail?: string | null;
  isPrimary: boolean;
  isCover: boolean;
  durationSeconds?: number | null;
  pageCount?: number | null;
}

export interface LibraryLicence {
  id: string;
  copyrightOwner: string;
  licenceType: string;
  source: string | null;
  permissionReference: string | null;
  attribution: string | null;
  allowOnlineRead: boolean;
  allowDownload: boolean;
  maxConcurrentReaders: number | null;
  expiresAt: string | null;
  isActive: boolean;
}

export interface LibraryResourceItem {
  id: string;
  resourceType: string;
  format: string;
  status: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  isbn: string | null;
  edition: string | null;
  language: string;
  publicationYear: number | null;
  authorText: string | null;
  author?: { id: string; name: string } | null;
  publisher?: { id: string; name: string } | null;
  subject?: { id: string; name: string; code: string } | null;
  educationLevel?: { id: string; name: string; code: string } | null;
  gradeLevel?: { id: string; name: string; code: string } | null;
  program?: { id: string; name: string; code: string } | null;
  examBoard: string | null;
  examYear: number | null;
  paperNumber: string | null;
  qualification: string | null;
  accessMode: string;
  allowDownload: boolean;
  isFeatured: boolean;
  copyrightSuspended: boolean;
  rejectionReason: string | null;
  viewCount: number;
  downloadCount: number;
  publishedAt: string | null;
  createdAt: string;
  files?: LibraryFileItem[];
  licence?: LibraryLicence | null;
  categoryLinks?: { category: { id: string; name: string } }[];
  tagLinks?: { tag: string }[];
  _count?: { loans: number; reservations: number };
}

export interface ReadingProgressItem {
  id: string;
  resourceId: string;
  progressPercent: number;
  lastPosition: string | null;
  totalReadingSec: number;
  lastReadAt: string;
  completedAt: string | null;
  resource?: LibraryResourceItem;
}

export interface BookmarkItem {
  id: string;
  resourceId: string;
  label: string;
  position: string;
  note: string | null;
  createdAt: string;
  resource?: { id: string; title: string; format: string; resourceType: string };
}

export interface DigitalLoanItem {
  id: string;
  resourceId: string;
  status: string;
  borrowedAt: string;
  dueAt: string;
  returnedAt: string | null;
  renewCount: number;
  resource?: { id: string; title: string; format: string; resourceType?: string };
  borrower?: { id: string; firstName: string; lastName: string; email: string };
}

export interface ReservationItem {
  id: string;
  resourceId: string;
  status: string;
  queuePosition: number;
  createdAt: string;
  resource?: { id: string; title: string; format: string };
  user?: { id: string; firstName: string; lastName: string; email: string };
}

export interface LibraryTaxonomy {
  categories: { id: string; name: string; slug: string; description: string | null }[];
  authors: { id: string; name: string }[];
  publishers: { id: string; name: string }[];
  subjects: { id: string; name: string; code: string }[];
  educationLevels: { id: string; name: string; code: string }[];
  gradeLevels: { id: string; name: string; code: string }[];
  classGroups: { id: string; name: string; code: string }[];
  programs: { id: string; name: string; code: string }[];
}

export interface LibraryCollectionItem {
  id: string;
  title: string;
  description: string | null;
  isFeatured: boolean;
  isPublished: boolean;
  items?: { resource: LibraryResourceItem }[];
  _count?: { items: number };
}

export interface ReadingListItem {
  id: string;
  title: string;
  description: string | null;
  isPublished: boolean;
  items: { resource: LibraryResourceItem; notes: string | null; isRequired: boolean }[];
  assignments: {
    id: string;
    dueDate: string | null;
    classGroup?: { id: string; name: string } | null;
    gradeLevel?: { id: string; name: string } | null;
    subject?: { id: string; name: string } | null;
    program?: { id: string; name: string } | null;
  }[];
}

export interface CopyrightComplaintItem {
  id: string;
  resourceId: string;
  complainantName: string;
  complainantEmail: string;
  reason: string;
  evidenceRef: string | null;
  status: string;
  resolutionNote: string | null;
  createdAt: string;
  resource?: { id: string; title: string; status: string; copyrightSuspended: boolean };
}

export const libraryApi = {
  getDashboard: () =>
    libraryFetch<{
      library: LibrarySettings;
      stats: {
        totalPublished: number;
        pendingApproval: number;
        suspendedCount: number;
        activeLoans: number;
        openComplaints: number;
      };
      featured: LibraryResourceItem[];
      recent: LibraryResourceItem[];
      continueReading: ReadingProgressItem[];
      collections: LibraryCollectionItem[];
    }>('/library/dashboard'),

  getSettings: () => libraryFetch<LibrarySettings>('/library/settings'),
  updateSettings: (payload: Partial<LibrarySettings>) =>
    libraryFetch<LibrarySettings>('/library/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getTaxonomy: () => libraryFetch<LibraryTaxonomy>('/library/taxonomy'),
  createCategory: (payload: { name: string; description?: string }) =>
    libraryFetch('/library/categories', { method: 'POST', body: JSON.stringify(payload) }),
  createAuthor: (payload: { name: string; biography?: string }) =>
    libraryFetch('/library/authors', { method: 'POST', body: JSON.stringify(payload) }),
  createPublisher: (payload: { name: string; country?: string; website?: string }) =>
    libraryFetch('/library/publishers', { method: 'POST', body: JSON.stringify(payload) }),

  listResources: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return libraryFetch<{
      data: LibraryResourceItem[];
      meta: { total: number; page: number; limit: number; totalPages: number };
    }>(`/library/resources${suffix}`);
  },

  getResourceDetail: (id: string) =>
    libraryFetch<{
      resource: LibraryResourceItem;
      progress: ReadingProgressItem | null;
      bookmarks: BookmarkItem[];
      activeLoan: DigitalLoanItem | null;
      activeLoansCount: number;
    }>(`/library/resources/${id}`),

  createResource: (payload: Record<string, unknown>) =>
    libraryFetch<LibraryResourceItem>('/library/resources', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  uploadFile: (
    resourceId: string,
    payload: { fileName: string; mimeType: string; contentBase64: string; isCover?: boolean },
  ) =>
    libraryFetch<LibraryFileItem>(`/library/resources/${resourceId}/files`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reviewAction: (
    id: string,
    action: 'submit' | 'approve' | 'reject' | 'publish' | 'archive' | 'suspend',
    reason?: string,
  ) =>
    libraryFetch<LibraryResourceItem>(`/library/resources/${id}/${action}`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getStreamUrl: (resourceId: string, fileId: string) =>
    libraryFetch<{ url: string; fileName: string; mimeType: string; expiresAt: string }>(
      `/library/resources/${resourceId}/files/${fileId}/stream-url`,
    ),

  getDownloadUrl: (resourceId: string, fileId: string) =>
    libraryFetch<{ url: string; fileName: string; mimeType: string; expiresAt: string }>(
      `/library/resources/${resourceId}/files/${fileId}/download-url`,
    ),

  saveProgress: (
    resourceId: string,
    payload: { progressPercent: number; lastPosition?: string; addedSeconds?: number },
  ) =>
    libraryFetch<ReadingProgressItem>(`/library/resources/${resourceId}/progress`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  addBookmark: (
    resourceId: string,
    payload: { label: string; position: string; note?: string },
  ) =>
    libraryFetch<BookmarkItem>(`/library/resources/${resourceId}/bookmarks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteBookmark: (bookmarkId: string) =>
    libraryFetch(`/library/bookmarks/${bookmarkId}`, { method: 'DELETE' }),

  getBookshelf: () =>
    libraryFetch<{
      progress: ReadingProgressItem[];
      bookmarks: BookmarkItem[];
      loans: DigitalLoanItem[];
      reservations: ReservationItem[];
      downloads: { id: string; createdAt: string; resource: { id: string; title: string; format: string } }[];
    }>('/library/bookshelf'),

  borrowResource: (resourceId: string) =>
    libraryFetch<DigitalLoanItem>(`/library/resources/${resourceId}/borrow`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  renewLoan: (loanId: string) =>
    libraryFetch<DigitalLoanItem>(`/library/loans/${loanId}/renew`, { method: 'POST' }),

  returnLoan: (loanId: string) =>
    libraryFetch<DigitalLoanItem>(`/library/loans/${loanId}/return`, { method: 'POST' }),

  reserveResource: (resourceId: string) =>
    libraryFetch<ReservationItem>(`/library/resources/${resourceId}/reserve`, { method: 'POST' }),

  listCirculation: () =>
    libraryFetch<{ loans: DigitalLoanItem[]; reservations: ReservationItem[] }>('/library/circulation'),

  listCollections: () => libraryFetch<LibraryCollectionItem[]>('/library/collections'),
  createCollection: (payload: {
    title: string;
    description?: string;
    isFeatured?: boolean;
    resourceIds?: string[];
  }) =>
    libraryFetch<LibraryCollectionItem>('/library/collections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listReadingLists: () => libraryFetch<ReadingListItem[]>('/library/reading-lists'),
  createReadingList: (payload: { title: string; description?: string; resourceIds?: string[] }) =>
    libraryFetch<ReadingListItem>('/library/reading-lists', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  assignReadingList: (
    listId: string,
    payload: {
      classGroupId?: string;
      gradeLevelId?: string;
      subjectId?: string;
      programId?: string;
      dueDate?: string;
    },
  ) =>
    libraryFetch(`/library/reading-lists/${listId}/assign`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  fileComplaint: (
    resourceId: string,
    payload: {
      complainantName: string;
      complainantEmail: string;
      reason: string;
      evidenceRef?: string;
      suspendImmediately?: boolean;
    },
  ) =>
    libraryFetch<CopyrightComplaintItem>(`/library/resources/${resourceId}/complaints`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listComplaints: () => libraryFetch<CopyrightComplaintItem[]>('/library/complaints'),
  resolveComplaint: (
    complaintId: string,
    payload: { status: string; resolutionNote?: string; unsuspendResource?: boolean },
  ) =>
    libraryFetch<CopyrightComplaintItem>(`/library/complaints/${complaintId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getChildrenOverview: () =>
    libraryFetch<
      {
        student: {
          id: string;
          firstName: string;
          lastName: string;
          admissionNumber: string;
          enrollments: {
            classGroup?: { name: string } | null;
            gradeLevel?: { name: string } | null;
          }[];
        };
        progress: ReadingProgressItem[];
      }[]
    >('/library/children-overview'),

  getAnalytics: () =>
    libraryFetch<{
      storage: { usedBytes: number; quotaBytes: number; percentUsed: number };
      totals: {
        resources: number;
        activeReaders30d: number;
        totalViews: number;
        totalDownloads: number;
        activeLoans: number;
        quarantinedFiles: number;
      };
      byStatus: { status: string; count: number }[];
      byFormat: { format: string; count: number }[];
      topResources: {
        id: string;
        title: string;
        resourceType: string;
        format: string;
        viewCount: number;
        downloadCount: number;
        subject?: { name: string } | null;
      }[];
      expiringLicences: {
        id: string;
        expiresAt: string | null;
        resource: { id: string; title: string };
      }[];
      quarantinedFiles: {
        id: string;
        fileName: string;
        scanStatus: string;
        scanDetail: string | null;
        createdAt: string;
      }[];
    }>('/library/analytics'),
};

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
