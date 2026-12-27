import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface SignedMediaPayload {
  t: string; // tenantId
  i: string; // institutionId
  r: string; // resourceId
  f: string; // fileId
  u: string; // userId
  a: 'stream' | 'download';
  exp: number; // unix seconds
}

const ALLOWED_LIBRARY_MIME_MAP: Record<string, { extensions: string[]; kind: string }> = {
  'application/pdf': { extensions: ['.pdf'], kind: 'PDF' },
  'application/epub+zip': { extensions: ['.epub'], kind: 'EPUB' },
  'audio/mpeg': { extensions: ['.mp3'], kind: 'AUDIO' },
  'audio/mp4': { extensions: ['.m4a'], kind: 'AUDIO' },
  'audio/ogg': { extensions: ['.ogg'], kind: 'AUDIO' },
  'audio/wav': { extensions: ['.wav'], kind: 'AUDIO' },
  'audio/x-wav': { extensions: ['.wav'], kind: 'AUDIO' },
  'video/mp4': { extensions: ['.mp4'], kind: 'VIDEO' },
  'video/webm': { extensions: ['.webm'], kind: 'VIDEO' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    extensions: ['.docx'],
    kind: 'DOCX',
  },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    extensions: ['.pptx'],
    kind: 'SLIDES',
  },
  'text/plain': { extensions: ['.txt'], kind: 'OTHER' },
  'image/png': { extensions: ['.png'], kind: 'COVER' },
  'image/jpeg': { extensions: ['.jpg', '.jpeg'], kind: 'COVER' },
  'image/webp': { extensions: ['.webp'], kind: 'COVER' },
};

const STORAGE_ROOT = path.resolve(process.cwd(), '.private-storage', 'library');

@Injectable()
export class LibraryStorageAdapter {
  readonly providerName = process.env.OBJECT_STORAGE_PROVIDER || 'LOCAL_PRIVATE';

  private getSigningSecret(): string {
    return (
      process.env.LIBRARY_SIGNING_SECRET ||
      process.env.DOCUMENT_SIGNING_SECRET ||
      process.env.JWT_ACCESS_SECRET ||
      'zamedu-dev-library-signing-key'
    );
  }

  sanitizeFileName(raw: string): string {
    const base = raw.replace(/^.*[/\\]/, '').replace(/[^a-zA-Z0-9._-]/g, '_');
    const clean = base.replace(/^\.+/, '');
    if (!clean) {
      throw new BadRequestException('Invalid file name');
    }
    return clean.slice(0, 160);
  }

  validateMimeAndSignature(
    mimeType: string,
    fileName: string,
    buffer: Buffer,
    isCover = false,
  ): { mimeType: string; extension: string; kind: string } {
    const mime = mimeType.trim().toLowerCase();
    const spec = ALLOWED_LIBRARY_MIME_MAP[mime];
    if (!spec) {
      throw new BadRequestException(
        `MIME type "${mime}" is not permitted in the E-Library. Allowed: PDF, EPUB, MP3, M4A, OGG, WAV, MP4, WEBM, DOCX, PPTX, PNG, JPEG, WEBP, TXT.`,
      );
    }
    if (isCover && spec.kind !== 'COVER') {
      throw new BadRequestException('Cover images must be PNG, JPEG, or WEBP.');
    }

    const lower = fileName.toLowerCase();
    const ext = path.extname(lower) || spec.extensions[0];
    if (!spec.extensions.includes(ext)) {
      throw new BadRequestException(
        `File extension "${ext}" does not match declared MIME type "${mime}".`,
      );
    }

    // Magic-byte verification for key binary formats
    if (mime === 'application/pdf') {
      if (buffer.length < 5 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        throw new BadRequestException('Invalid PDF file signature.');
      }
    } else if (
      mime === 'application/epub+zip' ||
      mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    ) {
      const isZip =
        buffer.length >= 4 &&
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);
      if (!isZip) {
        throw new BadRequestException(`Invalid ${spec.kind} archive signature.`);
      }
    } else if (mime === 'image/png') {
      const isPng =
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47;
      if (!isPng) throw new BadRequestException('Invalid PNG file signature.');
    } else if (mime === 'image/jpeg') {
      const isJpg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
      if (!isJpg) throw new BadRequestException('Invalid JPEG file signature.');
    } else if (mime === 'image/webp') {
      const isWebp =
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP';
      if (!isWebp) throw new BadRequestException('Invalid WEBP file signature.');
    }

