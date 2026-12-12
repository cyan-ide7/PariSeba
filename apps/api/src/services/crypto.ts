import {
  AdminSubRoleSchema,
  PrimaryRoleSchema,
  type AdminSubRole,
  type PrimaryRole,
} from '@pariseva/shared';
import { SignJWT, jwtVerify } from 'jose';
import {
  createHash,
  randomBytes,
  randomInt,
  scrypt as nodeScrypt,
  timingSafeEqual,
} from 'node:crypto';
import { z } from 'zod';

const SCRYPT_KEY_LENGTH = 64;

export interface AccessTokenPayload {
  sub: string;
  role: PrimaryRole;
  adminRoles: AdminSubRole[];
}

const JwtPayloadSchema = z.object({
  sub: z.string().uuid(),
  role: PrimaryRoleSchema,
  adminRoles: z.array(AdminSubRoleSchema),
});

function deriveScryptKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    nodeScrypt(password, salt, SCRYPT_KEY_LENGTH, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

/**
 * Hashes a plaintext password using Node's scrypt with a random 16-byte salt.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = await deriveScryptKey(password, salt);
  return `${salt}:${derivedKey.toString('hex')}`;
}

/**
 * Verifies a plaintext password against a stored `salt:hash` scrypt string.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }

  const expectedBuffer = Buffer.from(expectedHex, 'hex');
  if (expectedBuffer.length !== SCRYPT_KEY_LENGTH) {
    return false;
  }

  const derivedBuffer = await deriveScryptKey(password, salt);
  return timingSafeEqual(derivedBuffer, expectedBuffer);
}

/**
 * Computes a SHA-256 hex digest for OTPs and refresh tokens.
 */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Timing-safe comparison for two equal-length hex digests.
 */
export function verifySha256Hex(value: string, expectedHash: string): boolean {
  const actualBuffer = Buffer.from(sha256Hex(value), 'hex');
  const expectedBuffer = Buffer.from(expectedHash, 'hex');
  if (actualBuffer.length !== expectedBuffer.length) {
    return false;
  }
  return timingSafeEqual(actualBuffer, expectedBuffer);
}

/**
 * Generates a cryptographically random 6-digit numeric OTP.
 */
export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/**
 * Generates a cryptographically random 48-byte hex refresh token.
 */
export function generateRefreshToken(): string {
  return randomBytes(48).toString('hex');
}

/**
 * Signs a short-lived (15m) HS256 JWT access token.
 */
export async function signAccessToken(
  payload: AccessTokenPayload,
  secret: string,
): Promise<string> {
  const secretKey = new TextEncoder().encode(secret);
  return new SignJWT({
    role: payload.role,
    adminRoles: payload.adminRoles,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(secretKey);
}

/**
 * Verifies an HS256 JWT access token and validates its payload structure.
 */
export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<AccessTokenPayload> {
  const secretKey = new TextEncoder().encode(secret);
  const { payload } = await jwtVerify(token, secretKey, {
    algorithms: ['HS256'],
  });
  return JwtPayloadSchema.parse(payload);
}
