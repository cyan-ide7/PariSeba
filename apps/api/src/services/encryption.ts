import type { ProviderDocType } from '@pariseva/shared';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

const AES_GCM_ALGO = 'aes-256-gcm';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const ENCRYPTED_PREFIX = 'v1';

function deriveAesKey(secret: string): Buffer {
  return createHash('sha256').update(`pariseva-enc:${secret}`).digest();
}

function deriveHmacKey(secret: string): Buffer {
  return createHash('sha256').update(`pariseva-file-url:${secret}`).digest();
}

/**
 * Encrypts sensitive PII/financial text (Aadhaar, PAN, bank account, UPI) using AES-256-GCM.
 */
export function encryptSensitive(plaintext: string, secret: string): string {
  const key = deriveAesKey(secret);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(AES_GCM_ALGO, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    ENCRYPTED_PREFIX,
    iv.toString('base64url'),
    authTag.toString('base64url'),
    ciphertext.toString('base64url'),
  ].join(':');
}

/**
 * Decrypts an AES-256-GCM payload produced by `encryptSensitive`.
 */
export function decryptSensitive(encrypted: string, secret: string): string {
  const parts = encrypted.split(':');
  if (parts.length !== 4 || parts[0] !== ENCRYPTED_PREFIX) {
    throw new Error('Invalid encrypted payload format');
  }

  const [, ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || dataB64 === undefined) {
    throw new Error('Malformed encrypted payload');
  }

  const iv = Buffer.from(ivB64, 'base64url');
  const authTag = Buffer.from(tagB64, 'base64url');
  const ciphertext = Buffer.from(dataB64, 'base64url');

  if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
    throw new Error('Invalid cipher parameters');
  }

  const key = deriveAesKey(secret);
  const decipher = createDecipheriv(AES_GCM_ALGO, key, iv);
  decipher.setAuthTag(authTag);

  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

/**
 * Masks an identity/KYC document number leaving only the trailing 4 characters visible.
 */
export function maskDocumentNumber(_docType: ProviderDocType, rawNumber: string): string {
  const compact = rawNumber.replace(/\s+/g, '');
  if (compact.length <= 4) {
    return `${'*'.repeat(Math.max(1, compact.length - 1))}${compact.slice(-1)}`;
  }
  const maskedPrefix = 'X'.repeat(compact.length - 4);
  return `${maskedPrefix}${compact.slice(-4)}`;
}

/**
 * Masks a bank account number and returns its trailing 4 digits.
 */
export function maskBankAccountNumber(accountNumber: string): {
  last4: string;
  masked: string;
} {
  const compact = accountNumber.replace(/\s+/g, '');
  const last4 = compact.slice(-4);
  const masked = `${'X'.repeat(Math.max(0, compact.length - 4))}${last4}`;
  return { last4, masked };
}

/**
 * Masks a UPI ID while preserving domain and leading characters for recognition.
 */
export function maskUpiId(upiId: string): string {
  const trimmed = upiId.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) {
    return maskDocumentNumber('bank_proof', trimmed);
  }
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export interface SignedFileUrlResult {
  token: string;
  expiresAt: string;
  url: string;
}

/**
 * Generates an HMAC-SHA256 signed, short-lived access token and relative URL for private files.
 */
export function signFileUrl(input: {
  fileId: string;
  secret: string;
  expiresInSeconds?: number;
  nowMs?: number;
}): SignedFileUrlResult {
  const ttlSeconds = input.expiresInSeconds ?? 300;
  const nowMs = input.nowMs ?? Date.now();
  const exp = Math.floor(nowMs / 1000) + ttlSeconds;

  const payloadB64 = Buffer.from(JSON.stringify({ fileId: input.fileId, exp }), 'utf8').toString(
    'base64url',
  );
  const signature = createHmac('sha256', deriveHmacKey(input.secret))
    .update(payloadB64)
    .digest('base64url');
  const token = `${payloadB64}.${signature}`;

  return {
    token,
    expiresAt: new Date(exp * 1000).toISOString(),
    url: `/v1/files/${input.fileId}?token=${encodeURIComponent(token)}`,
  };
}

/**
 * Verifies an HMAC-signed file access token against the expected file ID and current timestamp.
 */
export function verifyFileToken(
  token: string,
  expectedFileId: string,
  secret: string,
  nowMs: number = Date.now(),
): boolean {
  const dotIndex = token.indexOf('.');
  if (dotIndex <= 0) {
    return false;
  }

  const payloadB64 = token.slice(0, dotIndex);
  const signatureB64 = token.slice(dotIndex + 1);
  if (!payloadB64 || !signatureB64) {
    return false;
  }

  const expectedSig = createHmac('sha256', deriveHmacKey(secret)).update(payloadB64).digest();
  const actualSig = Buffer.from(signatureB64, 'base64url');

  if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      fileId?: unknown;
      exp?: unknown;
    };
    if (parsed.fileId !== expectedFileId || typeof parsed.exp !== 'number') {
      return false;
    }
    return parsed.exp * 1000 > nowMs;
  } catch {
    return false;
  }
}