    return { mimeType: mime, extension: ext.replace(/^\./, ''), kind: spec.kind };
  }

  computeSha256(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex');
  }

  resolveSafePath(storageKey: string): string {
    const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, '');
    const fullPath = path.resolve(STORAGE_ROOT, normalized);
    if (!fullPath.startsWith(STORAGE_ROOT + path.sep)) {
      throw new ForbiddenException('Invalid library storage key path');
    }
    return fullPath;
  }

  buildStorageKey(
    tenantId: string,
    institutionId: string,
    resourceId: string,
    fileName: string,
    quarantined = false,
  ): string {
    const safe = this.sanitizeFileName(fileName);
    const prefix = quarantined ? 'quarantine' : 'resources';
    return `${prefix}/${tenantId}/${institutionId}/${resourceId}/${randomUUID()}-${safe}`;
  }

  putObject(storageKey: string, buffer: Buffer): void {
    const fullPath = this.resolveSafePath(storageKey);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, buffer);
  }

  objectExists(storageKey: string): boolean {
    try {
      return fs.existsSync(this.resolveSafePath(storageKey));
    } catch {
      return false;
    }
  }

  getObjectStats(storageKey: string): fs.Stats {
    const fullPath = this.resolveSafePath(storageKey);
    return fs.statSync(fullPath);
  }

  createReadStream(storageKey: string, options?: { start?: number; end?: number }): fs.ReadStream {
    const fullPath = this.resolveSafePath(storageKey);
    return fs.createReadStream(fullPath, options);
  }

  deleteObject(storageKey: string): void {
    try {
      const fullPath = this.resolveSafePath(storageKey);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    } catch {
      // Best-effort cleanup
    }
  }

  signAccessToken(payload: Omit<SignedMediaPayload, 'exp'>, ttlSeconds = 300): {
    token: string;
    expiresAt: string;
  } {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const full: SignedMediaPayload = { ...payload, exp };
    const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
    const sig = createHmac('sha256', this.getSigningSecret()).update(encoded).digest('base64url');
    return {
      token: `${encoded}.${sig}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  verifyAccessToken(token: string): SignedMediaPayload {
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new UnauthorizedException('Malformed library access token');
    }
    const [encoded, sig] = parts;
    const expected = createHmac('sha256', this.getSigningSecret()).update(encoded).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid library access signature');
    }
    let payload: SignedMediaPayload;
    try {
      payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedMediaPayload;
    } catch {
      throw new UnauthorizedException('Corrupted library access token');
    }
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      throw new UnauthorizedException('Library access link has expired');
    }
    return payload;
  }

  createPresignedUploadToken(params: {
    tenantId: string;
    institutionId: string;
    resourceId: string;
    userId: string;
    fileName: string;
    mimeType: string;
  }): { uploadToken: string; storageKey: string; expiresAt: string } {
    const exp = Math.floor(Date.now() / 1000) + 600; // 10 minutes
    const storageKey = this.buildStorageKey(
      params.tenantId,
      params.institutionId,
      params.resourceId,
      params.fileName,
      false,
    );
    const encoded = Buffer.from(
      JSON.stringify({ ...params, storageKey, exp }),
      'utf8',
    ).toString('base64url');
    const sig = createHmac('sha256', this.getSigningSecret()).update(encoded).digest('base64url');
    return {
      uploadToken: `${encoded}.${sig}`,
      storageKey,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }
}
