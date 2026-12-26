import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCheck,
  Mail,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  Send,
  Smartphone,
} from 'lucide-react';
import { AnnouncementAudience, NotificationChannel, PERMISSIONS } from '@zamedu/types';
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
  Modal,
  Select,
} from '@/components/ui/primitives';
import { cn } from '@/lib/cn';

type Tab = 'inbox' | 'announcements' | 'dispatch';

const AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  [AnnouncementAudience.ALL]: 'Entire School Community',
  [AnnouncementAudience.PARENTS]: 'Parents & Guardians',
  [AnnouncementAudience.TEACHERS]: 'Teachers & Lecturers',
  [AnnouncementAudience.STUDENTS]: 'Students',
  [AnnouncementAudience.STAFF]: 'Administrative Staff',
};

const CHANNEL_META: Record<
  NotificationChannel,
  { label: string; description: string; icon: React.ComponentType<{ className?: string }> }
> = {
  [NotificationChannel.IN_APP]: {
    label: 'In-App Inbox',
    description: 'Immediate bell notification inside ZAMEDU',
    icon: Bell,
  },
  [NotificationChannel.EMAIL]: {
    label: 'Email',
    description: 'Transactional SMTP / SendGrid / SES adapter',
    icon: Mail,
  },
  [NotificationChannel.SMS]: {
    label: 'SMS',
    description: 'African mobile SMS gateway (Africa’s Talking / Zamtel / MTN)',
    icon: MessageSquare,
  },
  [NotificationChannel.PUSH]: {
    label: 'Mobile Push',
    description: 'Expo / FCM / APNs push adapter for mobile devices',
    icon: Smartphone,
  },
};

