import {
  CreateCouponBodySchema,
  CreateRatingBodySchema,
  CreateTicketActionBodySchema,
  CreateTicketBodySchema,
  CreateTicketMessageBodySchema,
  ModerateRatingBodySchema,
  PlatformSettingsSchema,
  TicketStatusSchema,
} from '@pariseva/shared';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { requireAdminRole, requireAuth, requireRole } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import { toCsv } from '../../repositories/domainHelpers.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import { sendAndPersistNotification, type PushSender } from '../../services/notifications.js';
import { formatActorRole, getRequestId, UuidParamSchema } from '../../services/requestHelpers.js';

const AdminRatingsQuerySchema = z.object({
  providerId: z.string().uuid().optional(),
});

const AdminTicketsQuerySchema = z.object({
  status: TicketStatusSchema.optional(),
});

const AssignTicketBodySchema = z.object({
  adminUserId: z.string().uuid().optional(),
});

const UpdateTicketStatusBodySchema = z.object({
  status: TicketStatusSchema,
});

const ReportSummaryQuerySchema = z.object({
  fromDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  toDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  format: z.enum(['json', 'csv']).optional(),
});

const CampaignPushBodySchema = z.object({
  title: z.string().trim().min(2).max(140),
  body: z.string().trim().min(2).max(500),
  targetRole: z.enum(['customer', 'provider']).optional(),
  areaId: z.string().uuid().optional(),
});

export interface EngagementRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  pushSender: PushSender;
  jwtSecret: string;
}

