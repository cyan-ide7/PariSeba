import { PincodeSchema } from '@pariseva/shared';
import { Router } from 'express';
import { z } from 'zod';
import { createGeocodingService, type GeocodingService } from '../../services/geocoding.js';

const SearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(160),
});

const ReverseQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

const ValidateCityQuerySchema = z.object({
  q: z.string().trim().min(2).max(120),
});

const ValidatePincodeQuerySchema = z.object({
  pincode: PincodeSchema,
  city: z.string().trim().min(1).max(120).optional(),
});

export interface GeoRouterDeps {
  geoService?: GeocodingService;
  fetchImpl?: typeof fetch;
}

export function createGeoRouter(deps: GeoRouterDeps = {}): Router {
  const router = Router();
  const geoService = deps.geoService ?? createGeocodingService(deps.fetchImpl);

  router.get('/search', async (req, res, next) => {
    try {
      const { q } = SearchQuerySchema.parse(req.query);
      const places = await geoService.searchPlaces(q);
      res.status(200).json(places);
    } catch (error) {
      next(error);
    }
  });

  router.get('/reverse', async (req, res, next) => {
    try {
      const { lat, lng } = ReverseQuerySchema.parse(req.query);
      const result = await geoService.reverseGeocode(lat, lng);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/validate-city', async (req, res, next) => {
    try {
      const { q } = ValidateCityQuerySchema.parse(req.query);
      const result = await geoService.validateCity(q);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/validate-pincode', async (req, res, next) => {
    try {
      const { pincode, city } = ValidatePincodeQuerySchema.parse(req.query);
      const result = await geoService.validatePincodeForCity(pincode, city);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
