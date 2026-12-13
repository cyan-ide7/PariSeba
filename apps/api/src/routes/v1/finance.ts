import {
  CreateCashSettlementBodySchema,
  CreateRefundBodySchema,
  MarkPayoutPaidBodySchema,
  RecordPaymentBodySchema,
  RunPayoutBodySchema,
} from '@pariseva/shared';
import { Router, type Request } from 'express';
import { requireAdminRole, requireAuth, requireRole } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import { toCsv } from '../../repositories/domainHelpers.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import { generateGstInvoicePdf } from '../../services/invoice.js';
import type { JobQueue } from '../../services/jobs.js';
import { formatActorRole, getRequestId, UuidParamSchema } from '../../services/requestHelpers.js';

export interface FinanceRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  jwtSecret: string;
  jobQueue?: JobQueue;
}

export function createFinanceRouter(deps: FinanceRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, jwtSecret, jobQueue } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });
  const requireProvider = requireRole('provider');
  const requireCustomer = requireRole('customer');
  const requireFinance = requireAdminRole('finance', 'super_admin');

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
    '/provider/jobs/:id/payment',
    authenticate,
    requireProvider,
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const bookingId = UuidParamSchema.parse(req.params.id);
        const body = RecordPaymentBodySchema.parse(req.body);
        const payment = await domainStore.recordProviderPayment({
          bookingId,
          providerId: req.auth.userId,
          method: body.method,
          amountPaise: body.amountPaise,
        });
        res.status(201).json(payment);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/bookings/:id/payment/confirm',
    authenticate,
    requireCustomer,
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const bookingId = UuidParamSchema.parse(req.params.id);
        const payment = await domainStore.confirmCustomerPayment({
          bookingId,
          customerId: req.auth.userId,
        });

        await jobQueue?.enqueue('invoice.generate', { bookingId });

        res.status(200).json(payment);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get('/provider/earnings', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const earnings = await domainStore.getProviderEarnings(req.auth.userId);
      res.status(200).json(earnings);
    } catch (error) {
      next(error);
    }
  });

  router.get('/bookings/:id/invoice', authenticate, async (req, res, next) => {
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
        (req.auth.adminRoles.includes('finance') ||
          req.auth.adminRoles.includes('operations') ||
          req.auth.adminRoles.includes('super_admin'));

      if (
        booking.customerId !== req.auth.userId &&
        booking.providerId !== req.auth.userId &&
        !isAllowedAdmin
      ) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this invoice');
      }

      if (req.query.format === 'pdf') {
        const pdfData = await domainStore.getBookingInvoicePdfData(bookingId);
        if (!pdfData) {
          throw new HttpError(404, 'INVOICE_NOT_FOUND', 'Invoice has not been issued yet');
        }
        const pdfBuffer = await generateGstInvoicePdf(pdfData);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${pdfData.invoiceNumber}.pdf"`);
        res.status(200).send(pdfBuffer);
        return;
      }

      const invoice = await domainStore.getBookingInvoice(bookingId);
      if (!invoice) {
        throw new HttpError(404, 'INVOICE_NOT_FOUND', 'Invoice has not been issued yet');
      }
      res.status(200).json(invoice);
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/payouts/run', authenticate, requireFinance, async (req, res, next) => {
    try {
      const body = RunPayoutBodySchema.parse(req.body);
      const payout = await domainStore.runPayout({
        periodStart: new Date(body.periodStart),
        periodEnd: new Date(body.periodEnd),
      });
      await logAudit(req, 'ADMIN_PAYOUT_RUN', 'payout', payout.id, {
        periodStart: body.periodStart,
        periodEnd: body.periodEnd,
        totalPaise: payout.totalPaise,
      });
      res.status(201).json(payout);
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/payouts', authenticate, requireFinance, async (_req, res, next) => {
    try {
      const payouts = await domainStore.listPayouts();
      res.status(200).json(payouts);
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/payouts/:id/export', authenticate, requireFinance, async (req, res, next) => {
    try {
      const payoutId = UuidParamSchema.parse(req.params.id);
      const payout = await domainStore.getPayoutById(payoutId);
      if (!payout) {
        throw new HttpError(404, 'PAYOUT_NOT_FOUND', 'Payout not found');
      }

      const csv = toCsv(
        [
          'providerId',
          'grossPaise',
          'commissionPaise',
          'cashDeductedPaise',
          'penaltiesPaise',
          'netPaise',
        ],
        (payout.items ?? []).map((item) => [
          item.providerId,
          item.grossPaise,
          item.commissionPaise,
          item.cashDeductedPaise,
          item.penaltiesPaise,
          item.netPaise,
        ]),
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="payout-${payout.id}.csv"`);
      res.status(200).send(csv);
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/admin/payouts/:id/mark-paid',
    authenticate,
    requireFinance,
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const payoutId = UuidParamSchema.parse(req.params.id);
        const body = MarkPayoutPaidBodySchema.parse(req.body);
        const payout = await domainStore.markPayoutPaid({
          payoutId,
          bankReference: body.bankReference,
          actorUserId: req.auth.userId,
        });
        await logAudit(req, 'ADMIN_PAYOUT_PAID', 'payout', payout.id, {
          bankReference: body.bankReference,
          totalPaise: payout.totalPaise,
        });
        res.status(200).json(payout);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post('/admin/settlements', authenticate, requireFinance, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = CreateCashSettlementBodySchema.parse(req.body);
      const settlement = await domainStore.createCashSettlement({
        providerId: body.providerId,
        amountPaise: body.amountPaise,
        reference: body.reference,
        recordedBy: req.auth.userId,
      });
      await logAudit(req, 'ADMIN_CASH_SETTLEMENT', 'cash_settlement', settlement.id, body);
      res.status(201).json(settlement);
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/refunds', authenticate, requireFinance, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = CreateRefundBodySchema.parse(req.body);
      const refund = await domainStore.createRefund({
        bookingId: body.bookingId,
        amountPaise: body.amountPaise,
        reason: body.reason,
        processedBy: req.auth.userId,
      });
      await logAudit(req, 'ADMIN_REFUND_CREATED', 'refund', refund.id, body);
      res.status(201).json(refund);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