export function createEngagementRouter(deps: EngagementRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, pushSender, jwtSecret } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });
  const requireCustomer = requireRole('customer');
  const requireSupport = requireAdminRole('support', 'super_admin');
  const requireCatalog = requireAdminRole('catalog', 'super_admin');
  const requireOps = requireAdminRole('operations', 'super_admin');
  const requireReports = requireAdminRole('operations', 'finance', 'super_admin');
  const requireSuperAdmin = requireAdminRole('super_admin');
  const requireCampaignAdmin = requireAdminRole('super_admin', 'operations');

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

  // Ratings & Tiers
  router.post('/bookings/:id/rating', authenticate, requireCustomer, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const bookingId = UuidParamSchema.parse(req.params.id);
      const body = CreateRatingBodySchema.parse(req.body);
      const rating = await domainStore.createRating({
        bookingId,
        customerId: req.auth.userId,
        body,
      });
      res.status(201).json(rating);
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/ratings', authenticate, requireSupport, async (req, res, next) => {
    try {
      const { providerId } = AdminRatingsQuerySchema.parse(req.query);
      const ratings = await domainStore.listRatings(providerId);
      res.status(200).json(ratings);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/admin/ratings/:id', authenticate, requireSupport, async (req, res, next) => {
    try {
      const ratingId = UuidParamSchema.parse(req.params.id);
      const body = ModerateRatingBodySchema.parse(req.body);
      const updated = await domainStore.moderateRating({
        ratingId,
        isHidden: body.isHidden,
      });
      await logAudit(req, 'ADMIN_RATING_MODERATED', 'rating', updated.id, body);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  // Support Tickets
  router.get(
    '/tickets',
    authenticate,
    requireRole('customer', 'provider'),
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const tickets = await domainStore.listTickets({ userId: req.auth.userId });
        res.status(200).json(tickets);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/tickets',
    authenticate,
    requireRole('customer', 'provider'),
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const body = CreateTicketBodySchema.parse(req.body);
        const ticket = await domainStore.createTicket({
          userId: req.auth.userId,
          body,
        });
        res.status(201).json(ticket);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get('/tickets/:id', authenticate, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const ticketId = UuidParamSchema.parse(req.params.id);
      const isSupportAdmin =
        req.auth.role === 'admin' &&
        (req.auth.adminRoles.includes('support') || req.auth.adminRoles.includes('super_admin'));

      const ticket = await domainStore.getTicketDetail({
        ticketId,
        includeInternalNotes: isSupportAdmin,
      });
      if (!ticket) {
        throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
      }
      if (ticket.createdByUserId !== req.auth.userId && !isSupportAdmin) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this ticket');
      }
      res.status(200).json(ticket);
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/tickets/:id/messages',
    authenticate,
    requireRole('customer', 'provider'),
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const ticketId = UuidParamSchema.parse(req.params.id);
        const ticket = await domainStore.getTicketDetail({
          ticketId,
          includeInternalNotes: false,
        });
        if (!ticket) {
          throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
        }
        if (ticket.createdByUserId !== req.auth.userId) {
          throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this ticket');
        }
        const body = CreateTicketMessageBodySchema.parse(req.body);
        const message = await domainStore.addTicketMessage({
          ticketId,
          senderUserId: req.auth.userId,
          body: body.body,
          isInternalNote: false,
        });
        res.status(201).json(message);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get('/admin/tickets', authenticate, requireSupport, async (req, res, next) => {
    try {
      const { status } = AdminTicketsQuerySchema.parse(req.query);
      const tickets = await domainStore.listTickets({ status });
      res.status(200).json(tickets);
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/tickets/:id/assign', authenticate, requireSupport, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const ticketId = UuidParamSchema.parse(req.params.id);
      const body = AssignTicketBodySchema.parse(req.body ?? {});
      const updated = await domainStore.assignTicket({
        ticketId,
        adminUserId: body.adminUserId ?? req.auth.userId,
      });
      await logAudit(req, 'ADMIN_TICKET_ASSIGNED', 'ticket', updated.id, {
        assignedAdminId: updated.assignedAdminId,
      });
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/tickets/:id/reply', authenticate, requireSupport, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const ticketId = UuidParamSchema.parse(req.params.id);
      const body = CreateTicketMessageBodySchema.parse(req.body);
      const message = await domainStore.addTicketMessage({
        ticketId,
        senderUserId: req.auth.userId,
        body: body.body,
        isInternalNote: body.isInternalNote,
      });
      res.status(201).json(message);
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/tickets/:id/status', authenticate, requireSupport, async (req, res, next) => {
    try {
      const ticketId = UuidParamSchema.parse(req.params.id);
      const body = UpdateTicketStatusBodySchema.parse(req.body);
      const updated = await domainStore.updateTicketStatus({
        ticketId,
        status: body.status,
      });
      await logAudit(req, 'ADMIN_TICKET_STATUS_UPDATED', 'ticket', updated.id, body);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/admin/tickets/:id/actions',
    authenticate,
    requireSupport,
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const ticketId = UuidParamSchema.parse(req.params.id);
        const body = CreateTicketActionBodySchema.parse(req.body);
        const result = await domainStore.executeTicketAction({
          ticketId,
          actorAdminId: req.auth.userId,
          body,
        });
        await logAudit(req, 'ADMIN_TICKET_ACTION_EXECUTED', 'ticket', ticketId, {
          ...body,
          referenceId: result.referenceId,
        });
        res.status(200).json({ success: result.success });
      } catch (error) {
        next(error);
      }
    },
  );

  // Offers & Coupons
  router.get('/offers', async (_req, res, next) => {
    try {
      const offers = await domainStore.listOffers();
      res.status(200).json(offers);
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/coupons', authenticate, requireCatalog, async (_req, res, next) => {
    try {
      const coupons = await domainStore.listCoupons();
      res.status(200).json(coupons);
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/coupons', authenticate, requireCatalog, async (req, res, next) => {
    try {
      const body = CreateCouponBodySchema.parse(req.body);
      const coupon = await domainStore.createCoupon(body);
      await logAudit(req, 'ADMIN_COUPON_CREATED', 'coupon', coupon.id, body);
      res.status(201).json(coupon);
    } catch (error) {
      next(error);
    }
  });

  // Dashboard, Reports & Settings
  router.get('/admin/dashboard', authenticate, requireOps, async (_req, res, next) => {
    try {
      const summary = await domainStore.getDashboardSummary();
      res.status(200).json(summary);
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/reports/summary', authenticate, requireReports, async (req, res, next) => {
    try {
      const query = ReportSummaryQuerySchema.parse(req.query);
      const rows = await domainStore.getBusinessReportSummary({
        fromDate: query.fromDate,
        toDate: query.toDate,
      });

      if (query.format === 'csv') {
        const csv = toCsv(
          [
            'summaryDate',
            'areaName',
            'categoryName',
            'totalBookings',
            'completedBookings',
            'cancelledBookings',
            'totalValuePaise',
            'commissionPaise',
            'cashCollectedPaise',
          ],
          rows.map((r) => [
            r.summaryDate,
            r.areaName,
            r.categoryName,
            r.totalBookings,
            r.completedBookings,
            r.cancelledBookings,
            r.totalValuePaise,
            r.commissionPaise,
            r.cashCollectedPaise,
          ]),
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="business-summary.csv"');
        res.status(200).send(csv);
        return;
      }

      res.status(200).json(rows);
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/settings', authenticate, requireSuperAdmin, async (_req, res, next) => {
    try {
      const settings = await domainStore.getSettings();
      res.status(200).json(settings);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/admin/settings', authenticate, requireSuperAdmin, async (req, res, next) => {
    try {
      const body = PlatformSettingsSchema.partial().parse(req.body);
      const updated = await domainStore.updateSettings(body);
      await logAudit(req, 'ADMIN_SETTINGS_UPDATED', 'system_settings', null, body);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/admin/campaigns/push',
    authenticate,
    requireCampaignAdmin,
    async (req, res, next) => {
      try {
        const body = CampaignPushBodySchema.parse(req.body);
        const recipients = await domainStore.listCampaignRecipientUserIds({
          targetRole: body.targetRole,
          areaId: body.areaId,
        });

        await Promise.all(
          recipients.map((userId) =>
            sendAndPersistNotification({
              store: domainStore,
              pushSender,
              userId,
              title: body.title,
              body: body.body,
              data: { type: 'campaign_push' },
            }),
          ),
        );

        await logAudit(req, 'ADMIN_CAMPAIGN_PUSH_SENT', 'campaign', null, {
          ...body,
          sentCount: recipients.length,
        });

        res.status(200).json({ sentCount: recipients.length });
      } catch (error) {
        next(error);
      }
    },
  );

  // DPDP Export, Delete & Legal Docs
  router.post('/me/export', authenticate, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const dataReq = await domainStore.createDataRequest({
        userId: req.auth.userId,
        requestType: 'export',
      });
      res.status(201).json(dataReq);
    } catch (error) {
      next(error);
    }
  });

  router.post('/me/delete-request', authenticate, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const dataReq = await domainStore.createDataRequest({
        userId: req.auth.userId,
        requestType: 'delete',
      });
      res.status(201).json(dataReq);
    } catch (error) {
      next(error);
    }
  });

  router.get('/legal/privacy', (_req, res) => {
    res.status(200).json({
      version: '1.0',
      title: 'Pariseva Privacy Policy',
      updatedAt: '2026-01-01T00:00:00.000Z',
      content:
        'Pariseva collects only necessary contact, address, and KYC data under India DPDP guidelines. Users can export or request deletion of their personal data anytime via /v1/me/export and /v1/me/delete-request.',
    });
  });

  router.get('/legal/terms', (_req, res) => {
    res.status(200).json({
      version: '1.0',
      title: 'Pariseva Terms of Service',
      updatedAt: '2026-01-01T00:00:00.000Z',
      content:
        'Pariseva connects customers with verified independent service partners. Bookings are governed by transparent rate cards, start/end OTP verification, and published cancellation windows.',
    });
  });

  return router;
}
