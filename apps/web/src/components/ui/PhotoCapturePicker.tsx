import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, RefreshCw, Trash2, X } from 'lucide-react';
import { Alert, Button } from './primitives';

interface PhotoCapturePickerProps {
  value: string | null;
  initials: string;
  onChange: (dataUrl: string | null) => void;
  isSaving?: boolean;
  label?: string;
  compact?: boolean;
}

const TARGET_SIZE = 320;
const JPEG_QUALITY = 0.82;
const MAX_SOURCE_BYTES = 8 * 1024 * 1024; // 8 MB pre-compression cap

function cropAndCompressSource(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
): string {
  const side = Math.min(srcWidth, srcHeight);
  const sx = (srcWidth - side) / 2;
  const sy = (srcHeight - side) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = TARGET_SIZE;
  canvas.height = TARGET_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas is not supported in this browser.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);
  ctx.drawImage(source, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

function fileToCompressedDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      reject(new Error('Please choose a JPEG, PNG, or WEBP image.'));
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      reject(new Error('Selected image must be smaller than 8 MB.'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const result = cropAndCompressSource(img, img.naturalWidth, img.naturalHeight);
        resolve(result);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unable to read the selected image file.'));
    };
    img.src = objectUrl;
  });
}

export function PhotoCapturePicker({
  value,
  initials,
  onChange,
  isSaving = false,
  label = 'ID Photograph',
  compact = false,
}: PhotoCapturePickerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = useCallback(
    async (mode: 'user' | 'environment') => {
      setError(null);
      stopCamera();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        // Fallback to native mobile camera file picker
        nativeCameraInputRef.current?.click();
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: mode, width: { ideal: 640 }, height: { ideal: 640 } },
          audio: false,
        });
        streamRef.current = stream;
        setCameraOpen(true);
        requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            void videoRef.current.play();
          }
        });
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Camera access was denied. Please allow camera permission or select an image file.'
            : 'Unable to access camera on this device. You can select an image file instead.';
        setError(msg);
        setCameraOpen(false);
      }
    },
    [stopCamera],
  );

  function handleCloseCamera() {
    stopCamera();
    setCameraOpen(false);
  }

  function handleCaptureSnapshot() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setError('Camera is still initialising. Please try again in a moment.');
      return;
    }
    try {
      setError(null);
      const dataUrl = cropAndCompressSource(video, video.videoWidth, video.videoHeight);
      stopCamera();
      setCameraOpen(false);
      onChange(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to capture photo.');
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setProcessing(true);
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      onChange(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setProcessing(false);
    }
  }

  const busy = isSaving || processing;

  return (
    <div className="space-y-2.5">
      {label && <p className="text-xs font-medium text-[#172033]">{label}</p>}

      {error && (
        <Alert variant="error" className="py-2 text-xs">
          {error}
        </Alert>
      )}

      {/* Live Camera Viewfinder */}
      {cameraOpen ? (
        <div className="rounded-xl border border-slate-200 bg-slate-900 p-3 text-white">
          <div className="relative mx-auto aspect-square max-w-[260px] overflow-hidden rounded-lg bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
              style={facingMode === 'user' ? { transform: 'scaleX(-1)' } : undefined}
            />
            <div className="pointer-events-none absolute inset-4 rounded-xl border-2 border-dashed border-white/60" />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="teal"
              onClick={handleCaptureSnapshot}
              disabled={busy}
            >
              <Camera className="h-3.5 w-3.5" />
              Capture Photo
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-white/30 bg-white/10 text-white hover:bg-white/20"
              onClick={() => {
                const next = facingMode === 'user' ? 'environment' : 'user';
                setFacingMode(next);
                void startCamera(next);
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Flip
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-slate-200 hover:bg-white/10 hover:text-white"
              onClick={handleCloseCamera}
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {/* Preview Avatar */}
          <div
            className={
              compact
                ? 'flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-sm font-bold text-[#173B65] ring-1 ring-slate-200'
                : 'flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-base font-bold text-[#173B65] ring-1 ring-slate-200'
            }
          >
            {value ? (
              <img src={value} alt="ID preview" className="h-full w-full object-cover" />
            ) : (
              initials
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Select Image
            </Button>
            <Button
              type="button"
              size="sm"
              variant="teal"
              disabled={busy}
              onClick={() => void startCamera(facingMode)}
            >
              <Camera className="h-3.5 w-3.5" />
              Use Camera
            </Button>
            {value && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                onClick={() => onChange(null)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Hidden File Pickers */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFileSelected}
      />
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={handleFileSelected}
      />
    </div>
  );
}
