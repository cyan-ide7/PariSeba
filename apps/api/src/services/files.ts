import type { FileVisibility } from '@pariseva/shared';
import { mkdir, readFile as fsReadFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { HttpError } from '../middleware/errorHandler.js';

export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const MIME_EXTENSIONS: Record<AllowedMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export interface FileStorage {
  saveFile(input: {
    fileId: string;
    visibility: FileVisibility;
    mimeType: AllowedMimeType;
    buffer: Buffer;
  }): Promise<{ storageKey: string; sizeBytes: number }>;
  readFile(storageKey: string): Promise<Buffer>;
  deleteFile(storageKey: string): Promise<void>;
}

/**
 * Validates and decodes a base64 upload payload against MIME type and 5MB size limits.
 */
export function decodeAndValidateUpload(input: { mimeType: string; base64Data: string }): {
  mimeType: AllowedMimeType;
  buffer: Buffer;
} {
  if (!ALLOWED_MIME_TYPES.includes(input.mimeType as AllowedMimeType)) {
    throw new HttpError(
      400,
      'UNSUPPORTED_MIME_TYPE',
      `Unsupported MIME type. Allowed types: ${ALLOWED_MIME_TYPES.join(', ')}`,
    );
  }

  const cleaned = input.base64Data.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  if (!cleaned || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned) || cleaned.length % 4 !== 0) {
    throw new HttpError(400, 'INVALID_FILE_DATA', 'File payload must be valid base64 data');
  }

  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length === 0) {
    throw new HttpError(400, 'EMPTY_FILE', 'Uploaded file cannot be empty');
  }

  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new HttpError(
      413,
      'FILE_TOO_LARGE',
      `File size exceeds maximum limit of ${MAX_FILE_SIZE_BYTES} bytes (5MB)`,
    );
  }

  return {
    mimeType: input.mimeType as AllowedMimeType,
    buffer,
  };
}

/**
 * Persists uploaded files on local disk separated into `public/` and `private/` folders.
 */
export class LocalFileStorage implements FileStorage {
  private readonly baseDir: string;

  constructor(uploadDir: string) {
    this.baseDir = resolve(uploadDir);
  }

  private resolveSafePath(storageKey: string): string {
    const targetPath = resolve(this.baseDir, storageKey);
    const basePrefix = this.baseDir.endsWith(sep) ? this.baseDir : `${this.baseDir}${sep}`;
    if (!targetPath.startsWith(basePrefix)) {
      throw new HttpError(400, 'INVALID_STORAGE_KEY', 'Invalid file storage path');
    }
    return targetPath;
  }

  async saveFile(input: {
    fileId: string;
    visibility: FileVisibility;
    mimeType: AllowedMimeType;
    buffer: Buffer;
  }): Promise<{ storageKey: string; sizeBytes: number }> {
    const ext = MIME_EXTENSIONS[input.mimeType];
    const storageKey = `${input.visibility}/${input.fileId}.${ext}`;
    const fullPath = this.resolveSafePath(storageKey);

    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, input.buffer);

    return {
      storageKey,
      sizeBytes: input.buffer.length,
    };
  }

  async readFile(storageKey: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      return await fsReadFile(fullPath);
    } catch {
      throw new HttpError(404, 'FILE_NOT_FOUND', 'File content not found on storage');
    }
  }

  async deleteFile(storageKey: string): Promise<void> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      await unlink(fullPath);
    } catch {
      // Ignore missing file during cleanup
    }
  }
}
