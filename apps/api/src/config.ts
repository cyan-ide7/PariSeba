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
    SEED_ADMIN_EMAIL: z.string().trim().email().default('admin@pariseva.local'),
    SEED_ADMIN_PASSWORD: z.string().min(8).default('Admin@12345'),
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

    return {
      ...data,
      JWT_SECRET: data.JWT_SECRET ?? DEV_JWT_SECRET_FALLBACK,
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
