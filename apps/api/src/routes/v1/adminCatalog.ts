import {
  CreateAreaPincodeBodySchema,
  CreateBannerBodySchema,
  CreateCategoryBodySchema,
  CreateRateCardItemBodySchema,
  CreateServiceAreaBodySchema,
  CreateServiceBodySchema,
  CreateServiceOptionBodySchema,
  PincodeSchema,
  UpdateServiceAreaBodySchema,
  UpdateServiceBodySchema,
  UpsertServicePriceBodySchema,
} from '@pariseva/shared';
import { Router, type Request } from 'express';
import { requireAdminRole, requireAuth } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import type { GeocodingService } from '../../services/geocoding.js';
import { formatActorRole, getRequestId, UuidParamSchema } from '../../services/requestHelpers.js';

export interface AdminCatalogRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  jwtSecret: string;
  geoService?: GeocodingService;
  shouldValidateGeo?: boolean;
}

export function createAdminCatalogRouter(deps: AdminCatalogRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, jwtSecret, geoService, shouldValidateGeo = false } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });
  const requireCatalogAdmin = requireAdminRole('catalog', 'super_admin');

  async function validateAndNormalizeCityName(name: string): Promise<string> {
    if (!shouldValidateGeo || !geoService) {
      return name;
    }
    const res = await geoService.validateCity(name);
    if (!res.valid) {
      throw new HttpError(400, 'CITY_NOT_FOUND', `City "${name}" could not be found in India`);
    }
    return res.normalizedName ?? name;
  }

  async function assertValidPincodeForCity(pincode: string, cityName: string): Promise<void> {
    if (!shouldValidateGeo || !geoService) {
      return;
    }
    const res = await geoService.validatePincodeForCity(pincode, cityName);
    if (!res.valid) {
      throw new HttpError(
        400,
        'INVALID_PINCODE',
        `Pincode ${pincode} is not a valid Indian pincode`,
      );
    }
    if (res.matchesCity === false) {
      const belongsTo = res.cities.length > 0 ? res.cities.join(', ') : 'an unknown city';
      throw new HttpError(
        400,
        'PINCODE_CITY_MISMATCH',
        `Pincode ${pincode} belongs to ${belongsTo}, not ${cityName}`,
      );
    }
  }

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

  router.get('/areas', authenticate, requireCatalogAdmin, async (_req, res, next) => {
    try {
      const areas = await domainStore.listServiceAreas();
      res.status(200).json(areas);
    } catch (error) {
      next(error);
    }
  });

  router.post('/areas', authenticate, requireCatalogAdmin, async (req, res, next) => {
    try {
      const body = CreateServiceAreaBodySchema.parse(req.body);
      const normalizedName = await validateAndNormalizeCityName(body.name);
      for (const pincode of body.pincodes ?? []) {
        await assertValidPincodeForCity(pincode, normalizedName);
      }
      const createInput = { ...body, name: normalizedName };
      const area = await domainStore.createServiceArea(createInput);
      await logAudit(req, 'ADMIN_AREA_CREATED', 'service_area', area.id, createInput);
      res.status(201).json(area);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/areas/:id', authenticate, requireCatalogAdmin, async (req, res, next) => {
    try {
      const id = UuidParamSchema.parse(req.params.id);
      const body = UpdateServiceAreaBodySchema.parse(req.body);
      const existing = await domainStore.getServiceAreaById(id);
      if (!existing) {
        throw new HttpError(404, 'AREA_NOT_FOUND', 'Service area not found');
      }
      const nextName =
        body.name !== undefined ? await validateAndNormalizeCityName(body.name) : undefined;
      const updateInput = {
        ...body,
        ...(nextName !== undefined ? { name: nextName } : {}),
      };
      const area = await domainStore.updateServiceArea(id, updateInput);
      if (!area) {
        throw new HttpError(404, 'AREA_NOT_FOUND', 'Service area not found');
      }
      await logAudit(req, 'ADMIN_AREA_UPDATED', 'service_area', area.id, updateInput);
      res.status(200).json(area);
    } catch (error) {
      next(error);
    }
  });

  router.post('/pincodes', authenticate, requireCatalogAdmin, async (req, res, next) => {
    try {
      const body = CreateAreaPincodeBodySchema.parse(req.body);
      const area = await domainStore.getServiceAreaById(body.areaId);
      if (!area) {
        throw new HttpError(404, 'AREA_NOT_FOUND', 'Service area not found');
      }
      await assertValidPincodeForCity(body.pincode, area.name);
      const created = await domainStore.addAreaPincode(body);
      await logAudit(req, 'ADMIN_PINCODE_ADDED', 'area_pincode', created.id, body);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  router.delete(
    '/areas/:id/pincodes/:pincode',
    authenticate,
    requireCatalogAdmin,
    async (req, res, next) => {
      try {
        const areaId = UuidParamSchema.parse(req.params.id);
        const pincode = PincodeSchema.parse(req.params.pincode);
        const removed = await domainStore.removeAreaPincode(areaId, pincode);
        if (!removed) {
          throw new HttpError(
            404,
            'PINCODE_NOT_FOUND',
            `Pincode ${pincode} not found in service area`,
          );
        }
        await logAudit(req, 'ADMIN_PINCODE_REMOVED', 'area_pincode', areaId, {
          areaId,
          pincode,
        });
        res.status(200).json({ success: true });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get('/categories', authenticate, requireCatalogAdmin, async (_req, res, next) => {
    try {
      const categories = await domainStore.listCategories(false);
      res.status(200).json(categories);
    } catch (error) {
      next(error);
    }
  });

  router.post('/categories', authenticate, requireCatalogAdmin, async (req, res, next) => {
    try {
      const body = CreateCategoryBodySchema.parse(req.body);
      const created = await domainStore.createCategory(body);
      await logAudit(req, 'ADMIN_CATEGORY_CREATED', 'category', created.id, body);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/categories/:id', authenticate, requireCatalogAdmin, async (req, res, next) => {
    try {
      const id = UuidParamSchema.parse(req.params.id);
      const body = CreateCategoryBodySchema.partial().parse(req.body);
      const updated = await domainStore.updateCategory(id, body);
      if (!updated) {
        throw new HttpError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
      }
      await logAudit(req, 'ADMIN_CATEGORY_UPDATED', 'category', updated.id, body);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  router.get('/services', authenticate, requireCatalogAdmin, async (_req, res, next) => {
    try {
      const services = await domainStore.listServices({ activeOnly: false });
      res.status(200).json(services);
    } catch (error) {
      next(error);
    }
  });

  router.post('/services', authenticate, requireCatalogAdmin, async (req, res, next) => {
    try {
      const body = CreateServiceBodySchema.parse(req.body);
      const created = await domainStore.createService(body);
      await logAudit(req, 'ADMIN_SERVICE_CREATED', 'service', created.id, {
        slug: created.slug,
        categoryId: created.categoryId,
      });
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/services/:id', authenticate, requireCatalogAdmin, async (req, res, next) => {
    try {
      const id = UuidParamSchema.parse(req.params.id);
      const body = UpdateServiceBodySchema.parse(req.body);
      const updated = await domainStore.updateService(id, body);
      if (!updated) {
        throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found');
      }
      await logAudit(req, 'ADMIN_SERVICE_UPDATED', 'service', updated.id, body);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/services/:id/options',
    authenticate,
    requireCatalogAdmin,
    async (req, res, next) => {
      try {
        const serviceId = UuidParamSchema.parse(req.params.id);
        const body = CreateServiceOptionBodySchema.parse(req.body);
        const created = await domainStore.createServiceOption(serviceId, body);
        await logAudit(req, 'ADMIN_SERVICE_OPTION_CREATED', 'service_option', created.id, {
          serviceId,
          ...body,
        });
        res.status(201).json(created);
      } catch (error) {
        next(error);
      }
    },
  );

  router.put('/service-prices', authenticate, requireCatalogAdmin, async (req, res, next) => {
    try {
      const body = UpsertServicePriceBodySchema.parse(req.body);
      const saved = await domainStore.upsertServicePrice(body);
      await logAudit(req, 'ADMIN_SERVICE_PRICE_UPSERTED', 'service_price', saved.id, body);
      res.status(200).json(saved);
    } catch (error) {
      next(error);
    }
  });

  router.post('/rate-card', authenticate, requireCatalogAdmin, async (req, res, next) => {
    try {
      const body = CreateRateCardItemBodySchema.parse(req.body);
      const created = await domainStore.createRateCardItem(body);
      await logAudit(req, 'ADMIN_RATE_CARD_CREATED', 'rate_card_item', created.id, body);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  router.post('/banners', authenticate, requireCatalogAdmin, async (req, res, next) => {
    try {
      const body = CreateBannerBodySchema.parse(req.body);
      const created = await domainStore.createBanner(body);
      await logAudit(req, 'ADMIN_BANNER_CREATED', 'banner', created.id, body);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
