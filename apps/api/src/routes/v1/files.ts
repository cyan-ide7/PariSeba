import { UploadFileBodySchema } from '@pariseva/shared';
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { requireAuth } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import { verifyAccessToken } from '../../services/crypto.js';
import { verifyFileToken } from '../../services/encryption.js';
import { decodeAndValidateUpload, type FileStorage } from '../../services/files.js';
import { UuidParamSchema } from '../../services/requestHelpers.js';

export interface FilesRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  fileStorage: FileStorage;
  jwtSecret: string;
  encryptionSecret: string;
}

export function createFilesRouter(deps: FilesRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, fileStorage, jwtSecret, encryptionSecret } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });

  router.post('/', authenticate, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const body = UploadFileBodySchema.parse(req.body);
      const { mimeType, buffer } = decodeAndValidateUpload({
        mimeType: body.mimeType,
        base64Data: body.base64Data,
      });

      const fileId = randomUUID();
      const stored = await fileStorage.saveFile({
        fileId,
        visibility: body.visibility,
        mimeType,
        buffer,
      });

      try {
        const record = await domainStore.createFileRecord({
          id: fileId,
          ownerUserId: req.auth.userId,
          visibility: body.visibility,
          storageKey: stored.storageKey,
          mimeType,
          sizeBytes: stored.sizeBytes,
        });

        res.status(201).json({
          id: record.id,
          visibility: record.visibility,
          mimeType: record.mimeType,
          sizeBytes: record.sizeBytes,
          url: `/v1/files/${record.id}`,
          createdAt: record.createdAt.toISOString(),
        });
      } catch (err) {
        await fileStorage.deleteFile(stored.storageKey);
        throw err;
      }
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const fileId = UuidParamSchema.parse(req.params.id);
      const fileRecord = await domainStore.findFileById(fileId);
      if (!fileRecord) {
        throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found');
      }

      if (fileRecord.visibility === 'private') {
        const tokenParam = typeof req.query.token === 'string' ? req.query.token : null;
        let authorized = false;

        if (tokenParam && verifyFileToken(tokenParam, fileRecord.id, encryptionSecret)) {
          authorized = true;
        } else {
          const authHeader = req.headers.authorization;
          if (!authHeader || !authHeader.startsWith('Bearer ')) {
            throw new HttpError(
              401,
              'UNAUTHORIZED',
              'Private file requires signed token or authorization',
            );
          }
          const bearer = authHeader.slice('Bearer '.length).trim();
          let payload;
          try {
            payload = await verifyAccessToken(bearer, jwtSecret);
          } catch {
            throw new HttpError(401, 'UNAUTHORIZED', 'Invalid or expired access token');
          }

          const user = await authStore.findUserById(payload.sub);
          if (!user || user.status !== 'active') {
            throw new HttpError(401, 'UNAUTHORIZED', 'Invalid user account');
          }

          if (user.id === fileRecord.ownerUserId) {
            authorized = true;
          } else if (user.primaryRole === 'admin') {
            const adminRoles = await authStore.getAdminRoles(user.id);
            authorized = adminRoles.includes('verifier') || adminRoles.includes('super_admin');
          }
        }

        if (!authorized) {
          throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to access this file');
        }
      }

      const content = await fileStorage.readFile(fileRecord.storageKey);
      res.setHeader('Content-Type', fileRecord.mimeType);
      res.setHeader('Content-Length', String(content.length));
      if (fileRecord.visibility === 'private') {
        res.setHeader('Cache-Control', 'private, no-store');
      }
      res.status(200).send(content);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
