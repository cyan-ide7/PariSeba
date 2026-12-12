import { z } from 'zod';
import { AdminSubRoleSchema, UserStatusSchema, UserSummarySchema } from './auth.js';

export const AdminLoginBodySchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
});
export type AdminLoginBody = z.infer<typeof AdminLoginBodySchema>;

export const AdminLoginResponseSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  user: UserSummarySchema,
  adminRoles: z.array(AdminSubRoleSchema),
});
export type AdminLoginResponse = z.infer<typeof AdminLoginResponseSchema>;

export const AdminUserSummarySchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  status: UserStatusSchema,
  roles: z.array(AdminSubRoleSchema),
  createdAt: z.string().datetime(),
});
export type AdminUserSummary = z.infer<typeof AdminUserSummarySchema>;

export const CreateAdminUserBodySchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  roles: z.array(AdminSubRoleSchema).min(1),
});
export type CreateAdminUserBody = z.infer<typeof CreateAdminUserBodySchema>;

export const UpdateAdminUserBodySchema = z.object({
  status: UserStatusSchema.optional(),
  roles: z.array(AdminSubRoleSchema).min(1).optional(),
});
export type UpdateAdminUserBody = z.infer<typeof UpdateAdminUserBodySchema>;

export const AdminUserListResponseSchema = z.object({
  items: z.array(AdminUserSummarySchema),
  total: z.number().int().nonnegative(),
});
export type AdminUserListResponse = z.infer<typeof AdminUserListResponseSchema>;

export const AdminUserResponseSchema = z.object({
  user: AdminUserSummarySchema,
});
export type AdminUserResponse = z.infer<typeof AdminUserResponseSchema>;

export const AuditLogEntrySchema = z.object({
  id: z.string().uuid(),
  actorUserId: z.string().uuid().nullable(),
  actorRole: z.string(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().nullable(),
  metadata: z.unknown(),
  requestId: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type AuditLogEntry = z.infer<typeof AuditLogEntrySchema>;

export const AuditLogListResponseSchema = z.object({
  items: z.array(AuditLogEntrySchema),
  total: z.number().int().nonnegative(),
});
export type AuditLogListResponse = z.infer<typeof AuditLogListResponseSchema>;
