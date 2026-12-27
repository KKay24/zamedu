import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Download,
  Flag,
  Headphones,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { Alert, Badge, Button, Input } from '@/components/ui/primitives';
import {
  formatBytes,
  libraryApi,
  type BookmarkItem,
  type DigitalLoanItem,
  type LibraryResourceItem,
  type ReadingProgressItem,
} from './library-api';

interface LibraryReaderModalProps {
  resourceId: string | null;
  borrowingEnabled: boolean;
  canDownloadPermission: boolean;
  onClose: () => void;
  onMutated: () => void;
}

export function LibraryReaderModal({
  resourceId,
  borrowingEnabled,
  canDownloadPermission,
  onClose,
  onMutated,
}: LibraryReaderModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resource, setResource] = useState<LibraryResourceItem | null>(null);
  const [progress, setProgress] = useState<ReadingProgressItem | null>(null);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [activeLoan, setActiveLoan] = useState<DigitalLoanItem | null>(null);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [streamMime, setStreamMime] = useState<string>('');
  const [pctInput, setPctInput] = useState('0');
  const [posInput, setPosInput] = useState('');
  const [bmLabel, setBmLabel] = useState('');
  const [bmPosition, setBmPosition] = useState('');
  const [showComplaint, setShowComplaint] = useState(false);
  const [complaintName, setComplaintName] = useState('');
  const [complaintEmail, setComplaintEmail] = useState('');
  const [complaintReason, setComplaintReason] = useState('');

  async function loadDetail(id: string) {
    setLoading(true);
    setError(null);
    setNotice(null);
    setStreamUrl(null);
    try {
      const detail = await libraryApi.getResourceDetail(id);
      setResource(detail.resource);
      setProgress(detail.progress);
      setBookmarks(detail.bookmarks);
      setActiveLoan(detail.activeLoan);
      setPctInput(String(Math.round(detail.progress?.progressPercent ?? 0)));
      setPosInput(detail.progress?.lastPosition ?? '');

      const primaryFile = detail.resource.files?.find((f) => f.isPrimary && !f.isCover && f.status === 'READY');
      if (primaryFile) {
        try {
          const signed = await libraryApi.getStreamUrl(id, primaryFile.id);
          setStreamUrl(signed.url);
          setStreamMime(signed.mimeType);
        } catch (streamErr) {
          setNotice(
            streamErr instanceof Error
              ? streamErr.message
              : 'Borrow or obtain approval to stream this file.',
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load resource.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (resourceId) {
      void loadDetail(resourceId);
    }
  }, [resourceId]);

  if (!resourceId) return null;

  const primaryFile = resource?.files?.find((f) => f.isPrimary && !f.isCover);
  const downloadAllowed = Boolean(
    resource &&
      primaryFile?.status === 'READY' &&
      canDownloadPermission &&
      resource.allowDownload &&
      (!resource.licence || resource.licence.allowDownload),
  );

  async function handleDownload() {
    if (!resource || !primaryFile) return;
    setError(null);
    try {
      const signed = await libraryApi.getDownloadUrl(resource.id, primaryFile.id);
      window.open(signed.url, '_blank', 'noopener,noreferrer');
      setNotice('Short-lived signed download link opened.');
      onMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download denied.');
    }
  }

  async function handleSaveProgress() {
    if (!resource) return;
    setError(null);
    try {
      const saved = await libraryApi.saveProgress(resource.id, {
        progressPercent: Number(pctInput) || 0,
        lastPosition: posInput || undefined,
        addedSeconds: 60,
      });
      setProgress(saved);
      setNotice('Reading progress saved.');
      onMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save progress.');
    }
  }

  async function handleAddBookmark(e: React.FormEvent) {
    e.preventDefault();
    if (!resource || !bmLabel.trim() || !bmPosition.trim()) return;
    try {
      const created = await libraryApi.addBookmark(resource.id, {
        label: bmLabel.trim(),
        position: bmPosition.trim(),
      });
      setBookmarks((prev) => [created, ...prev]);
      setBmLabel('');
      setBmPosition('');
      onMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add bookmark.');
    }
  }

  async function handleDeleteBookmark(id: string) {
    await libraryApi.deleteBookmark(id);
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
    onMutated();
  }

  async function handleBorrow() {
    if (!resource) return;
    setError(null);
    try {
      await libraryApi.borrowResource(resource.id);
      await loadDetail(resource.id);
      onMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to borrow resource.');
    }
  }

  async function handleReturn() {
    if (!activeLoan || !resource) return;
    await libraryApi.returnLoan(activeLoan.id);
    await loadDetail(resource.id);
    onMutated();
  }

  async function handleReserve() {
    if (!resource) return;
    setError(null);
    try {
      await libraryApi.reserveResource(resource.id);
      setNotice('Reservation placed in waiting queue.');
      onMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place reservation.');
    }
  }

  async function handleComplaintSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!resource) return;
    try {
      await libraryApi.fileComplaint(resource.id, {
        complainantName: complaintName,
        complainantEmail: complaintEmail,
        reason: complaintReason,
      });
      setShowComplaint(false);
      setComplaintName('');
      setComplaintEmail('');
      setComplaintReason('');
      setNotice('Copyright report submitted for librarian review.');
      onMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 bg-[#173B65] px-6 py-4 text-white">
          <div className="min-w-0 pr-4">
            <div className="flex flex-wrap items-center gap-2">
              {resource?.format === 'AUDIO' ? (
                <Headphones className="h-5 w-5 text-teal-300" />
              ) : resource?.format === 'VIDEO' ? (
                <Video className="h-5 w-5 text-teal-300" />
              ) : (
                <BookOpen className="h-5 w-5 text-teal-300" />
              )}
              <h2 className="truncate text-lg font-bold">
                {resource?.title ?? 'Loading resource...'}
              </h2>
              {resource && (
                <Badge variant="info" className="bg-white/20 text-white">
                  {resource.format}
                </Badge>
              )}
              {resource?.copyrightSuspended && <Badge variant="danger">Suspended</Badge>}
            </div>
            {resource && (
              <p className="mt-1 text-xs text-slate-200">
                {resource.author?.name || resource.authorText || 'Author not specified'}
                {resource.subject ? ` · ${resource.subject.name}` : ''}
                {resource.examBoard ? ` · ${resource.examBoard} ${resource.examYear ?? ''}` : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10 hover:text-white"
            aria-label="Close reader"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-0 overflow-y-auto lg:grid-cols-3">
          {/* Reader / Media Pane */}
          <div className="flex flex-col bg-slate-50 p-5 lg:col-span-2">
            {error && (
              <Alert variant="error" className="mb-3">
                {error}
              </Alert>
            )}
            {notice && (
              <Alert variant="info" className="mb-3">
                {notice}
              </Alert>
            )}

            {loading ? (
              <div className="flex h-80 items-center justify-center text-sm text-slate-500">
                Opening secure digital reader...
              </div>
            ) : !primaryFile ? (
              <div className="flex h-72 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
                <BookOpen className="h-10 w-10 text-slate-400" />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  No digital file attached yet
                </p>
                <p className="mt-1 max-w-md text-xs text-slate-500">
                  {resource?.description || 'Metadata is published; a librarian can attach the PDF, EPUB, audio, or video file.'}
                </p>
              </div>
            ) : primaryFile.status === 'QUARANTINED' ? (
              <Alert variant="error">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldAlert className="h-4 w-4" />
                  File Quarantined
                </div>
                <p className="mt-1 text-xs">{primaryFile.scanDetail || 'Blocked by malware scanner.'}</p>
              </Alert>
            ) : streamUrl && streamMime === 'application/pdf' ? (
              <iframe
                src={streamUrl}
                title={resource?.title}
                className="h-[520px] w-full rounded-xl border border-slate-200 bg-white"
              />
            ) : streamUrl && streamMime.startsWith('audio/') ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8">
                <Headphones className="h-14 w-14 text-[#0D9488]" />
                <p className="mt-3 text-base font-semibold text-slate-900">{resource?.title}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Audiobook streaming via short-lived signed URL (byte-range seek enabled)
                </p>
                <audio controls className="mt-6 w-full max-w-md" src={streamUrl}>
                  Your browser does not support audio playback.
                </audio>
              </div>
            ) : streamUrl && streamMime.startsWith('video/') ? (
              <video
                controls
                className="max-h-[520px] w-full rounded-xl border border-slate-200 bg-black"
                src={streamUrl}
              >
                Your browser does not support video playback.
              </video>
            ) : streamUrl ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center">
                <BookOpen className="h-12 w-12 text-[#173B65]" />
                <p className="mt-3 text-sm font-semibold text-slate-800">{primaryFile.fileName}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {streamMime} · {formatBytes(primaryFile.sizeBytes)}
                </p>
                <p className="mt-2 max-w-md text-xs text-slate-500">
                  EPUB and office documents open cleanly via your reader app or inline download when permitted by the institution licence.
                </p>
                <a
                  href={streamUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#173B65] px-4 py-2 text-sm font-medium text-white hover:bg-[#1e4a7d]"
                >
                  Open Signed Stream
                </a>
              </div>
            ) : (
              <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
                Borrow this resource or check licence access to open the media stream.
              </div>
            )}

            {/* Action bar */}
            {resource && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {downloadAllowed && (
                  <Button onClick={handleDownload} size="sm">
                    <Download className="h-4 w-4" />
                    Download ({formatBytes(primaryFile?.sizeBytes ?? 0)})
                  </Button>
                )}
                {borrowingEnabled && !activeLoan && (
                  <>
                    <Button variant="secondary" size="sm" onClick={handleBorrow}>
                      Borrow Digital Copy
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleReserve}>
                      Place Reservation
                    </Button>
                  </>
                )}
                {activeLoan && (
                  <Button variant="outline" size="sm" onClick={handleReturn}>
                    <RotateCcw className="h-4 w-4" />
                    Return Loan (due {new Date(activeLoan.dueAt).toLocaleDateString()})
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowComplaint((v) => !v)}
                >
                  <Flag className="h-4 w-4" />
                  Report Copyright Issue
                </Button>
              </div>
            )}

            {showComplaint && (
              <form
                onSubmit={handleComplaintSubmit}
                className="mt-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4"
              >
                <p className="text-xs font-semibold text-amber-900">Report Copyright Concern</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input
                    label="Your Name"
                    value={complaintName}
                    onChange={(e) => setComplaintName(e.target.value)}
                    required
                  />
                  <Input
                    label="Email"
                    type="email"
                    value={complaintEmail}
                    onChange={(e) => setComplaintEmail(e.target.value)}
                    required
                  />
                </div>
                <Input
                  label="Reason / Evidence"
                  value={complaintReason}
                  onChange={(e) => setComplaintReason(e.target.value)}
                  required
                />
                <Button type="submit" size="sm">
                  Submit Report
                </Button>
              </form>
            )}
          </div>

          {/* Side panel: Progress, Bookmarks, Licence */}
          <div className="space-y-5 border-t border-slate-200 p-5 lg:border-l lg:border-t-0">
            {resource?.description && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  About This Resource
                </h3>
                <p className="mt-1.5 text-sm text-slate-700">{resource.description}</p>
              </div>
            )}

            {/* Reading Progress */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Reading Progress</span>
                <span className="text-[#0D9488]">{Math.round(progress?.progressPercent ?? 0)}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-[#0D9488] transition-all"
                  style={{ width: `${Math.min(100, progress?.progressPercent ?? 0)}%` }}
                />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Input
                  label="% Complete"
                  type="number"
                  min={0}
                  max={100}
                  value={pctInput}
                  onChange={(e) => setPctInput(e.target.value)}
                />
                <Input
                  label="Page / Position"
                  placeholder="p. 14 or 05:20"
                  value={posInput}
                  onChange={(e) => setPosInput(e.target.value)}
                />
              </div>
              <Button size="sm" className="mt-2 w-full" onClick={handleSaveProgress}>
                Save Progress
              </Button>
            </div>

            {/* Bookmarks */}
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Bookmark className="h-3.5 w-3.5" />
                Bookmarks ({bookmarks.length})
              </h3>
              <form onSubmit={handleAddBookmark} className="mt-2 space-y-2">
                <Input
                  placeholder="Bookmark label (e.g. Chapter 2 Key Formula)"
                  value={bmLabel}
                  onChange={(e) => setBmLabel(e.target.value)}
                />
                <div className="flex gap-2">
                  <Input
                    placeholder="Page / Time"
                    value={bmPosition}
                    onChange={(e) => setBmPosition(e.target.value)}
                    className="flex-1"
                  />
                  <Button type="submit" size="sm" variant="outline">
                    Add
                  </Button>
                </div>
              </form>
              <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800">{bm.label}</p>
                      <p className="text-slate-500">Pos: {bm.position}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteBookmark(bm.id)}
                      className="ml-2 text-slate-400 hover:text-red-600"
                      aria-label="Delete bookmark"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Copyright & Licence */}
            {resource?.licence && (
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                <h3 className="font-semibold uppercase tracking-wider text-slate-500">
                  Copyright &amp; Licence
                </h3>
                <p className="mt-1.5 font-medium text-slate-800">
                  Owner: {resource.licence.copyrightOwner}
                </p>
                <p className="text-slate-600">Type: {resource.licence.licenceType}</p>
                {resource.licence.permissionReference && (
                  <p className="text-slate-600">Ref: {resource.licence.permissionReference}</p>
                )}
                {resource.licence.expiresAt && (
                  <p className="text-slate-600">
                    Expires: {new Date(resource.licence.expiresAt).toLocaleDateString()}
                  </p>
                )}
                {resource.licence.attribution && (
                  <p className="mt-1 italic text-slate-500">{resource.licence.attribution}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge variant={resource.licence.allowOnlineRead ? 'success' : 'danger'}>
                    {resource.licence.allowOnlineRead ? 'Online Read OK' : 'No Online Read'}
                  </Badge>
                  <Badge variant={resource.licence.allowDownload ? 'success' : 'default'}>
                    {resource.licence.allowDownload ? 'Download OK' : 'View Only'}
                  </Badge>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
