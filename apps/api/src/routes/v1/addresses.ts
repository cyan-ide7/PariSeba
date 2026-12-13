import { CreateAddressBodySchema } from '@pariseva/shared';
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import type { GeocodingService } from '../../services/geocoding.js';
import { UuidParamSchema } from '../../services/requestHelpers.js';

export interface AddressesRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  jwtSecret: string;
  geoService?: GeocodingService;
  shouldValidateGeo?: boolean;
}

export function createAddressesRouter(deps: AddressesRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, jwtSecret, geoService, shouldValidateGeo = false } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });
  const requireCustomer = requireRole('customer');

  router.get('/', authenticate, requireCustomer, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const addresses = await domainStore.listAddresses(req.auth.userId);
      res.status(200).json(addresses);
    } catch (error) {
      next(error);
    }
  });

  router.post('/', authenticate, requireCustomer, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = CreateAddressBodySchema.parse(req.body);
      let createInput = body;
      if (shouldValidateGeo && geoService) {
        const verified = await geoService.verifyTypedAddress({
          street: body.street,
          pincode: body.pincode,
          city: body.city,
        });
        if (!verified.valid) {
          throw new HttpError(
            400,
            'ADDRESS_NOT_FOUND',
            'Address could not be verified. Check street/city/pincode or pinpoint on the map.',
          );
        }
        if (!body.city && verified.city) {
          createInput = { ...body, city: verified.city };
        }
      }
      const created = await domainStore.createAddress(req.auth.userId, createInput);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', authenticate, requireCustomer, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const id = UuidParamSchema.parse(req.params.id);
      const body = CreateAddressBodySchema.partial().parse(req.body);
      const updated = await domainStore.updateAddress(req.auth.userId, id, body);
      if (!updated) {
        throw new HttpError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
      }
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', authenticate, requireCustomer, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const id = UuidParamSchema.parse(req.params.id);
      const deleted = await domainStore.deleteAddress(req.auth.userId, id);
      if (!deleted) {
        throw new HttpError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
      }
      res.status(200).json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
