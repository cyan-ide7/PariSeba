import {
  BookingStatusSchema,
  CreateBookingBodySchema,
  CreateSlotRuleBodySchema,
} from '@pariseva/shared';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { requireAdminRole, requireAuth } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import type { JobQueue } from '../../services/jobs.js';
import { formatActorRole, getRequestId } from '../../services/requestHelpers.js';

const ListAdminBookingsQuerySchema = z.object({
  status: BookingStatusSchema.optional(),
});

export interface AdminBookingsRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  jwtSecret: string;
  jobQueue?: JobQueue;
}

export function createAdminBookingsRouter(deps: AdminBookingsRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, jwtSecret, jobQueue } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });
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

  router.get('/slot-rules', authenticate, requireOps, async (_req, res, next) => {
    try {
      const rules = await domainStore.listSlotRules();
      res.status(200).json(rules);
    } catch (error) {
      next(error);
    }
  });

  router.post('/slot-rules', authenticate, requireOps, async (req, res, next) => {
    try {
      const body = CreateSlotRuleBodySchema.parse(req.body);
      const created = await domainStore.createSlotRule(body);
      await logAudit(req, 'ADMIN_SLOT_RULE_CREATED', 'slot_rule', created.id, body);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  router.get('/bookings', authenticate, requireOps, async (req, res, next) => {
    try {
      const { status } = ListAdminBookingsQuerySchema.parse(req.query);
      const bookings = await domainStore.listAdminBookings(status);
      res.status(200).json(bookings);
    } catch (error) {
      next(error);
    }
  });

  router.post('/bookings', authenticate, requireOps, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = CreateBookingBodySchema.parse(req.body);

      let targetCustomerId = body.customerId;
      if (!targetCustomerId) {
        const address = await domainStore.getAddressById(body.addressId);
        if (!address) {
          throw new HttpError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
        }
        targetCustomerId = address.customerId;
      } else {
        const customer = await authStore.findUserById(targetCustomerId);
        if (!customer || customer.primaryRole !== 'customer') {
          throw new HttpError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found');
        }
      }

      const booking = await domainStore.createBooking({
        customerId: targetCustomerId,
        createdByAdminId: req.auth.userId,
        body,
      });

      await jobQueue?.enqueue('dispatch.booking', { bookingId: booking.id });
      await jobQueue?.enqueue(
        'dispatch.renotify',
        { bookingId: booking.id },
        { delaySeconds: 120 },
      );

      await logAudit(req, 'ADMIN_BOOKING_CREATED', 'booking', booking.id, {
        bookingCode: booking.bookingCode,
        customerId: targetCustomerId,
        totalPaise: booking.totalPaise,
      });

      res.status(201).json(booking);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
