import { config as loadDotenv } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const envCandidates = [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')];

for (const candidate of envCandidates) {
  if (existsSync(candidate)) {
    loadDotenv({ path: candidate });
    break;
  }
}

const DEV_JWT_SECRET_FALLBACK = 'pariseva_local_dev_jwt_secret_change_in_prod_32chars';

const optionalNonEmpty = z
  .string()
  .trim()
  .transform((val) => (val.length > 0 ? val : undefined))
  .optional();

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().positive().default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    DATABASE_URL: z
      .string()
      .min(1)
      .default('postgresql://pariseva:pariseva_dev_password@localhost:5432/pariseva?schema=public'),
    SMTP_HOST: z.string().default('localhost'),
    SMTP_PORT: z.coerce.number().int().positive().default(1025),
    JWT_SECRET: z.string().min(16).optional(),
    ENCRYPTION_KEY: z.string().min(16).optional(),
    UPLOAD_DIR: z.string().trim().min(1).default('./uploads'),
    SEED_ADMIN_EMAIL: z.string().trim().email().default('admin@pariseva.local'),
    SEED_ADMIN_PASSWORD: z.string().min(8).default('Admin@12345'),

    // OTP delivery: log | in_app | telegram | 2factor | textbelt | webhook | firebase
    OTP_PROVIDER: z
      .enum(['log', 'in_app', 'telegram', '2factor', 'textbelt', 'webhook', 'firebase'])
      .default('log'),
    FIREBASE_PROJECT_ID: optionalNonEmpty,
    FIREBASE_CLIENT_EMAIL: optionalNonEmpty,
    FIREBASE_PRIVATE_KEY: optionalNonEmpty,
    FIREBASE_SERVICE_ACCOUNT_JSON: optionalNonEmpty,
    TELEGRAM_BOT_TOKEN: optionalNonEmpty,
    TELEGRAM_CHAT_ID: optionalNonEmpty,
    TWOFACTOR_API_KEY: optionalNonEmpty,
    TWOFACTOR_TEMPLATE: optionalNonEmpty,
    TEXTBELT_API_KEY: optionalNonEmpty,
    TEXTBELT_URL: z.string().url().default('https://textbelt.com/text'),
    OTP_WEBHOOK_URL: z
      .string()
      .trim()
      .optional()
      .transform((val) => (val && val.length > 0 ? val : undefined))
      .refine((val) => !val || /^https?:\/\/.+/.test(val), {
        message: 'OTP_WEBHOOK_URL must be a valid http(s) URL',
      }),
    OTP_WEBHOOK_SECRET: optionalNonEmpty,

    // Push notifications (defaults to Expo Push API in production, log in dev/test)
    PUSH_PROVIDER: z.enum(['log', 'expo']).optional(),
    EXPO_ACCESS_TOKEN: optionalNonEmpty,

    // Reverse proxy & Auth rate limits
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(15),
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60 * 1000),
  })
  .transform((data, ctx) => {
    if (data.NODE_ENV === 'production' && !data.JWT_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET is required in production and must be at least 16 characters',
      });
      return z.NEVER;
    }

    if (data.NODE_ENV === 'production' && data.JWT_SECRET === DEV_JWT_SECRET_FALLBACK) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET must be changed from the local development default in production',
      });
      return z.NEVER;
    }

    if (
      data.NODE_ENV === 'production' &&
      data.CORS_ORIGIN.split(',')
        .map((o) => o.trim())
        .includes('*')
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ORIGIN'],
        message: 'CORS_ORIGIN cannot contain wildcard (*) in production',
      });
      return z.NEVER;
    }

    if (data.OTP_PROVIDER === 'telegram' && (!data.TELEGRAM_BOT_TOKEN || !data.TELEGRAM_CHAT_ID)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TELEGRAM_BOT_TOKEN'],
        message: 'TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are required when OTP_PROVIDER=telegram',
      });
      return z.NEVER;
    }

    if (data.OTP_PROVIDER === '2factor' && !data.TWOFACTOR_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TWOFACTOR_API_KEY'],
        message: 'TWOFACTOR_API_KEY is required when OTP_PROVIDER=2factor',
      });
      return z.NEVER;
    }

    if (data.OTP_PROVIDER === 'textbelt' && !data.TEXTBELT_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TEXTBELT_API_KEY'],
        message: 'TEXTBELT_API_KEY is required when OTP_PROVIDER=textbelt',
      });
      return z.NEVER;
    }

    if (data.OTP_PROVIDER === 'webhook' && !data.OTP_WEBHOOK_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['OTP_WEBHOOK_URL'],
        message: 'OTP_WEBHOOK_URL is required when OTP_PROVIDER=webhook',
      });
      return z.NEVER;
    }

    if (
      data.OTP_PROVIDER === 'firebase' &&
      !data.FIREBASE_SERVICE_ACCOUNT_JSON &&
      (!data.FIREBASE_PROJECT_ID || !data.FIREBASE_CLIENT_EMAIL || !data.FIREBASE_PRIVATE_KEY)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['FIREBASE_PROJECT_ID'],
        message:
          'FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY are required when OTP_PROVIDER=firebase',
      });
      return z.NEVER;
    }

    const jwtSecret = data.JWT_SECRET ?? DEV_JWT_SECRET_FALLBACK;
    return {
      ...data,
      JWT_SECRET: jwtSecret,
      ENCRYPTION_KEY: data.ENCRYPTION_KEY ?? jwtSecret,
      PUSH_PROVIDER: data.PUSH_PROVIDER ?? (data.NODE_ENV === 'production' ? 'expo' : 'log'),
    };
  });

export type AppConfig = z.infer<typeof EnvSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
  }
  return parsed.data;
}
