import { PhoneSchema } from '@pariseva/shared';
import { cert, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AppConfig } from '../config.js';
import type { AppLogger } from '../logger.js';
import { HttpError } from '../middleware/errorHandler.js';

export interface FirebaseVerifiedPhoneIdentity {
  uid: string;
  phoneNumber: string;
}

export interface FirebaseIdTokenVerifier {
  verifyPhoneIdToken(idToken: string): Promise<FirebaseVerifiedPhoneIdentity>;
}

export interface FirebaseCredentialsConfig {
  projectId?: string;
  clientEmail?: string;
  privateKey?: string;
  serviceAccountJson?: string;
}

function normalizePrivateKey(key: string): string {
  return key.includes('\\n') ? key.replace(/\\n/g, '\n') : key;
}

export function resolveFirebaseServiceAccount(
  creds: FirebaseCredentialsConfig,
): ServiceAccount | null {
  if (creds.serviceAccountJson) {
    const raw = creds.serviceAccountJson.trim();
    let jsonText: string;
    if (raw.startsWith('{')) {
      jsonText = raw;
    } else {
      const candidatePath = existsSync(raw) ? raw : resolve(process.cwd(), '../../', raw);
      jsonText = readFileSync(candidatePath, 'utf8');
    }
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const projectId =
      typeof parsed.project_id === 'string'
        ? parsed.project_id
        : typeof parsed.projectId === 'string'
          ? parsed.projectId
          : undefined;
    const clientEmail =
      typeof parsed.client_email === 'string'
        ? parsed.client_email
        : typeof parsed.clientEmail === 'string'
          ? parsed.clientEmail
          : undefined;
    const privateKeyRaw =
      typeof parsed.private_key === 'string'
        ? parsed.private_key
        : typeof parsed.privateKey === 'string'
          ? parsed.privateKey
          : undefined;

    if (!projectId || !clientEmail || !privateKeyRaw) {
      throw new Error(
        'FIREBASE_SERVICE_ACCOUNT_JSON must contain project_id, client_email, and private_key',
      );
    }

    return {
      projectId,
      clientEmail,
      privateKey: normalizePrivateKey(privateKeyRaw),
    };
  }

  if (creds.projectId && creds.clientEmail && creds.privateKey) {
    return {
      projectId: creds.projectId,
      clientEmail: creds.clientEmail,
      privateKey: normalizePrivateKey(creds.privateKey),
    };
  }

  return null;
}

const FIREBASE_APP_NAME = 'pariseva-phone-auth';

/** Verifies Firebase Phone Auth ID tokens using Firebase Admin SDK. */
export class FirebaseAdminTokenVerifier implements FirebaseIdTokenVerifier {
  private readonly app: App;

  constructor(
    serviceAccount: ServiceAccount,
    private readonly logger: AppLogger,
  ) {
    const existing = getApps().find((candidate) => candidate.name === FIREBASE_APP_NAME);
    this.app =
      existing ??
      initializeApp(
        {
          credential: cert(serviceAccount),
        },
        FIREBASE_APP_NAME,
      );
  }

  async verifyPhoneIdToken(idToken: string): Promise<FirebaseVerifiedPhoneIdentity> {
    let decoded;
    try {
      decoded = await getAuth(this.app).verifyIdToken(idToken, true);
    } catch (err) {
      this.logger.warn({ err }, 'Firebase ID token verification failed');
      throw new HttpError(
        401,
        'INVALID_FIREBASE_TOKEN',
        'Invalid or expired Firebase verification token. Please request a new OTP.',
      );
    }

    if (!decoded.phone_number) {
      throw new HttpError(
        401,
        'FIREBASE_PHONE_MISSING',
        'Verified Firebase account does not include a phone number.',
      );
    }

    const parsedPhone = PhoneSchema.safeParse(decoded.phone_number);
    if (!parsedPhone.success) {
      throw new HttpError(
        400,
        'INVALID_PHONE_NUMBER',
        'Phone number must be a valid +91 Indian mobile number.',
      );
    }

    return {
      uid: decoded.uid,
      phoneNumber: parsedPhone.data,
    };
  }
}

export function createFirebaseTokenVerifier(
  config: Pick<
    AppConfig,
    | 'FIREBASE_PROJECT_ID'
    | 'FIREBASE_CLIENT_EMAIL'
    | 'FIREBASE_PRIVATE_KEY'
    | 'FIREBASE_SERVICE_ACCOUNT_JSON'
  >,
  logger: AppLogger,
): FirebaseIdTokenVerifier | undefined {
  const serviceAccount = resolveFirebaseServiceAccount({
    projectId: config.FIREBASE_PROJECT_ID,
    clientEmail: config.FIREBASE_CLIENT_EMAIL,
    privateKey: config.FIREBASE_PRIVATE_KEY,
    serviceAccountJson: config.FIREBASE_SERVICE_ACCOUNT_JSON,
  });

  if (!serviceAccount) {
    return undefined;
  }

  return new FirebaseAdminTokenVerifier(serviceAccount, logger);
}
