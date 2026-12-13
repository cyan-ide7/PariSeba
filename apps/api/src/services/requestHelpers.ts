import type { AdminSubRole } from '@pariseva/shared';
import type { Request } from 'express';
import { z } from 'zod';

export const UuidParamSchema = z.string().uuid();

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export function formatActorRole(roles: AdminSubRole[]): string {
  return roles.length > 0 ? roles.join(',') : 'admin';
}

export function getRequestId(req: Request): string | null {
  if (req.id !== undefined && req.id !== null) {
    return String(req.id);
  }
  const header = req.headers['x-request-id'];
  return typeof header === 'string' && header.length > 0 ? header : null;
}