export function NotificationsPage() {
  const { api, user, activeTenantId } = useAuth();
  const queryClient = useQueryClient();
  const access = buildUserAccessProfile(user, activeTenantId);
  const canPublishAnnouncements = access.hasAnyPermission(PERMISSIONS.ANNOUNCEMENTS_MANAGE);
  const canDispatchNotifications = access.hasAnyPermission(PERMISSIONS.NOTIFICATIONS_MANAGE);

  const [tab, setTab] = useState<Tab>('inbox');
  const [institutionId, setInstitutionId] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);

  const [announcementForm, setAnnouncementForm] = useState({
    audience: AnnouncementAudience.ALL,
    title: '',
    body: '',
    isPinned: false,
    notifyAudience: true,
  });

  const [dispatchForm, setDispatchForm] = useState({
    recipientUserId: '',
    channels: [NotificationChannel.IN_APP, NotificationChannel.SMS] as NotificationChannel[],
    title: '',
    body: '',
    category: 'GENERAL',
  });

  const institutionsQuery = useQuery({
    queryKey: ['institutions-picker'],
    queryFn: () => api.listInstitutions({ limit: 100 }),
    enabled: canPublishAnnouncements || canDispatchNotifications,
    retry: false,
  });
  const institutions = institutionsQuery.data?.data ?? [];
  useEffect(() => {
    if (!institutionId && institutions.length > 0) setInstitutionId(institutions[0].id);
  }, [institutions, institutionId]);

  const usersQuery = useQuery({
    queryKey: ['users-picker-notif'],
    queryFn: () => api.listUsers({ limit: 100 }),
    enabled: canDispatchNotifications,
    retry: false,
  });
  const directoryUsers = usersQuery.data?.data ?? [];

  const inboxQuery = useQuery({
    queryKey: ['notifications-inbox'],
    queryFn: () => api.getInbox(),
  });

  const announcementsQuery = useQuery({
    queryKey: ['announcements', institutionId],
    queryFn: () => api.listAnnouncements(institutionId || undefined),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-inbox'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['notifications-inbox'] });
      setNotice({
        type: 'success',
        msg: `Marked ${res.updatedCount} notification(s) as read.`,
      });
    },
    onError: (err) => {
      setNotice({ type: 'error', msg: err instanceof Error ? err.message : 'Failed to update inbox' });
    },
  });

  const createAnnouncementMutation = useMutation({
    mutationFn: () =>
      api.createAnnouncement({
        institutionId: institutionId || undefined,
        audience: announcementForm.audience,
        title: announcementForm.title.trim(),
        body: announcementForm.body.trim(),
        isPinned: announcementForm.isPinned,
        notifyAudience: announcementForm.notifyAudience,
      }),
    onSuccess: () => {
      setAnnouncementModalOpen(false);
      setAnnouncementForm({
        audience: AnnouncementAudience.ALL,
        title: '',
        body: '',
        isPinned: false,
        notifyAudience: true,
      });
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-inbox'] });
      setNotice({
        type: 'success',
        msg: 'Announcement published and distributed to matching member inboxes.',
      });
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Failed to publish announcement',
      });
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: () =>
      api.dispatchNotification({
        institutionId: institutionId || undefined,
        recipientUserId: dispatchForm.recipientUserId,
        channels: dispatchForm.channels,
        title: dispatchForm.title.trim(),
        body: dispatchForm.body.trim(),
        category: dispatchForm.category,
      }),
    onSuccess: (dispatched) => {
      setDispatchForm((f) => ({ ...f, title: '', body: '' }));
      queryClient.invalidateQueries({ queryKey: ['notifications-inbox'] });
      setNotice({
        type: 'success',
        msg: `Dispatched ${dispatched.length} notification(s) via provider adapters (${dispatched
          .map((d) => `${d.channel}: ${d.providerName ?? d.status}`)
          .join(', ')}).`,
      });
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Failed to dispatch notification',
      });
    },
  });

  function toggleChannel(channel: NotificationChannel) {
    setDispatchForm((prev) => {
      const exists = prev.channels.includes(channel);
      if (exists && prev.channels.length === 1) return prev;
      return {
        ...prev,
        channels: exists
          ? prev.channels.filter((c) => c !== channel)
          : [...prev.channels, channel],
      };
    });
  }

  const inbox = inboxQuery.data;
  const announcements = announcementsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Notifications & Announcements
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Multi-channel notification adapters (In-App, Email, SMS, Push) and school-wide
            announcements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {institutions.length > 0 && (
            <select
              aria-label="Select institution"
              value={institutionId}
              onChange={(e) => setInstitutionId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-[#172033]"
            >
              {institutions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))}
            </select>
          )}
          {canPublishAnnouncements && (
            <Button variant="teal" onClick={() => setAnnouncementModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Publish Announcement
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant={notice.type === 'success' ? 'success' : 'error'}>
          <div className="flex items-center justify-between gap-2">
            <span>{notice.msg}</span>
            <button
              type="button"
              className="text-xs font-semibold underline"
              onClick={() => setNotice(null)}
            >
              Dismiss
            </button>
          </div>
        </Alert>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            { id: 'inbox' as const, label: `My Inbox (${inbox?.unreadCount ?? 0} unread)`, icon: Bell },
            {
              id: 'announcements' as const,
              label: `Announcements (${announcements.length})`,
              icon: Megaphone,
            },
            ...(canDispatchNotifications
              ? [{ id: 'dispatch' as const, label: 'Multi-Channel Dispatch', icon: Send }]
              : []),
          ]
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
                tab === t.id
                  ? 'bg-[#173B65] text-white shadow-xs'
                  : 'text-[#64748B] hover:bg-slate-100 hover:text-[#172033]',
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: INBOX */}
      {tab === 'inbox' && (
        <Card>
          <CardHeader
            title="In-App Notification Inbox"
            description={`Showing notifications delivered to ${user?.email}`}
            action={
              (inbox?.unreadCount ?? 0) > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => markAllReadMutation.mutate()}
                  isLoading={markAllReadMutation.isPending}
                >
                  <CheckCheck className="h-4 w-4" />
                  Mark All Read
                </Button>
              )
            }
          />
          <div className="p-6">
            {inboxQuery.isLoading ? (
              <LoadingState label="Loading inbox..." />
            ) : !inbox || inbox.notifications.length === 0 ? (
              <EmptyState
                icon={Bell}
                title="Your inbox is clear"
                description="School announcements, absence alerts, fee notifications, and messages will appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {inbox.notifications.map((n) => (
                  <div
                    key={n.id}
                    className={cn(
                      'flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between',
                      !n.readAt && 'rounded-lg bg-blue-50/50 px-3',
                    )}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!n.readAt && <span className="h-2 w-2 rounded-full bg-[#2563EB]" />}
                        <span className="font-semibold text-[#172033]">{n.title}</span>
                        <Badge variant="navy">{n.category}</Badge>
                        <Badge variant={n.readAt ? 'default' : 'info'}>
                          {n.readAt ? 'Read' : 'Unread'}
                        </Badge>
                      </div>
                      <p className="text-sm text-[#64748B]">{n.body}</p>
                      <p className="text-xs text-slate-400">
                        {new Date(n.createdAt).toLocaleString()} · {n.providerName ?? n.channel}
                      </p>
                    </div>
                    {!n.readAt && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => markReadMutation.mutate(n.id)}
                      >
                        Mark read
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* TAB 2: ANNOUNCEMENTS */}
      {tab === 'announcements' && (
        <Card>
          <CardHeader
            title="Institution Announcements"
            description="Targeted notices for parents, teachers, students, or the full school community."
          />
          <div className="p-6">
            {announcementsQuery.isLoading ? (
              <LoadingState label="Loading announcements..." />
            ) : announcements.length === 0 ? (
              <EmptyState
                icon={Megaphone}
                title="No announcements published yet"
                description="Publish an announcement to notify parents, teachers, students, or staff."
                action={
                  <Button variant="teal" onClick={() => setAnnouncementModalOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Publish First Announcement
                  </Button>
                }
              />
            ) : (
              <div className="space-y-4">
                {announcements.map((a) => (
                  <div
                    key={a.id}
                    className={cn(
                      'rounded-xl border p-4',
                      a.isPinned
                        ? 'border-[#0D9488]/40 bg-teal-50/30'
                        : 'border-slate-200 bg-white',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {a.isPinned && <Pin className="h-4 w-4 text-[#0D9488]" />}
                        <h3 className="text-base font-semibold text-[#172033]">{a.title}</h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="navy">{AUDIENCE_LABELS[a.audience] ?? a.audience}</Badge>
                        {a.isPinned && <Badge variant="success">Pinned</Badge>}
                      </div>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{a.body}</p>
                    <div className="mt-3 flex items-center justify-between text-xs text-[#64748B]">
                      <span>Published by {a.authorName ?? 'Administration'}</span>
                      <span>{new Date(a.publishedAt).toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* TAB 3: MULTI-CHANNEL DISPATCH */}
      {tab === 'dispatch' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title="Dispatch Multi-Channel Notification"
              description="Send notifications simultaneously across pluggable In-App, Email, SMS, and Push adapters."
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                dispatchMutation.mutate();
              }}
              className="space-y-4 p-6"
            >
              <Select
                label="Recipient User"
                value={dispatchForm.recipientUserId}
                onChange={(e) =>
                  setDispatchForm((f) => ({ ...f, recipientUserId: e.target.value }))
                }
                required
              >
                <option value="">Select recipient user...</option>
                {directoryUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.firstName} {u.lastName} ({u.email})
                  </option>
                ))}
              </Select>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-[#172033]">
                  Delivery Channels (Provider Adapters)
                </span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(Object.keys(CHANNEL_META) as NotificationChannel[]).map((ch) => {
                    const meta = CHANNEL_META[ch];
                    const Icon = meta.icon;
                    const active = dispatchForm.channels.includes(ch);
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => toggleChannel(ch)}
                        className={cn(
                          'flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors',
                          active
                            ? 'border-[#173B65] bg-[#173B65]/5'
                            : 'border-slate-200 hover:bg-slate-50',
                        )}
                      >
                        <Icon
                          className={cn(
                            'mt-0.5 h-4 w-4 shrink-0',
                            active ? 'text-[#173B65]' : 'text-slate-400',
                          )}
                        />
                        <div>
                          <div className="text-xs font-semibold text-[#172033]">{meta.label}</div>
                          <div className="text-[11px] text-[#64748B]">{meta.description}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Category"
                  value={dispatchForm.category}
                  onChange={(e) => setDispatchForm((f) => ({ ...f, category: e.target.value }))}
                  placeholder="ATTENDANCE / FINANCE / EXAM"
                />
                <Input
                  label="Title"
                  value={dispatchForm.title}
                  onChange={(e) => setDispatchForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Term 1 Fee Balance Reminder"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#172033]">Message Body</label>
                <textarea
                  rows={4}
                  required
                  value={dispatchForm.body}
                  onChange={(e) => setDispatchForm((f) => ({ ...f, body: e.target.value }))}
                  placeholder="Enter message content for the recipient..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" isLoading={dispatchMutation.isPending}>
                  <Send className="h-4 w-4" />
                  Dispatch via {dispatchForm.channels.length} Channel(s)
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <CardHeader
              title="Configured Provider Adapters"
              description="Swappable notification transport layer"
            />
            <div className="space-y-3 p-6 text-xs">
              {(Object.keys(CHANNEL_META) as NotificationChannel[]).map((ch) => {
                const meta = CHANNEL_META[ch];
                const Icon = meta.icon;
                return (
                  <div
                    key={ch}
                    className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#173B65] text-white">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#172033]">{meta.label}</span>
                        <Badge variant="success">Active</Badge>
                      </div>
                      <p className="mt-0.5 text-[#64748B]">{meta.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* Publish Announcement Modal */}
      <Modal
        open={announcementModalOpen}
        onClose={() => setAnnouncementModalOpen(false)}
        title="Publish School Announcement"
        description="Announcements respect tenant and institution boundaries and can automatically fan out to matching member inboxes."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createAnnouncementMutation.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Target Audience"
            value={announcementForm.audience}
            onChange={(e) =>
              setAnnouncementForm((f) => ({
                ...f,
                audience: e.target.value as AnnouncementAudience,
              }))
            }
          >
            {(Object.keys(AUDIENCE_LABELS) as AnnouncementAudience[]).map((aud) => (
              <option key={aud} value={aud}>
                {AUDIENCE_LABELS[aud]}
              </option>
            ))}
          </Select>

          <Input
            label="Announcement Title"
            value={announcementForm.title}
            onChange={(e) => setAnnouncementForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="e.g. Term 1 Mid-Term Open Day"
            required
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#172033]">Announcement Body</label>
            <textarea
              rows={4}
              required
              value={announcementForm.body}
              onChange={(e) => setAnnouncementForm((f) => ({ ...f, body: e.target.value }))}
              placeholder="Write the official notice..."
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
            <label className="flex items-center gap-2 text-[#172033]">
              <input
                type="checkbox"
                checked={announcementForm.isPinned}
                onChange={(e) =>
                  setAnnouncementForm((f) => ({ ...f, isPinned: e.target.checked }))
                }
              />
              Pin announcement to top of portals
            </label>
            <label className="flex items-center gap-2 text-[#172033]">
              <input
                type="checkbox"
                checked={announcementForm.notifyAudience}
                onChange={(e) =>
                  setAnnouncementForm((f) => ({ ...f, notifyAudience: e.target.checked }))
                }
              />
              Deliver In-App notification to all matching audience members
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAnnouncementModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={createAnnouncementMutation.isPending}>
              Publish Announcement
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
