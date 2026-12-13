import { AdminAssignBookingBodySchema, ProviderOnlineBodySchema } from '@pariseva/shared';
import { Router, type Request } from 'express';
import { requireAdminRole, requireAuth, requireRole } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import { sendAndPersistNotification, type PushSender } from '../../services/notifications.js';
import type { TrackingRealtimeEmitter } from '../../services/realtime.js';
import { formatActorRole, getRequestId, UuidParamSchema } from '../../services/requestHelpers.js';

export interface DispatchRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  pushSender: PushSender;
  jwtSecret: string;
  realtime?: TrackingRealtimeEmitter;
}

export function createDispatchRouter(deps: DispatchRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, pushSender, jwtSecret, realtime } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });
  const requireProvider = requireRole('provider');
  const requireOps = requireAdminRole('operations', 'super_admin');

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

  router.post('/provider/online', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = ProviderOnlineBodySchema.parse(req.body);
      const result = await domainStore.setProviderOnline(req.auth.userId, body.isOnline);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/provider/jobs', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const jobs = await domainStore.listProviderJobs(req.auth.userId);
      res.status(200).json(jobs);
    } catch (error) {
      next(error);
    }
  });

  router.get('/provider/jobs/:id', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const bookingId = UuidParamSchema.parse(req.params.id);
      const job = await domainStore.getProviderJobDetail(req.auth.userId, bookingId);
      res.status(200).json(job);
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/provider/jobs/:id/accept',
    authenticate,
    requireProvider,
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const bookingId = UuidParamSchema.parse(req.params.id);
        const booking = await domainStore.acceptProviderJob(req.auth.userId, bookingId);

        realtime?.emitBookingStatus(booking.id, {
          bookingId: booking.id,
          status: booking.status,
          updatedAt: new Date().toISOString(),
        });

        await sendAndPersistNotification({
          store: domainStore,
          pushSender,
          userId: booking.customerId,
          title: 'Partner Assigned',
          body: `A service partner has accepted your booking ${booking.bookingCode}.`,
          data: {
            type: 'booking_assigned',
            bookingId: booking.id,
            providerId: req.auth.userId,
          },
        });

        res.status(200).json(booking);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/provider/jobs/:id/decline',
    authenticate,
    requireProvider,
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const bookingId = UuidParamSchema.parse(req.params.id);
        const result = await domainStore.declineProviderJob(req.auth.userId, bookingId);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get('/provider/schedule', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const schedule = await domainStore.listProviderSchedule(req.auth.userId);
      res.status(200).json(schedule);
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/dispatch/unassigned', authenticate, requireOps, async (_req, res, next) => {
    try {
      const bookings = await domainStore.listUnassignedBookings();
      res.status(200).json(bookings);
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/bookings/:id/assign', authenticate, requireOps, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const bookingId = UuidParamSchema.parse(req.params.id);
      const body = AdminAssignBookingBodySchema.parse(req.body);

      const { booking, previousProviderId } = await domainStore.adminAssignBooking({
        bookingId,
        providerId: body.providerId,
        actorUserId: req.auth.userId,
        reason: body.reason,
      });

      await logAudit(req, 'ADMIN_BOOKING_ASSIGNED', 'booking', booking.id, {
        providerId: body.providerId,
        previousProviderId,
        reason: body.reason ?? null,
      });

      realtime?.emitBookingStatus(booking.id, {
        bookingId: booking.id,
        status: booking.status,
        updatedAt: new Date().toISOString(),
      });

      const notifyTasks: Array<Promise<unknown>> = [
        sendAndPersistNotification({
          store: domainStore,
          pushSender,
          userId: body.providerId,
          title: 'New Job Assigned',
          body: `Operations assigned booking ${booking.bookingCode} (${booking.slotDate} ${booking.slotStart}) to you.`,
          data: { type: 'admin_booking_assigned', bookingId: booking.id },
        }),
        sendAndPersistNotification({
          store: domainStore,
          pushSender,
          userId: booking.customerId,
          title: 'Partner Assigned',
          body: `Your booking ${booking.bookingCode} has been assigned to a verified service partner.`,
          data: { type: 'booking_assigned', bookingId: booking.id, providerId: body.providerId },
        }),
      ];

      if (previousProviderId && previousProviderId !== body.providerId) {
        notifyTasks.push(
          sendAndPersistNotification({
            store: domainStore,
            pushSender,
            userId: previousProviderId,
            title: 'Booking Reassigned',
            body: `Booking ${booking.bookingCode} has been reassigned by operations.`,
            data: { type: 'booking_reassigned', bookingId: booking.id },
          }),
        );
      }

      await Promise.all(notifyTasks);

      res.status(200).json(booking);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
