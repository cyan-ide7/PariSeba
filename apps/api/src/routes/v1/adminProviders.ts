import {
  ProviderAdminActionBodySchema,
  ProviderOnboardingStatusSchema,
  ReviewProviderDocumentBodySchema,
} from '@pariseva/shared';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { requireAdminRole, requireAuth } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import { signFileUrl } from '../../services/encryption.js';
import { sendAndPersistNotification, type PushSender } from '../../services/notifications.js';
import { formatActorRole, getRequestId, UuidParamSchema } from '../../services/requestHelpers.js';

const ListProvidersQuerySchema = z.object({
  status: ProviderOnboardingStatusSchema.optional(),
});

export interface AdminProvidersRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  pushSender: PushSender;
  jwtSecret: string;
  encryptionSecret: string;
}

export function createAdminProvidersRouter(deps: AdminProvidersRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, pushSender, jwtSecret, encryptionSecret } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });
  const requireVerifier = requireAdminRole('verifier', 'super_admin');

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

  router.get('/providers', authenticate, requireVerifier, async (req, res, next) => {
    try {
      const { status } = ListProvidersQuerySchema.parse(req.query);
      const list = await domainStore.listAdminProviders(status);
      res.status(200).json(list);
    } catch (error) {
      next(error);
    }
  });

  router.get('/providers/:id', authenticate, requireVerifier, async (req, res, next) => {
    try {
      const providerId = UuidParamSchema.parse(req.params.id);
      const detail = await domainStore.getProviderStatus(providerId);
      if (!detail) {
        throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
      }
      res.status(200).json(detail);
    } catch (error) {
      next(error);
    }
  });

  router.get('/files/:id/signed-url', authenticate, requireVerifier, async (req, res, next) => {
    try {
      const fileId = UuidParamSchema.parse(req.params.id);
      const file = await domainStore.findFileById(fileId);
      if (!file) {
        throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found');
      }
      const signed = signFileUrl({
        fileId: file.id,
        secret: encryptionSecret,
        expiresInSeconds: 300,
      });

      await logAudit(req, 'ADMIN_FILE_SIGNED_URL_ISSUED', 'file', file.id, {
        ownerUserId: file.ownerUserId,
        visibility: file.visibility,
        expiresAt: signed.expiresAt,
      });

      res.status(200).json({
        fileId: file.id,
        url: signed.url,
        expiresAt: signed.expiresAt,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/providers/:id/documents/:docId/review',
    authenticate,
    requireVerifier,
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const providerId = UuidParamSchema.parse(req.params.id);
        const docId = UuidParamSchema.parse(req.params.docId);
        const body = ReviewProviderDocumentBodySchema.parse(req.body);

        const reviewed = await domainStore.reviewProviderDocument({
          providerId,
          docId,
          decision: body.decision,
          rejectionReason: body.rejectionReason ?? null,
          reviewerUserId: req.auth.userId,
        });

        await logAudit(req, 'PROVIDER_DOCUMENT_REVIEWED', 'provider_document', reviewed.id, {
          providerId,
          docType: reviewed.docType,
          decision: body.decision,
          rejectionReason: body.rejectionReason ?? null,
        });

        await sendAndPersistNotification({
          store: domainStore,
          pushSender,
          userId: providerId,
          title: body.decision === 'approved' ? 'KYC Document Approved' : 'KYC Document Rejected',
          body:
            body.decision === 'approved'
              ? `Your ${reviewed.docType} document has been approved.`
              : `Your ${reviewed.docType} document was rejected: ${body.rejectionReason ?? 'Please re-upload a clear copy.'}`,
          data: {
            type: 'provider_document_reviewed',
            docId: reviewed.id,
            docType: reviewed.docType,
            decision: body.decision,
          },
        });

        res.status(200).json(reviewed);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post('/providers/:id/activate', authenticate, requireVerifier, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const providerId = UuidParamSchema.parse(req.params.id);
      const body = ProviderAdminActionBodySchema.parse(req.body ?? {});

      const updated = await domainStore.activateProvider({
        providerId,
        actorUserId: req.auth.userId,
        reason: body.reason,
      });

      await logAudit(req, 'PROVIDER_ACTIVATED', 'provider', providerId, {
        reason: body.reason ?? null,
      });

      await sendAndPersistNotification({
        store: domainStore,
        pushSender,
        userId: providerId,
        title: 'Partner Account Activated',
        body: 'Congratulations! Your KYC verification is complete and your account is now active.',
        data: {
          type: 'provider_activated',
          providerId,
        },
      });

      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  router.post('/providers/:id/suspend', authenticate, requireVerifier, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const providerId = UuidParamSchema.parse(req.params.id);
      const body = ProviderAdminActionBodySchema.parse(req.body ?? {});

      const updated = await domainStore.suspendProvider({
        providerId,
        actorUserId: req.auth.userId,
        reason: body.reason,
      });

      await logAudit(req, 'PROVIDER_SUSPENDED', 'provider', providerId, {
        reason: body.reason ?? null,
      });

      await sendAndPersistNotification({
        store: domainStore,
        pushSender,
        userId: providerId,
        title: 'Partner Account Suspended',
        body: body.reason
          ? `Your partner account has been suspended: ${body.reason}`
          : 'Your partner account has been suspended. Please contact support.',
        data: {
          type: 'provider_suspended',
          providerId,
        },
      });

      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
