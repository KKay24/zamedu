import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Bookmark,
  BookOpen,
  CheckCircle2,
  FileUp,
  Headphones,
  Layers,
  Library as LibraryIcon,
  ListChecks,
  Search,
  Settings2,
  ShieldAlert,
  Users,
  Video,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PERMISSIONS, SYSTEM_ROLE_CODES } from '@zamedu/types';
import { useAuth } from '@/lib/auth-context';
import { buildUserAccessProfile } from '@/lib/navigation-access';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Input,
  LoadingState,
  Select,
} from '@/components/ui/primitives';
import {
  formatBytes,
  libraryApi,
  type LibraryResourceItem,
} from './library-api';
import { LibraryReaderModal } from './LibraryReaderModal';

type TabKey =
  | 'dashboard'
  | 'browse'
  | 'bookshelf'
  | 'lists'
  | 'children'
  | 'upload'
  | 'approvals'
  | 'circulation'
  | 'analytics'
  | 'settings';

const RESOURCE_TYPES = [
  'BOOK',
  'TEXTBOOK',
  'PAST_PAPER',
  'NOTES',
  'LEARNING_MATERIAL',
  'AUDIOBOOK',
  'VIDEO',
  'JOURNAL',
  'REFERENCE',
];

const FORMAT_OPTIONS = ['PDF', 'EPUB', 'AUDIO', 'VIDEO', 'DOCX', 'SLIDES', 'OTHER'];

