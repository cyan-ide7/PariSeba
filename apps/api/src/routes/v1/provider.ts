import {
  ProviderPreferencesBodySchema,
  SubmitProviderKycBodySchema,
  UploadProviderDocumentBodySchema,
  UpsertProviderServicesBodySchema,
} from '@pariseva/shared';
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import {
  encryptSensitive,
  maskBankAccountNumber,
  maskDocumentNumber,
} from '../../services/encryption.js';

export interface ProviderRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  jwtSecret: string;
  encryptionSecret: string;
}

export function createProviderRouter(deps: ProviderRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, jwtSecret, encryptionSecret } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });
  const requireProvider = requireRole('provider');

  router.get('/status', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const status = await domainStore.getProviderStatus(req.auth.userId);
      if (!status) {
        throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
      }
      res.status(200).json(status);
    } catch (error) {
      next(error);
    }
  });

  router.put('/preferences', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = ProviderPreferencesBodySchema.parse(req.body);

      let bankAccountEncrypted;
      if (body.bankAccount) {
        const { last4 } = maskBankAccountNumber(body.bankAccount.accountNumber);
        bankAccountEncrypted = {
          accountHolder: body.bankAccount.accountHolder,
          accountNumberEncrypted: encryptSensitive(
            body.bankAccount.accountNumber,
            encryptionSecret,
          ),
          accountLast4: last4,
          ifsc: body.bankAccount.ifsc.toUpperCase(),
          upiIdEncrypted: body.bankAccount.upiId
            ? encryptSensitive(body.bankAccount.upiId, encryptionSecret)
            : null,
        };
      }

      const updated = await domainStore.updateProviderPreferences(req.auth.userId, {
        areaIds: body.areaIds,
        categoryIds: body.categoryIds,
        bankAccount: bankAccountEncrypted,
      });

      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  router.post('/documents', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = UploadProviderDocumentBodySchema.parse(req.body);

      const file = await domainStore.findFileById(body.fileId);
      if (!file || file.ownerUserId !== req.auth.userId) {
        throw new HttpError(404, 'FILE_NOT_FOUND', 'Uploaded file not found for provider');
      }

      const maskedNumberEncrypted = body.documentNumber
        ? encryptSensitive(maskDocumentNumber(body.docType, body.documentNumber), encryptionSecret)
        : null;

      const doc = await domainStore.upsertProviderDocument({
        providerId: req.auth.userId,
        docType: body.docType,
        fileId: body.fileId,
        maskedNumberEncrypted,
      });

      res.status(201).json(doc);
    } catch (error) {
      next(error);
    }
  });

  router.post('/submit', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      SubmitProviderKycBodySchema.parse(req.body);
      const status = await domainStore.submitProviderKyc(req.auth.userId);
      res.status(200).json(status);
    } catch (error) {
      next(error);
    }
  });

  router.get('/services', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const catalog = await domainStore.listProviderServiceOfferings(req.auth.userId);
      res.status(200).json(catalog);
    } catch (error) {
      next(error);
    }
  });

  router.put('/services', authenticate, requireProvider, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = UpsertProviderServicesBodySchema.parse(req.body);
      const updated = await domainStore.upsertProviderServiceOfferings(
        req.auth.userId,
        body.offerings,
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
