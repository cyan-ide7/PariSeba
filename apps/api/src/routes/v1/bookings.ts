import {
  CancelBookingBodySchema,
  CreateBookingBodySchema,
  ReassignRequestBodySchema,
  RescheduleBookingBodySchema,
} from '@pariseva/shared';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import type { JobQueue } from '../../services/jobs.js';
import { sendAndPersistNotification, type PushSender } from '../../services/notifications.js';
import type { TrackingRealtimeEmitter } from '../../services/realtime.js';
import { UuidParamSchema } from '../../services/requestHelpers.js';

const SlotsQuerySchema = z.object({
  areaId: z.string().uuid(),
  categoryId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export interface BookingsRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  jwtSecret: string;
  jobQueue?: JobQueue;
  pushSender?: PushSender;
  realtime?: TrackingRealtimeEmitter;
}

export function createBookingsRouter(deps: BookingsRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, jwtSecret, jobQueue, pushSender, realtime } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });
  const requireCustomer = requireRole('customer');

  router.get('/slots', async (req, res, next) => {
    try {
      const { areaId, categoryId, date } = SlotsQuerySchema.parse(req.query);
      const slots = await domainStore.listAvailableSlots(areaId, categoryId, date);
      res.status(200).json(slots);
    } catch (error) {
      next(error);
    }
  });

  router.post('/bookings', authenticate, requireCustomer, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = CreateBookingBodySchema.parse(req.body);
      const booking = await domainStore.createBooking({
        customerId: req.auth.userId,
        body,
      });
      await jobQueue?.enqueue('dispatch.booking', { bookingId: booking.id });
      await jobQueue?.enqueue(
        'dispatch.renotify',
        { bookingId: booking.id },
        { delaySeconds: 120 },
      );
      res.status(201).json(booking);
    } catch (error) {
      next(error);
    }
  });

  router.get('/bookings', authenticate, requireCustomer, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const list = await domainStore.listCustomerBookings(req.auth.userId);
      res.status(200).json(list);
    } catch (error) {
      next(error);
    }
  });

  router.get('/bookings/:id', authenticate, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const bookingId = UuidParamSchema.parse(req.params.id);
      const booking = await domainStore.getBookingDetail(bookingId, req.auth.role);
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }

      const isAdminOps =
        req.auth.role === 'admin' &&
        (req.auth.adminRoles.includes('operations') ||
          req.auth.adminRoles.includes('support') ||
          req.auth.adminRoles.includes('super_admin'));

      if (
        booking.customerId !== req.auth.userId &&
        booking.providerId !== req.auth.userId &&
        !isAdminOps
      ) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this booking');
      }

      res.status(200).json(booking);
    } catch (error) {
      next(error);
    }
  });

  router.post('/bookings/:id/cancel', authenticate, requireCustomer, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const bookingId = UuidParamSchema.parse(req.params.id);
      const body = CancelBookingBodySchema.parse(req.body);
      const cancelled = await domainStore.cancelBooking({
        bookingId,
        actorUserId: req.auth.userId,
        reason: body.reason,
      });
      realtime?.emitBookingStatus(cancelled.id, {
        bookingId: cancelled.id,
        status: cancelled.status,
        updatedAt: new Date().toISOString(),
      });
      res.status(200).json(cancelled);
    } catch (error) {
      next(error);
    }
  });

  router.post('/bookings/:id/reschedule', authenticate, requireCustomer, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const bookingId = UuidParamSchema.parse(req.params.id);
      const body = RescheduleBookingBodySchema.parse(req.body);
      const rescheduled = await domainStore.rescheduleBooking({
        bookingId,
        actorUserId: req.auth.userId,
        slotDate: body.slotDate,
        slotStart: body.slotStart,
        slotEnd: body.slotEnd,
      });
      res.status(200).json(rescheduled);
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/bookings/:id/reassign-request',
    authenticate,
    requireCustomer,
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const bookingId = UuidParamSchema.parse(req.params.id);
        const body = ReassignRequestBodySchema.parse(req.body ?? {});

        const { booking, previousProviderId } = await domainStore.requestBookingReassign({
          bookingId,
          actorUserId: req.auth.userId,
          reason: body.reason,
          excludeCurrentProvider: body.excludeCurrentProvider,
        });

        realtime?.emitBookingStatus(booking.id, {
          bookingId: booking.id,
          status: booking.status,
          updatedAt: new Date().toISOString(),
        });

        if (previousProviderId && pushSender) {
          await sendAndPersistNotification({
            store: domainStore,
            pushSender,
            userId: previousProviderId,
            title: 'Booking Reopened',
            body: `Customer requested a different partner for booking ${booking.bookingCode}.`,
            data: { type: 'booking_reassigned_by_customer', bookingId: booking.id },
          });
        }

        const excludeProviderIds =
          body.excludeCurrentProvider && previousProviderId ? [previousProviderId] : undefined;
        await jobQueue?.enqueue('dispatch.booking', {
          bookingId: booking.id,
          ...(excludeProviderIds ? { excludeProviderIds } : {}),
        });

        res.status(200).json(booking);
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