const LICENCE_TYPES = [
  'INSTITUTION_OWNED',
  'PUBLIC_DOMAIN',
  'CREATIVE_COMMONS',
  'SUBSCRIPTION',
  'PUBLISHER_LICENCE',
  'OPEN_EDUCATIONAL',
  'FAIR_USE_EDUCATIONAL',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function ResourceFormatIcon({ format }: { format: string }) {
  if (format === 'AUDIO') return <Headphones className="h-4 w-4 text-[#0D9488]" />;
  if (format === 'VIDEO') return <Video className="h-4 w-4 text-blue-600" />;
  return <BookOpen className="h-4 w-4 text-[#173B65]" />;
}

export function LibraryPage() {
  const { user, activeTenantId, activeInstitutionId } = useAuth();
  const queryClient = useQueryClient();
  const access = buildUserAccessProfile(user, activeTenantId, activeInstitutionId);

  const canUpload = access.hasAnyPermission(PERMISSIONS.LIBRARY_RESOURCE_UPLOAD);
  const canApprove = access.hasAnyPermission(PERMISSIONS.LIBRARY_RESOURCE_APPROVE);
  const canManageLicence = access.hasAnyPermission(PERMISSIONS.LIBRARY_RESOURCE_MANAGE_LICENCE);
  const canManageLoans = access.hasAnyPermission(PERMISSIONS.LIBRARY_LOAN_MANAGE);
  const canManageCollections = access.hasAnyPermission(PERMISSIONS.LIBRARY_COLLECTION_MANAGE);
  const canCreateReadingList = access.hasAnyPermission(PERMISSIONS.LIBRARY_READING_LIST_CREATE);
  const canAssignReadingList = access.hasAnyPermission(PERMISSIONS.LIBRARY_READING_LIST_ASSIGN);
  const canViewAnalytics = access.hasAnyPermission(PERMISSIONS.LIBRARY_ANALYTICS_VIEW);
  const canManageSettings = access.hasAnyPermission(PERMISSIONS.LIBRARY_SETTINGS_MANAGE);
  const canDownload = access.hasAnyPermission(PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD);
  const isParent = access.hasAnyRole(SYSTEM_ROLE_CODES.PARENT, SYSTEM_ROLE_CODES.GUARDIAN);

  const [tab, setTab] = useState<TabKey>('dashboard');
  const [readerResourceId, setReaderResourceId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; msg: string } | null>(null);

  // Browse filters
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterFormat, setFilterFormat] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterCategory, setFilterCategory] = useState('');

  // Upload wizard state
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [resourceType, setResourceType] = useState('TEXTBOOK');
  const [format, setFormat] = useState('PDF');
  const [authorText, setAuthorText] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [educationLevelId, setEducationLevelId] = useState('');
  const [gradeLevelId, setGradeLevelId] = useState('');
  const [programId, setProgramId] = useState('');
  const [examBoard, setExamBoard] = useState('');
  const [examYear, setExamYear] = useState('');
  const [paperNumber, setPaperNumber] = useState('');
  const [qualification, setQualification] = useState('');
  const [allowDownload, setAllowDownload] = useState(false);
  const [accessMode, setAccessMode] = useState('ONLINE_ONLY');
  const [isFeatured, setIsFeatured] = useState(false);
  const [copyrightOwner, setCopyrightOwner] = useState('');
  const [licenceType, setLicenceType] = useState('INSTITUTION_OWNED');
  const [licenceExpiresAt, setLicenceExpiresAt] = useState('');
  const [permissionReference, setPermissionReference] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Collections & reading lists
  const [newColTitle, setNewColTitle] = useState('');
  const [newListTitle, setNewListTitle] = useState('');
  const [newListDesc, setNewListDesc] = useState('');
  const [assignListId, setAssignListId] = useState('');
  const [assignClassId, setAssignClassId] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');

  const dashboardQ = useQuery({
    queryKey: ['library', 'dashboard', activeTenantId, activeInstitutionId],
    queryFn: libraryApi.getDashboard,
  });

  const taxonomyQ = useQuery({
    queryKey: ['library', 'taxonomy', activeTenantId, activeInstitutionId],
    queryFn: libraryApi.getTaxonomy,
  });

  const browseQ = useQuery({
    queryKey: [
      'library',
      'resources',
      activeTenantId,
      activeInstitutionId,
      search,
      filterType,
      filterFormat,
      filterSubject,
      filterCategory,
      tab,
    ],
    queryFn: () =>
      libraryApi.listResources({
        search: search || undefined,
        resourceType: filterType || undefined,
        format: filterFormat || undefined,
        subjectId: filterSubject || undefined,
        categoryId: filterCategory || undefined,
        status: tab === 'approvals' ? 'PENDING_APPROVAL' : undefined,
        limit: 40,
      }),
    enabled: tab === 'browse' || tab === 'approvals',
  });

  const bookshelfQ = useQuery({
    queryKey: ['library', 'bookshelf', activeTenantId, activeInstitutionId],
    queryFn: libraryApi.getBookshelf,
    enabled: tab === 'bookshelf',
  });

  const collectionsQ = useQuery({
    queryKey: ['library', 'collections', activeTenantId, activeInstitutionId],
    queryFn: libraryApi.listCollections,
    enabled: tab === 'lists',
  });

  const readingListsQ = useQuery({
    queryKey: ['library', 'reading-lists', activeTenantId, activeInstitutionId],
    queryFn: libraryApi.listReadingLists,
    enabled: tab === 'lists',
  });

  const childrenQ = useQuery({
    queryKey: ['library', 'children', activeTenantId, activeInstitutionId],
    queryFn: libraryApi.getChildrenOverview,
    enabled: tab === 'children' && isParent,
  });

  const complaintsQ = useQuery({
    queryKey: ['library', 'complaints', activeTenantId, activeInstitutionId],
    queryFn: libraryApi.listComplaints,
    enabled: tab === 'approvals' && canManageLicence,
  });

  const circulationQ = useQuery({
    queryKey: ['library', 'circulation', activeTenantId, activeInstitutionId],
    queryFn: libraryApi.listCirculation,
    enabled: tab === 'circulation' && canManageLoans,
  });

  const analyticsQ = useQuery({
    queryKey: ['library', 'analytics', activeTenantId, activeInstitutionId],
    queryFn: libraryApi.getAnalytics,
    enabled: tab === 'analytics' && canViewAnalytics,
  });

  const settingsQ = useQuery({
    queryKey: ['library', 'settings', activeTenantId, activeInstitutionId],
    queryFn: libraryApi.getSettings,
    enabled: tab === 'settings' && canManageSettings,
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['library'] });
  };

  async function handleCreateResource(e: React.FormEvent, submitForApproval: boolean) {
    e.preventDefault();
    setFeedback(null);
    setUploading(true);
    try {
      const created = await libraryApi.createResource({
        title,
        subtitle: subtitle || undefined,
        description: description || undefined,
        resourceType,
        format,
        authorText: authorText || undefined,
        subjectId: subjectId || undefined,
        educationLevelId: educationLevelId || undefined,
        gradeLevelId: gradeLevelId || undefined,
        programId: programId || undefined,
        examBoard: resourceType === 'PAST_PAPER' ? examBoard || undefined : undefined,
        examYear: resourceType === 'PAST_PAPER' && examYear ? Number(examYear) : undefined,
        paperNumber: resourceType === 'PAST_PAPER' ? paperNumber || undefined : undefined,
        qualification: resourceType === 'PAST_PAPER' ? qualification || undefined : undefined,
        accessMode,
        allowDownload,
        isFeatured,
        tags: tagsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        submitForApproval,
        licence: copyrightOwner.trim()
          ? {
              copyrightOwner: copyrightOwner.trim(),
              licenceType,
              permissionReference: permissionReference || undefined,
              allowOnlineRead: true,
              allowDownload,
              expiresAt: licenceExpiresAt ? new Date(licenceExpiresAt).toISOString() : undefined,
            }
          : undefined,
      });

      let fileNote = '';
      if (selectedFile) {
        const b64 = await fileToBase64(selectedFile);
        const uploaded = await libraryApi.uploadFile(created.id, {
          fileName: selectedFile.name,
          mimeType: selectedFile.type || 'application/octet-stream',
          contentBase64: b64,
        });
        fileNote =
          uploaded.status === 'QUARANTINED'
            ? ` (File quarantined: ${uploaded.scanDetail})`
            : ` (File scanned CLEAN and stored privately.)`;
      }

      setFeedback({
        kind: 'success',
        msg: `"${created.title}" created with status ${created.status}.${fileNote}`,
      });
      setTitle('');
      setSubtitle('');
      setDescription('');
      setAuthorText('');
      setExamBoard('');
      setExamYear('');
      setPaperNumber('');
      setQualification('');
      setTagsInput('');
      setSelectedFile(null);
      setCopyrightOwner('');
      invalidateAll();
    } catch (err) {
      setFeedback({
        kind: 'error',
        msg: err instanceof Error ? err.message : 'Unable to save resource.',
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleReview(
    id: string,
    action: 'approve' | 'reject' | 'publish' | 'archive' | 'suspend',
  ) {
    setFeedback(null);
    try {
      await libraryApi.reviewAction(id, action);
      setFeedback({ kind: 'success', msg: `Resource updated (${action}).` });
      invalidateAll();
    } catch (err) {
      setFeedback({ kind: 'error', msg: err instanceof Error ? err.message : 'Action failed.' });
    }
  }

  async function handleToggleSetting(key: string, value: boolean | number) {
    try {
      await libraryApi.updateSettings({ [key]: value });
      setFeedback({ kind: 'success', msg: 'Library settings updated.' });
      invalidateAll();
    } catch (err) {
      setFeedback({ kind: 'error', msg: err instanceof Error ? err.message : 'Update failed.' });
    }
  }

  const tabs: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }>; show: boolean }[] = [
    { key: 'dashboard', label: 'Overview', icon: LibraryIcon, show: true },
    { key: 'browse', label: 'Browse & Search', icon: Search, show: true },
    { key: 'bookshelf', label: 'My Bookshelf', icon: Bookmark, show: true },
    { key: 'lists', label: 'Collections & Lists', icon: ListChecks, show: true },
    { key: 'children', label: "Children's Library", icon: Users, show: isParent },
    { key: 'upload', label: 'Add Resource', icon: FileUp, show: canUpload },
    { key: 'approvals', label: 'Approvals & Copyright', icon: ShieldAlert, show: canApprove || canManageLicence },
    { key: 'circulation', label: 'Circulation', icon: Layers, show: canManageLoans },
    { key: 'analytics', label: 'Analytics', icon: BarChart3, show: canViewAnalytics },
    { key: 'settings', label: 'Settings', icon: Settings2, show: canManageSettings },
  ];

  const borrowingEnabled = Boolean(dashboardQ.data?.library?.borrowingEnabled);

  function renderResourceCard(item: LibraryResourceItem) {
    return (
      <Card key={item.id} className="flex flex-col p-4 transition-shadow hover:shadow-md">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <ResourceFormatIcon format={item.format} />
            <Badge variant="info">{item.format}</Badge>
            <Badge variant="default">{item.resourceType.replace(/_/g, ' ')}</Badge>
          </div>
          {item.isFeatured && <Badge variant="success">Featured</Badge>}
        </div>
        <h3 className="mt-3 line-clamp-2 text-sm font-bold text-[#172033]">{item.title}</h3>
        <p className="mt-1 text-xs text-[#64748B]">
          {item.author?.name || item.authorText || 'Institution Resource'}
          {item.subject ? ` · ${item.subject.name}` : ''}
        </p>
        {item.examBoard && (
          <p className="mt-1 text-xs font-medium text-[#0D9488]">
            {item.examBoard} {item.examYear ?? ''} {item.paperNumber ? `(${item.paperNumber})` : ''}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <span>{item.viewCount} views</span>
          <span>·</span>
          <span>{item.downloadCount} downloads</span>
          {item.status !== 'PUBLISHED' && (
            <Badge variant={item.status === 'PENDING_APPROVAL' ? 'warning' : 'default'}>
              {item.status}
            </Badge>
          )}
        </div>
        <div className="mt-auto pt-3">
          <Button size="sm" className="w-full" onClick={() => setReaderResourceId(item.id)}>
            Open Resource
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            {dashboardQ.data?.library?.name || 'Digital E-Library'}
          </h1>
          <p className="text-sm text-[#64748B]">
            Institution-owned digital library for textbooks, past examination papers, notes, audiobooks, and educational videos.
          </p>
        </div>
        {dashboardQ.data?.library && (
          <div className="flex items-center gap-2">
            <Badge variant={dashboardQ.data.library.isEnabled ? 'success' : 'danger'}>
              {dashboardQ.data.library.isEnabled ? 'Library Active' : 'Library Disabled'}
            </Badge>
            <Badge variant={borrowingEnabled ? 'info' : 'default'}>
              {borrowingEnabled ? 'Borrowing Enabled' : 'Open Access Mode'}
            </Badge>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-slate-200 pb-2">
        {tabs
          .filter((t) => t.show)
          .map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setTab(t.key);
                  setFeedback(null);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#173B65] text-white'
                    : 'text-[#64748B] hover:bg-slate-100 hover:text-[#172033]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
      </div>

      {feedback && (
        <Alert variant={feedback.kind === 'success' ? 'success' : 'error'}>{feedback.msg}</Alert>
      )}

      {/* TAB: Dashboard */}
      {tab === 'dashboard' &&
        (dashboardQ.isLoading ? (
          <LoadingState label="Loading E-Library..." />
        ) : dashboardQ.error ? (
          <Alert variant="error">{(dashboardQ.error as Error).message}</Alert>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Card className="p-4">
                <p className="text-xs font-medium text-[#64748B]">Published Resources</p>
                <p className="mt-1 text-2xl font-bold text-[#173B65]">
                  {dashboardQ.data?.stats.totalPublished ?? 0}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-[#64748B]">Active Digital Loans</p>
                <p className="mt-1 text-2xl font-bold text-[#0D9488]">
                  {dashboardQ.data?.stats.activeLoans ?? 0}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-[#64748B]">Pending Approvals</p>
                <p className="mt-1 text-2xl font-bold text-amber-600">
                  {dashboardQ.data?.stats.pendingApproval ?? 0}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-[#64748B]">Storage Used</p>
                <p className="mt-1 text-lg font-bold text-[#172033]">
                  {formatBytes(dashboardQ.data?.library.storageUsedBytes ?? 0)}
                </p>
                <p className="text-[11px] text-slate-500">
                  of {formatBytes(dashboardQ.data?.library.storageQuotaBytes ?? 0)}
                </p>
              </Card>
            </div>

            {(dashboardQ.data?.continueReading.length ?? 0) > 0 && (
              <div>
                <h2 className="mb-3 text-base font-bold text-[#172033]">Continue Reading</h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {dashboardQ.data!.continueReading.map((p) =>
                    p.resource ? (
                      <Card key={p.id} className="p-4">
                        <p className="font-semibold text-[#172033]">{p.resource.title}</p>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-[#0D9488]"
                            style={{ width: `${Math.min(100, p.progressPercent)}%` }}
                          />
                        </div>
                        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                          <span>{Math.round(p.progressPercent)}% complete</span>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setReaderResourceId(p.resourceId)}
                          >
                            Resume
                          </Button>
                        </div>
                      </Card>
                    ) : null,
                  )}
                </div>
              </div>
            )}

            <div>
              <h2 className="mb-3 text-base font-bold text-[#172033]">Featured &amp; Recently Added</h2>
              {(dashboardQ.data?.recent.length ?? 0) === 0 ? (
                <EmptyState
                  icon={LibraryIcon}
                  title="Your Digital Library is ready"
                  description="Upload your first textbook, past examination paper, notes, audiobook, or educational video to begin building your institution's collection."
                  action={
                    canUpload ? (
                      <Button onClick={() => setTab('upload')}>
                        <FileUp className="h-4 w-4" />
                        Add First Resource
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {dashboardQ.data!.recent.map(renderResourceCard)}
                </div>
              )}
            </div>
          </div>
        ))}

      {/* TAB: Browse & Search */}
      {tab === 'browse' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
              <Input
                placeholder="Search title, author, ISBN, exam board..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="md:col-span-2"
              />
              <Select value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                <option value="">All Resource Types</option>
                {RESOURCE_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
              <Select value={filterFormat} onChange={(e) => setFilterFormat(e.target.value)}>
                <option value="">All Formats</option>
                {FORMAT_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </Select>
              <Select value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)}>
                <option value="">All Subjects</option>
                {taxonomyQ.data?.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            {(taxonomyQ.data?.categories.length ?? 0) > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilterCategory('')}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    !filterCategory ? 'bg-[#173B65] text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  All Categories
                </button>
                {taxonomyQ.data!.categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFilterCategory(c.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      filterCategory === c.id ? 'bg-[#173B65] text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </Card>

          {browseQ.isLoading ? (
            <LoadingState label="Searching catalogue..." />
          ) : (browseQ.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching resources found"
              description="Try clearing filters or ask your librarian to upload new materials."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {browseQ.data!.data.map(renderResourceCard)}
            </div>
          )}
        </div>
      )}

      {/* TAB: My Bookshelf */}
      {tab === 'bookshelf' &&
        (bookshelfQ.isLoading ? (
          <LoadingState label="Loading your bookshelf..." />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <CardHeader title="Reading History & Progress" />
              {(bookshelfQ.data?.progress.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-500">No reading activity yet.</p>
              ) : (
                <div className="space-y-3">
                  {bookshelfQ.data!.progress.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {p.resource?.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {Math.round(p.progressPercent)}% · Last position: {p.lastPosition || '—'}
                        </p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => setReaderResourceId(p.resourceId)}>
                        Open
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <CardHeader title="Bookmarks" />
              {(bookshelfQ.data?.bookmarks.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-500">No bookmarks saved yet.</p>
              ) : (
                <div className="space-y-2">
                  {bookshelfQ.data!.bookmarks.map((bm) => (
                    <div key={bm.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                      <p className="font-semibold text-slate-800">{bm.label}</p>
                      <p className="text-slate-500">
                        {bm.resource?.title} · Position: {bm.position}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <CardHeader title="Active Loans & Reservations" />
              {(bookshelfQ.data?.loans.length ?? 0) === 0 &&
              (bookshelfQ.data?.reservations.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-500">No active loans or reservations.</p>
              ) : (
                <div className="space-y-2">
                  {bookshelfQ.data!.loans.map((loan) => (
                    <div key={loan.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-slate-800">{loan.resource?.title}</p>
                        <p className="text-slate-500">
                          {loan.status} · Due {new Date(loan.dueAt).toLocaleDateString()}
                        </p>
                      </div>
                      {loan.status === 'ACTIVE' && (
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              await libraryApi.renewLoan(loan.id);
                              invalidateAll();
                            }}
                          >
                            Renew
                          </Button>
                          <Button
                            size="sm"
                            onClick={async () => {
                              await libraryApi.returnLoan(loan.id);
                              invalidateAll();
                            }}
                          >
                            Return
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <CardHeader title="Recent Downloads" />
              {(bookshelfQ.data?.downloads.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-500">No authorised downloads recorded.</p>
              ) : (
                <div className="space-y-2">
                  {bookshelfQ.data!.downloads.map((d) => (
                    <div key={d.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                      <p className="font-semibold text-slate-800">{d.resource?.title}</p>
                      <p className="text-slate-500">
                        {new Date(d.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        ))}

      {/* TAB: Collections & Reading Lists */}
      {tab === 'lists' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <CardHeader title="Curated Collections" />
            {canManageCollections && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newColTitle.trim()) return;
                  await libraryApi.createCollection({ title: newColTitle.trim(), isFeatured: true });
                  setNewColTitle('');
                  invalidateAll();
                }}
                className="mb-4 flex gap-2"
              >
                <Input
                  placeholder="New collection title..."
                  value={newColTitle}
                  onChange={(e) => setNewColTitle(e.target.value)}
                  className="flex-1"
                />
                <Button type="submit" size="sm">Create</Button>
              </form>
            )}
            <div className="space-y-3">
              {(collectionsQ.data ?? []).map((col) => (
                <div key={col.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-800">{col.title}</p>
                    {col.isFeatured && <Badge variant="success">Featured</Badge>}
                  </div>
                  <p className="text-xs text-slate-500">{col.items?.length ?? 0} resources</p>
                </div>
              ))}
              {(collectionsQ.data?.length ?? 0) === 0 && (
                <p className="text-sm text-slate-500">No curated collections yet.</p>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <CardHeader title="Teacher Reading Lists & Assignments" />
            {canCreateReadingList && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newListTitle.trim()) return;
                  await libraryApi.createReadingList({
                    title: newListTitle.trim(),
                    description: newListDesc.trim() || undefined,
                  });
                  setNewListTitle('');
                  setNewListDesc('');
                  invalidateAll();
                }}
                className="mb-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
              >
                <Input
                  placeholder="Reading list title (e.g. Term 1 Physics Prep)"
                  value={newListTitle}
                  onChange={(e) => setNewListTitle(e.target.value)}
                  required
                />
                <Input
                  placeholder="Notes / instructions"
                  value={newListDesc}
                  onChange={(e) => setNewListDesc(e.target.value)}
                />
                <Button type="submit" size="sm">Create Reading List</Button>
              </form>
            )}
            <div className="space-y-3">
              {(readingListsQ.data ?? []).map((list) => (
                <div key={list.id} className="rounded-lg border border-slate-200 p-3">
                  <p className="font-semibold text-slate-800">{list.title}</p>
                  {list.description && <p className="text-xs text-slate-500">{list.description}</p>}
                  <p className="mt-1 text-xs text-slate-600">
                    {list.items.length} item(s) · {list.assignments.length} assignment(s)
                  </p>
                  {canAssignReadingList && (taxonomyQ.data?.classGroups.length ?? 0) > 0 && (
                    <div className="mt-2 flex gap-2">
                      <Select
                        value={assignListId === list.id ? assignClassId : ''}
                        onChange={(e) => {
                          setAssignListId(list.id);
                          setAssignClassId(e.target.value);
                        }}
                        className="flex-1"
                      >
                        <option value="">Assign to class...</option>
                        {taxonomyQ.data!.classGroups.map((cg) => (
                          <option key={cg.id} value={cg.id}>
                            {cg.name}
                          </option>
                        ))}
                      </Select>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={assignListId !== list.id || !assignClassId}
                        onClick={async () => {
                          await libraryApi.assignReadingList(list.id, { classGroupId: assignClassId });
                          setAssignClassId('');
                          setFeedback({ kind: 'success', msg: 'Reading list assigned to class.' });
                          invalidateAll();
                        }}
                      >
                        Assign
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {(readingListsQ.data?.length ?? 0) === 0 && (
                <p className="text-sm text-slate-500">No reading lists available yet.</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* TAB: Parent Children's Library */}
      {tab === 'children' && isParent && (
        <div className="space-y-4">
          {childrenQ.isLoading ? (
            <LoadingState label="Loading children's reading progress..." />
          ) : (childrenQ.data?.length ?? 0) === 0 ? (
            <EmptyState
              icon={Users}
              title="No linked children found"
              description="Verified guardian relationships appear here automatically."
            />
          ) : (
            childrenQ.data!.map((entry) => (
              <Card key={entry.student.id} className="p-5">
                <CardHeader
                  title={`${entry.student.firstName} ${entry.student.lastName}`}
                  description={`Admission #: ${entry.student.admissionNumber}`}
                />
                {entry.progress.length === 0 ? (
                  <p className="text-sm text-slate-500">No recorded reading activity yet.</p>
                ) : (
                  <div className="space-y-2">
                    {entry.progress.map((p) => (
                      <div key={p.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm">
                        <span>{p.resource?.title}</span>
                        <Badge variant="success">{Math.round(p.progressPercent)}%</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB: Add Resource Wizard */}
      {tab === 'upload' && canUpload && (
        <Card className="p-6">
          <CardHeader
            title="Add Digital Resource"
            description="Create metadata, attach a private scanned file (PDF, EPUB, MP3, MP4, DOCX, PPTX), configure copyright & audience, then save as draft or submit for approval."
          />
          <form onSubmit={(e) => handleCreateResource(e, false)} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Select
                label="Resource Type"
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value)}
              >
                {RESOURCE_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
              <Select label="Format" value={format} onChange={(e) => setFormat(e.target.value)}>
                {FORMAT_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </Select>
              <Select
                label="Access Mode"
                value={accessMode}
                onChange={(e) => setAccessMode(e.target.value)}
              >
                <option value="ONLINE_ONLY">Online Read / Stream Only</option>
                <option value="ONLINE_AND_DOWNLOAD">Online + Authorised Download</option>
                <option value="BORROW_REQUIRED">Digital Borrowing Required</option>
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input label="Title *" value={title} onChange={(e) => setTitle(e.target.value)} required />
              <Input label="Author(s)" value={authorText} onChange={(e) => setAuthorText(e.target.value)} />
              <Input label="Subtitle" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
              <Input label="Tags (comma-separated)" value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} />
            </div>

            <Input
              label="Description / Summary"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            {/* Academic Association */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <Select label="Education Level" value={educationLevelId} onChange={(e) => setEducationLevelId(e.target.value)}>
                <option value="">Any Level</option>
                {taxonomyQ.data?.educationLevels.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </Select>
              <Select label="Grade / Year" value={gradeLevelId} onChange={(e) => setGradeLevelId(e.target.value)}>
                <option value="">Any Grade</option>
                {taxonomyQ.data?.gradeLevels.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </Select>
              <Select label="Subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                <option value="">Any Subject</option>
                {taxonomyQ.data?.subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
              <Select label="Programme" value={programId} onChange={(e) => setProgramId(e.target.value)}>
                <option value="">Any Programme</option>
                {taxonomyQ.data?.programs.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </div>

            {/* Past Examination Paper Fields */}
            {resourceType === 'PAST_PAPER' && (
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-teal-200 bg-teal-50/50 p-4 md:grid-cols-4">
                <Input label="Exam Board" placeholder="ECZ / TEVETA / HEA" value={examBoard} onChange={(e) => setExamBoard(e.target.value)} />
                <Input label="Exam Year" type="number" placeholder="2025" value={examYear} onChange={(e) => setExamYear(e.target.value)} />
                <Input label="Paper Number" placeholder="Paper 1" value={paperNumber} onChange={(e) => setPaperNumber(e.target.value)} />
                <Input label="Qualification" placeholder="Grade 12 / Diploma" value={qualification} onChange={(e) => setQualification(e.target.value)} />
              </div>
            )}

            {/* Copyright & Licence */}
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-4">
              <Input label="Copyright Owner" value={copyrightOwner} onChange={(e) => setCopyrightOwner(e.target.value)} />
              <Select label="Licence Type" value={licenceType} onChange={(e) => setLicenceType(e.target.value)}>
                {LICENCE_TYPES.map((lt) => (
                  <option key={lt} value={lt}>{lt.replace(/_/g, ' ')}</option>
                ))}
              </Select>
              <Input label="Permission Reference" value={permissionReference} onChange={(e) => setPermissionReference(e.target.value)} />
              <Input label="Licence Expiry Date" type="date" value={licenceExpiresAt} onChange={(e) => setLicenceExpiresAt(e.target.value)} />
            </div>

            {/* File Upload */}
            <div className="rounded-xl border border-dashed border-slate-300 p-4">
              <label className="block text-sm font-medium text-slate-700">
                Digital File (PDF, EPUB, MP3, M4A, OGG, WAV, MP4, WEBM, DOCX, PPTX)
              </label>
              <input
                type="file"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="mt-2 block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-[#173B65] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white"
              />
              {selectedFile && (
                <p className="mt-1 text-xs text-slate-500">
                  Selected: {selectedFile.name} ({formatBytes(selectedFile.size)})
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-6 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={allowDownload}
                  onChange={(e) => setAllowDownload(e.target.checked)}
                />
                Allow authorised download
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                Feature on library home
              </label>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button type="submit" variant="outline" isLoading={uploading}>
                Save as Draft
              </Button>
              <Button
                type="button"
                isLoading={uploading}
                onClick={(e) => void handleCreateResource(e, true)}
              >
                <CheckCircle2 className="h-4 w-4" />
                Submit for Approval / Publish
              </Button>
            </div>
          </form>

          {/* Quick Category Creator */}
          <div className="mt-8 border-t border-slate-200 pt-5">
            <h3 className="text-sm font-semibold text-[#172033]">Quick Add Category</h3>
            <div className="mt-2 flex max-w-md gap-2">
              <Input
                placeholder="e.g. Past Papers, Mathematics"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  if (!newCategoryName.trim()) return;
                  await libraryApi.createCategory({ name: newCategoryName.trim() });
                  setNewCategoryName('');
                  invalidateAll();
                }}
              >
                Add Category
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* TAB: Approvals & Copyright */}
      {tab === 'approvals' && (canApprove || canManageLicence) && (
        <div className="space-y-6">
          <Card className="p-5">
            <CardHeader title="Resources Awaiting Approval" />
            {(browseQ.data?.data.length ?? 0) === 0 ? (
              <p className="text-sm text-slate-500">No resources currently awaiting review.</p>
            ) : (
              <div className="space-y-3">
                {browseQ.data!.data.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="font-semibold text-slate-800">{item.title}</p>
                      <p className="text-xs text-slate-500">
                        {item.resourceType} · {item.format} · {item.status}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => setReaderResourceId(item.id)}>Inspect</Button>
                      <Button size="sm" onClick={() => void handleReview(item.id, 'approve')}>Approve &amp; Publish</Button>
                      <Button size="sm" variant="danger" onClick={() => void handleReview(item.id, 'reject')}>Reject</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {canManageLicence && (
            <Card className="p-5">
              <CardHeader title="Copyright Complaints & Suspensions" />
              {(complaintsQ.data?.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-500">No copyright complaints recorded.</p>
              ) : (
                <div className="space-y-3">
                  {complaintsQ.data!.map((c) => (
                    <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/40 p-3">
                      <div className="text-xs">
                        <p className="font-semibold text-slate-900">{c.resource?.title}</p>
                        <p className="text-slate-600">{c.complainantName} ({c.complainantEmail})</p>
                        <p className="mt-1 text-slate-700">{c.reason}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={c.status === 'OPEN' ? 'warning' : 'success'}>{c.status}</Badge>
                        {c.status !== 'RESOLVED' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              await libraryApi.resolveComplaint(c.id, {
                                status: 'RESOLVED',
                                resolutionNote: 'Reviewed by librarian.',
                                unsuspendResource: false,
                              });
                              invalidateAll();
                            }}
                          >
                            Resolve
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB: Circulation */}
      {tab === 'circulation' && canManageLoans && (
        <Card className="p-5">
          <CardHeader title="Digital Loans & Waiting Reservations" />
          {(circulationQ.data?.loans.length ?? 0) === 0 &&
          (circulationQ.data?.reservations.length ?? 0) === 0 ? (
            <p className="text-sm text-slate-500">No borrowing or reservation records yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Resource</th>
                    <th className="py-2 pr-4">Borrower</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Due Date</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {circulationQ.data!.loans.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 pr-4 font-medium">{l.resource?.title}</td>
                      <td className="py-2 pr-4 text-xs text-slate-600">
                        {l.borrower?.firstName} {l.borrower?.lastName} ({l.borrower?.email})
                      </td>
                      <td className="py-2 pr-4"><Badge variant={l.status === 'ACTIVE' ? 'info' : 'default'}>{l.status}</Badge></td>
                      <td className="py-2 pr-4 text-xs">{new Date(l.dueAt).toLocaleDateString()}</td>
                      <td className="py-2">
                        {l.status === 'ACTIVE' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              await libraryApi.returnLoan(l.id);
                              invalidateAll();
                            }}
                          >
                            Mark Returned
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB: Analytics */}
      {tab === 'analytics' && canViewAnalytics &&
        (analyticsQ.isLoading ? (
          <LoadingState label="Loading library analytics..." />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Card className="p-4">
                <p className="text-xs text-slate-500">Total Resources</p>
                <p className="text-2xl font-bold text-[#173B65]">{analyticsQ.data?.totals.resources ?? 0}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-slate-500">Active Readers (30d)</p>
                <p className="text-2xl font-bold text-[#0D9488]">{analyticsQ.data?.totals.activeReaders30d ?? 0}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-slate-500">Total Views / Downloads</p>
                <p className="text-xl font-bold text-[#172033]">
                  {analyticsQ.data?.totals.totalViews ?? 0} / {analyticsQ.data?.totals.totalDownloads ?? 0}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-slate-500">Quarantined Files</p>
                <p className="text-2xl font-bold text-red-600">{analyticsQ.data?.totals.quarantinedFiles ?? 0}</p>
              </Card>
            </div>

            <Card className="p-5">
              <CardHeader title="Resources by Format" />
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analyticsQ.data?.byFormat ?? []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="format" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#173B65" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        ))}

      {/* TAB: Settings */}
      {tab === 'settings' && canManageSettings && settingsQ.data && (
        <Card className="p-6">
          <CardHeader
            title="Institution E-Library Configuration"
            description="Control access, optional digital borrowing, approval workflows, and parent visibility for this institution."
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(
              [
                ['isEnabled', 'Enable E-Library for this institution'],
                ['borrowingEnabled', 'Enable digital borrowing & reservations'],
                ['allowParentAccess', 'Allow parents to view library & child reading progress'],
                ['allowTeacherUploads', 'Allow teachers/lecturers to upload materials'],
                ['requireApproval', 'Require librarian approval before publishing'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-4 text-sm font-medium text-slate-800"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(settingsQ.data[key])}
                  onChange={(e) => void handleToggleSetting(key, e.target.checked)}
                  className="h-4 w-4"
                />
              </label>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            <Input
              label="Default Loan Days"
              type="number"
              defaultValue={settingsQ.data.defaultLoanDays}
              onBlur={(e) => void handleToggleSetting('defaultLoanDays', Number(e.target.value))}
            />
            <Input
              label="Max Active Loans / User"
              type="number"
              defaultValue={settingsQ.data.maxActiveLoans}
              onBlur={(e) => void handleToggleSetting('maxActiveLoans', Number(e.target.value))}
            />
            <Input
              label="Max Renewals / Loan"
              type="number"
              defaultValue={settingsQ.data.maxRenewals}
              onBlur={(e) => void handleToggleSetting('maxRenewals', Number(e.target.value))}
            />
          </div>
        </Card>
      )}

      <LibraryReaderModal
        resourceId={readerResourceId}
        borrowingEnabled={borrowingEnabled}
        canDownloadPermission={canDownload}
        onClose={() => setReaderResourceId(null)}
        onMutated={invalidateAll}
      />
    </div>
  );
}
