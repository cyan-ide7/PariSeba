import { z } from 'zod';

export const HealthStatusSchema = z.enum(['ok', 'degraded']);

export const DatabaseStatusSchema = z.enum(['connected', 'disconnected']);

export const HealthResponseSchema = z.object({
  status: HealthStatusSchema,
  service: z.string(),
  version: z.string(),
  timestamp: z.string().datetime(),
  database: DatabaseStatusSchema,
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export function formatHealthStatus(
  health: HealthResponse | null,
  error: string | null,
): 'OK' | 'DEGRADED' | 'ERROR' | 'CHECKING...' {
  if (error) return 'ERROR';
  if (!health) return 'CHECKING...';
  return health.status === 'ok' ? 'OK' : 'DEGRADED';
}
