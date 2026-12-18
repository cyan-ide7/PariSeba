import { PincodeSchema } from '@pariseva/shared';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../../middleware/errorHandler.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import type { GeocodingService } from '../../services/geocoding.js';
import { UuidParamSchema } from '../../services/requestHelpers.js';

const AreaCheckQuerySchema = z
  .object({
    pincode: PincodeSchema.optional(),
    city: z.string().trim().min(1).max(120).optional(),
  })
  .refine((val) => val.pincode !== undefined || val.city !== undefined, {
    message: 'Either pincode or city query parameter is required',
  });

const OptionalUuidQuerySchema = z
  .object({
    areaId: z.string().uuid().optional(),
  })
  .strict();

const ListServicesQuerySchema = z.object({
  categoryId: z.string().uuid().optional(),
  areaId: z.string().uuid().optional(),
});

const SearchCatalogQuerySchema = z.object({
  q: z.string().trim().min(1).max(120),
  areaId: z.string().uuid().optional(),
});

const RateCardQuerySchema = z.object({
  categoryId: z.string().uuid().optional(),
});

const optionalCoord = z.preprocess(
  (val) => (val === '' || val === undefined ? undefined : val),
  z.coerce.number().optional(),
);

const optionalUuidList = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return undefined;
  const rawList = Array.isArray(val) ? val : [val];
  const items = rawList
    .flatMap((v) => (typeof v === 'string' ? v.split(',') : []))
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return items.length > 0 ? items : undefined;
}, z.array(z.string().uuid()).optional());

const AvailableProvidersQuerySchema = z.object({
  areaId: z.string().uuid(),
  categoryId: z.string().uuid(),
  serviceIds: optionalUuidList,
  slotDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  slotStart: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  lat: optionalCoord.pipe(z.number().min(-90).max(90).optional()),
  lng: optionalCoord.pipe(z.number().min(-180).max(180).optional()),
});

export interface CatalogRouterDeps {
  domainStore: DomainStore;
  geoService?: GeocodingService;
  shouldValidateGeo?: boolean;
}

export function createCatalogRouter(deps: CatalogRouterDeps): Router {
  const router = Router();
  const { domainStore, geoService, shouldValidateGeo = false } = deps;

  router.get('/areas', async (_req, res, next) => {
    try {
      const areas = await domainStore.listServiceAreas();
      res.status(200).json(areas.filter((area) => area.isActive));
    } catch (error) {
      next(error);
    }
  });

  router.get('/areas/check', async (req, res, next) => {
    try {
      const rawPincode =
        typeof req.query.pincode === 'string' && req.query.pincode.trim().length > 0
          ? req.query.pincode
          : undefined;
      const rawCity =
        typeof req.query.city === 'string' && req.query.city.trim().length > 0
          ? req.query.city
          : undefined;
      const { pincode, city } = AreaCheckQuerySchema.parse({
        pincode: rawPincode,
        city: rawCity,
      });

      if (pincode) {
        let result = await domainStore.checkAreaByPincode(pincode);
        if ((!result.serviceable || !result.area) && shouldValidateGeo && geoService) {
          const pinInfo = await geoService.validatePincodeForCity(pincode);
          if (pinInfo.valid) {
            for (const candidateCity of pinInfo.cities) {
              const cityResult = await domainStore.checkAreaByCity(candidateCity);
              if (cityResult.serviceable && cityResult.area) {
                result = {
                  serviceable: true,
                  pincode,
                  area: cityResult.area,
                };
                break;
              }
            }
          }
        }
        res.status(200).json(result);
        return;
      }

      const result = await domainStore.checkAreaByCity(city ?? '');
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/banners', async (req, res, next) => {
    try {
      const { areaId } = OptionalUuidQuerySchema.parse({
        areaId: req.query.areaId,
      });
      const banners = await domainStore.listBanners(areaId, true);
      res.status(200).json(banners);
    } catch (error) {
      next(error);
    }
  });

  router.get('/catalog/categories', async (_req, res, next) => {
    try {
      const categories = await domainStore.listCategories(true);
      res.status(200).json(categories);
    } catch (error) {
      next(error);
    }
  });

  router.get('/catalog/services', async (req, res, next) => {
    try {
      const { categoryId, areaId } = ListServicesQuerySchema.parse(req.query);
      const services = await domainStore.listServices({ categoryId, areaId, activeOnly: true });
      res.status(200).json(services);
    } catch (error) {
      next(error);
    }
  });

  router.get('/catalog/services/:id', async (req, res, next) => {
    try {
      const id = UuidParamSchema.parse(req.params.id);
      const { areaId } = OptionalUuidQuerySchema.parse({ areaId: req.query.areaId });
      const detail = await domainStore.getServiceDetail(id, areaId);
      if (!detail || !detail.isActive) {
        throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found');
      }
      res.status(200).json(detail);
    } catch (error) {
      next(error);
    }
  });

  router.get('/catalog/search', async (req, res, next) => {
    try {
      const { q, areaId } = SearchCatalogQuerySchema.parse(req.query);
      const results = await domainStore.searchServices(q, areaId);
      res.status(200).json(results);
    } catch (error) {
      next(error);
    }
  });

  router.get('/catalog/rate-card', async (req, res, next) => {
    try {
      const { categoryId } = RateCardQuerySchema.parse(req.query);
      const items = await domainStore.listRateCardItems(categoryId, true);
      res.status(200).json(items);
    } catch (error) {
      next(error);
    }
  });

  router.get('/catalog/providers', async (req, res, next) => {
    try {
      const query = AvailableProvidersQuerySchema.parse({
        areaId: req.query.areaId,
        categoryId: req.query.categoryId,
        serviceIds: req.query.serviceIds,
        slotDate:
          typeof req.query.slotDate === 'string' && req.query.slotDate.trim().length > 0
            ? req.query.slotDate
            : undefined,
        slotStart:
          typeof req.query.slotStart === 'string' && req.query.slotStart.trim().length > 0
            ? req.query.slotStart
            : undefined,
        lat: req.query.lat,
        lng: req.query.lng,
      });
      const providers = await domainStore.listAvailableProviders(query);
      res.status(200).json(providers);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
