import { UploadFileBody } from '@pariseva/shared';
import { Platform } from 'react-native';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;
type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

// 1x1 transparent PNG in base64 for native/fallback sample uploads when no native file picker plugin is installed
const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

interface BrowserFileLike {
  name: string;
  type: string;
}

interface BrowserFileInputLike {
  type: string;
  accept: string;
  files?: { [index: number]: BrowserFileLike | undefined; length: number } | null;
  onchange: (() => void) | null;
  click: () => void;
}

interface BrowserFileReaderLike {
  result: string | null;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  readAsDataURL: (file: BrowserFileLike) => void;
}

function normalizeMimeType(rawType: string): AllowedMimeType {
  if ((ALLOWED_MIME_TYPES as readonly string[]).includes(rawType)) {
    return rawType as AllowedMimeType;
  }
  return 'image/png';
}

export function buildSampleUploadPayload(
  prefix: string,
  visibility: 'public' | 'private' = 'private',
): UploadFileBody {
  return {
    fileName: `${prefix}-${Date.now()}.png`,
    mimeType: 'image/png',
    visibility,
    base64Data: SAMPLE_PNG_BASE64,
  };
}

/**
 * Prompts the user to pick an image or PDF on Web via a hidden file input,
 * or falls back to a valid sample PNG payload in environments without DOM file pickers.
 */
export async function pickUploadFilePayload(
  fallbackPrefix: string,
  visibility: 'public' | 'private' = 'private',
  accept = 'image/jpeg,image/png,image/webp,application/pdf',
): Promise<UploadFileBody | null> {
  if (Platform.OS !== 'web') {
    return buildSampleUploadPayload(fallbackPrefix, visibility);
  }

  const globalObj = globalThis as unknown as {
    document?: { createElement: (tag: string) => BrowserFileInputLike };
    FileReader?: new () => BrowserFileReaderLike;
  };

  if (!globalObj.document || !globalObj.FileReader) {
    return buildSampleUploadPayload(fallbackPrefix, visibility);
  }

  const FileReaderCtor = globalObj.FileReader;
  const input = globalObj.document.createElement('input');
  input.type = 'file';
  input.accept = accept;

  return new Promise<UploadFileBody | null>((resolve) => {
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }

      const reader = new FileReaderCtor();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIndex = result.indexOf(',');
        const base64Data = commaIndex >= 0 ? result.slice(commaIndex + 1) : result;
        if (!base64Data) {
          resolve(null);
          return;
        }
        resolve({
          fileName: file.name || `${fallbackPrefix}.png`,
          mimeType: normalizeMimeType(file.type),
          visibility,
          base64Data,
        });
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    };

    input.click();
  });
}
