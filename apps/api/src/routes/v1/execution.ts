import {
  CreateBookingExtraBodySchema,
  CreateChecklistBodySchema,
  CreateSosBodySchema,
  JobStatusUpdateBodySchema,
  LocationPingBodySchema,
  RespondBookingExtraBodySchema,
} from '@pariseva/shared';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { requireAdminRole, requireAuth, requireRole } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import { sendAndPersistNotification, type PushSender } from '../../services/notifications.js';
import type { TrackingRealtimeEmitter } from '../../services/realtime.js';
import { formatActorRole, getRequestId, UuidParamSchema } from '../../services/requestHelpers.js';

const ResolveSosBodySchema = z.object({
  status: z.enum(['acknowledged', 'resolved']).optional(),
});

const ChecklistQuerySchema = z.object({
  serviceId: z.string().uuid().optional(),
});

export interface ExecutionRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  pushSender: PushSender;
  jwtSecret: string;
  realtime?: TrackingRealtimeEmitter;
}

export function createExecutionRouter(deps: ExecutionRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, pushSender, jwtSecret, realtime } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });
  const requireProvider = requireRole('provider');
  const requireCustomer = requireRole('customer');
  const requireOps = requireAdminRole('operations', 'super_admin');
  const requireChecklistViewer = requireAdminRole('catalog', 'operations', 'super_admin');
  const requireCatalog = requireAdminRole('catalog', 'super_admin');

  async function logAudit(
    req: Request,
    action: string,
    targetType: string,
    targetId: string | null,
    metadata?: unknown,
  ) {
    if (!req.auth) return;
    await authStore.createAuditLog({
      actorUserId: req.auth.userId,
      actorRole: formatActorRole(req.auth.adminRoles),
      action,
      targetType,
      targetId,
      metadata: metadata ?? {},
      requestId: getRequestId(req),
    });
  }

  router.post(
    '/provider/jobs/:id/status',
    authenticate,
    requireProvider,
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const bookingId = UuidParamSchema.parse(req.params.id);
        const body = JobStatusUpdateBodySchema.parse(req.body);

        const updated = await domainStore.updateJobStatus({
          bookingId,
          providerId: req.auth.userId,
          body,
        });

        realtime?.emitBookingStatus(updated.id, {
          bookingId: updated.id,
          status: updated.status,
          updatedAt: new Date().toISOString(),
        });

        await sendAndPersistNotification({
          store: domainStore,
          pushSender,
          userId: updated.customerId,
          title: 'Booking Status Updated',
          body: `Your booking ${updated.bookingCode} is now ${updated.status.replace(/_/g, ' ')}.`,
          data: {
            type: 'booking_status_updated',
            bookingId: updated.id,
            status: updated.status,
          },
        });

        res.status(200).json(updated);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post('/provider/location', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = LocationPingBodySchema.parse(req.body);
      const recordedAt = body.recordedAt ? new Date(body.recordedAt) : new Date();

      const result = await domainStore.recordLocationPing({
        providerId: req.auth.userId,
        bookingId: body.bookingId,
        lat: body.lat,
        lng: body.lng,
        recordedAt,
      });

      realtime?.emitProviderLocation(body.bookingId, {
        bookingId: body.bookingId,
        providerId: req.auth.userId,
        lat: body.lat,
        lng: body.lng,
        recordedAt: recordedAt.toISOString(),
      });

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/bookings/:id/extras', authenticate, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const bookingId = UuidParamSchema.parse(req.params.id);
      const booking = await domainStore.getBookingDetail(bookingId);
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }

      const isAllowedAdmin =
        req.auth.role === 'admin' &&
        (req.auth.adminRoles.includes('operations') ||
          req.auth.adminRoles.includes('support') ||
          req.auth.adminRoles.includes('super_admin'));

      if (
        booking.customerId !== req.auth.userId &&
        booking.providerId !== req.auth.userId &&
        !isAllowedAdmin
      ) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this booking');
      }

      const extras = await domainStore.listBookingExtras(bookingId);
      res.status(200).json(extras);
    } catch (error) {
      next(error);
    }
  });

  router.post('/bookings/:id/extras', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const bookingId = UuidParamSchema.parse(req.params.id);
      const body = CreateBookingExtraBodySchema.parse(req.body);
      const extra = await domainStore.addBookingExtra({
        bookingId,
        providerId: req.auth.userId,
        body,
      });

      realtime?.emitBookingExtraUpdated(bookingId, {
        bookingId,
        extraId: extra.id,
        status: extra.status,
      });

      const booking = await domainStore.getBookingDetail(bookingId);
      if (booking) {
        await sendAndPersistNotification({
          store: domainStore,
          pushSender,
          userId: booking.customerId,
          title: 'Extra Work Approval Requested',
          body: `Partner proposed "${extra.title}" for booking ${booking.bookingCode}. Please approve or reject.`,
          data: { type: 'booking_extra_added', bookingId, extraId: extra.id },
        });
      }

      res.status(201).json(extra);
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/bookings/:id/extras/:extraId/respond',
    authenticate,
    requireCustomer,
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const bookingId = UuidParamSchema.parse(req.params.id);
        const extraId = UuidParamSchema.parse(req.params.extraId);
        const body = RespondBookingExtraBodySchema.parse(req.body);

        const extra = await domainStore.respondBookingExtra({
          bookingId,
          extraId,
          customerId: req.auth.userId,
          decision: body.decision,
        });

        realtime?.emitBookingExtraUpdated(bookingId, {
          bookingId,
          extraId: extra.id,
          status: extra.status,
        });

        const booking = await domainStore.getBookingDetail(bookingId);
        if (booking?.providerId) {
          await sendAndPersistNotification({
            store: domainStore,
            pushSender,
            userId: booking.providerId,
            title: `Extra Work ${body.decision === 'approved' ? 'Approved' : 'Rejected'}`,
            body: `Customer ${body.decision} "${extra.title}" for booking ${booking.bookingCode}.`,
            data: { type: 'booking_extra_responded', bookingId, extraId: extra.id },
          });
        }

        res.status(200).json(extra);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post('/sos', authenticate, requireRole('customer', 'provider'), async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = CreateSosBodySchema.parse(req.body);
      const alert = await domainStore.createSosAlert({
        bookingId: body.bookingId,
        userId: req.auth.userId,
        lat: body.lat,
        lng: body.lng,
        note: body.note,
      });
      res.status(201).json(alert);
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/sos', authenticate, requireOps, async (_req, res, next) => {
    try {
      const alerts = await domainStore.listSosAlerts();
      res.status(200).json(alerts);
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/sos/:id/resolve', authenticate, requireOps, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const sosId = UuidParamSchema.parse(req.params.id);
      const body = ResolveSosBodySchema.parse(req.body ?? {});
      const resolved = await domainStore.resolveSosAlert({
        sosId,
        resolverUserId: req.auth.userId,
        status: body.status,
      });
      await logAudit(req, 'ADMIN_SOS_RESOLVED', 'sos_alert', resolved.id, {
        status: resolved.status,
      });
      res.status(200).json(resolved);
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/checklists', authenticate, requireChecklistViewer, async (req, res, next) => {
    try {
      const { serviceId } = ChecklistQuerySchema.parse(req.query);
      const list = await domainStore.listChecklists(serviceId);
      res.status(200).json(list);
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/checklists', authenticate, requireCatalog, async (req, res, next) => {
    try {
      const body = CreateChecklistBodySchema.parse(req.body);
      const checklist = await domainStore.upsertChecklist(body);
      await logAudit(req, 'ADMIN_CHECKLIST_UPSERTED', 'checklist', checklist.id, body);
      res.status(201).json(checklist);
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/live-map', authenticate, requireOps, async (_req, res, next) => {
    try {
      const providers = await domainStore.listLiveMapProviders();
      res.status(200).json(providers);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
