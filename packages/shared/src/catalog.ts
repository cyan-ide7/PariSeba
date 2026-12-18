import { z } from 'zod';

export const AreaTypeSchema = z.enum(['city', 'town', 'village']);
export type AreaType = z.infer<typeof AreaTypeSchema>;

export const FileVisibilitySchema = z.enum(['public', 'private']);
export type FileVisibility = z.infer<typeof FileVisibilitySchema>;

export const PincodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Pincode must be a 6-digit number');

export const ServiceAreaSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  areaType: AreaTypeSchema,
  isActive: z.boolean(),
  pincodes: z.array(z.string()).optional(),
  createdAt: z.string().datetime(),
});
export type ServiceArea = z.infer<typeof ServiceAreaSchema>;

export const AreaCheckResponseSchema = z.object({
  serviceable: z.boolean(),
  pincode: z.string(),
  area: ServiceAreaSchema.nullable(),
});
export type AreaCheckResponse = z.infer<typeof AreaCheckResponseSchema>;

export const CreateServiceAreaBodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  areaType: AreaTypeSchema,
  isActive: z.boolean().default(true),
  pincodes: z.array(PincodeSchema).optional(),
});
export type CreateServiceAreaBody = z.infer<typeof CreateServiceAreaBodySchema>;

export const UpdateServiceAreaBodySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  areaType: AreaTypeSchema.optional(),
  isActive: z.boolean().optional(),
});
export type UpdateServiceAreaBody = z.infer<typeof UpdateServiceAreaBodySchema>;

export const CreateAreaPincodeBodySchema = z.object({
  areaId: z.string().uuid(),
  pincode: PincodeSchema,
  isActive: z.boolean().default(true),
});
export type CreateAreaPincodeBody = z.infer<typeof CreateAreaPincodeBodySchema>;

export const CategorySchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  nameEn: z.string(),
  nameLocal: z.string().nullable(),
  iconFileId: z.string().uuid().nullable(),
  commissionBps: z.number().int().min(0).max(10000),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
});
export type Category = z.infer<typeof CategorySchema>;

export const CreateCategoryBodySchema = z.object({
  slug: z.string().trim().min(2).max(80),
  nameEn: z.string().trim().min(2).max(120),
  nameLocal: z.string().trim().max(120).nullable().optional(),
  iconFileId: z.string().uuid().nullable().optional(),
  commissionBps: z.number().int().min(0).max(10000).default(1500),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});
export type CreateCategoryBody = z.infer<typeof CreateCategoryBodySchema>;

export const ServiceOptionSchema = z.object({
  id: z.string().uuid(),
  serviceId: z.string().uuid(),
  name: z.string(),
  optionType: z.enum(['variant', 'addon']),
  priceDeltaPaise: z.number().int(),
  durationDeltaMinutes: z.number().int(),
});
export type ServiceOption = z.infer<typeof ServiceOptionSchema>;

export const ServiceSummarySchema = z.object({
  id: z.string().uuid(),
  categoryId: z.string().uuid(),
  slug: z.string(),
  nameEn: z.string(),
  nameLocal: z.string().nullable(),
  description: z.string(),
  durationMinutes: z.number().int().positive(),
  gstRateBps: z.number().int().min(0).max(5000),
  visitingChargePaise: z.number().int().nonnegative(),
  areaPricePaise: z.number().int().nonnegative().nullable().optional(),
  minPricePaise: z.number().int().nonnegative().nullable().optional(),
  maxPricePaise: z.number().int().nonnegative().nullable().optional(),
  minPartnerPricePaise: z.number().int().nonnegative().nullable().optional(),
  activeProvidersCount: z.number().int().nonnegative().optional(),
  isActive: z.boolean(),
});
export type ServiceSummary = z.infer<typeof ServiceSummarySchema>;

export const ServiceFaqSchema = z.object({
  question: z.string(),
  answer: z.string(),
});

export const ServiceDetailSchema = ServiceSummarySchema.extend({
  inclusions: z.array(z.string()),
  exclusions: z.array(z.string()),
  faqs: z.array(ServiceFaqSchema),
  options: z.array(ServiceOptionSchema),
});
export type ServiceDetail = z.infer<typeof ServiceDetailSchema>;

const validatePriceBounds = (
  val: { minPricePaise?: number | null; maxPricePaise?: number | null },
  ctx: z.RefinementCtx,
) => {
  if (
    val.minPricePaise !== null &&
    val.minPricePaise !== undefined &&
    val.maxPricePaise !== null &&
    val.maxPricePaise !== undefined &&
    val.maxPricePaise < val.minPricePaise
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['maxPricePaise'],
      message: 'maxPricePaise must be greater than or equal to minPricePaise',
    });
  }
};

export const CreateServiceBaseSchema = z.object({
  categoryId: z.string().uuid(),
  slug: z.string().trim().min(2).max(100),
  nameEn: z.string().trim().min(2).max(140),
  nameLocal: z.string().trim().max(140).nullable().optional(),
  description: z.string().trim().min(1).max(2000),
  inclusions: z.array(z.string().trim().min(1)).default([]),
  exclusions: z.array(z.string().trim().min(1)).default([]),
  faqs: z.array(ServiceFaqSchema).default([]),
  durationMinutes: z.number().int().positive().default(60),
  gstRateBps: z.number().int().min(0).max(5000).default(1800),
  visitingChargePaise: z.number().int().nonnegative().default(0),
  minPricePaise: z.number().int().nonnegative().nullable().optional(),
  maxPricePaise: z.number().int().nonnegative().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const CreateServiceBodySchema = CreateServiceBaseSchema.superRefine(validatePriceBounds);
export type CreateServiceBody = z.infer<typeof CreateServiceBodySchema>;

export const UpdateServiceBodySchema =
  CreateServiceBaseSchema.partial().superRefine(validatePriceBounds);
export type UpdateServiceBody = z.infer<typeof UpdateServiceBodySchema>;

export const ProviderServiceOfferingSchema = z.object({
  id: z.string().uuid(),
  providerId: z.string().uuid(),
  serviceId: z.string().uuid(),
  customPricePaise: z.number().int().nonnegative(),
  customDurationMinutes: z.number().int().positive().nullable(),
  customNotes: z.string().nullable(),
  isActive: z.boolean(),
  updatedAt: z.string().datetime(),
});
export type ProviderServiceOffering = z.infer<typeof ProviderServiceOfferingSchema>;

export const ProviderServiceCatalogItemSchema = z.object({
  serviceId: z.string().uuid(),
  categoryId: z.string().uuid(),
  categoryName: z.string().optional(),
  slug: z.string(),
  nameEn: z.string(),
  nameLocal: z.string().nullable(),
  description: z.string(),
  durationMinutes: z.number().int().positive(),
  gstRateBps: z.number().int().min(0).max(5000),
  visitingChargePaise: z.number().int().nonnegative(),
  minPricePaise: z.number().int().nonnegative().nullable(),
  maxPricePaise: z.number().int().nonnegative().nullable(),
  isActive: z.boolean(),
  offering: ProviderServiceOfferingSchema.nullable(),
});
export type ProviderServiceCatalogItem = z.infer<typeof ProviderServiceCatalogItemSchema>;

export const UpsertProviderServiceItemSchema = z.object({
  serviceId: z.string().uuid(),
  customPricePaise: z.number().int().nonnegative(),
  customDurationMinutes: z.number().int().positive().max(480).nullable().optional(),
  customNotes: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().default(true),
});
export type UpsertProviderServiceItem = z.infer<typeof UpsertProviderServiceItemSchema>;

export const UpsertProviderServicesBodySchema = z.object({
  offerings: z.array(UpsertProviderServiceItemSchema).min(0),
});
export type UpsertProviderServicesBody = z.infer<typeof UpsertProviderServicesBodySchema>;

export const CreateServiceOptionBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  optionType: z.enum(['variant', 'addon']),
  priceDeltaPaise: z.number().int(),
  durationDeltaMinutes: z.number().int().default(0),
});
export type CreateServiceOptionBody = z.infer<typeof CreateServiceOptionBodySchema>;

export const UpsertServicePriceBodySchema = z.object({
  serviceId: z.string().uuid(),
  areaId: z.string().uuid(),
  basePricePaise: z.number().int().nonnegative(),
  isActive: z.boolean().default(true),
});
export type UpsertServicePriceBody = z.infer<typeof UpsertServicePriceBodySchema>;

export const ServicePriceSchema = UpsertServicePriceBodySchema.extend({
  id: z.string().uuid(),
});
export type ServicePrice = z.infer<typeof ServicePriceSchema>;

export const RateCardItemSchema = z.object({
  id: z.string().uuid(),
  categoryId: z.string().uuid(),
  title: z.string(),
  unit: z.string(),
  pricePaise: z.number().int().nonnegative(),
  isActive: z.boolean(),
});
export type RateCardItem = z.infer<typeof RateCardItemSchema>;

export const CreateRateCardItemBodySchema = z.object({
  categoryId: z.string().uuid(),
  title: z.string().trim().min(2).max(140),
  unit: z.string().trim().min(1).max(40).default('unit'),
  pricePaise: z.number().int().nonnegative(),
  isActive: z.boolean().default(true),
});
export type CreateRateCardItemBody = z.infer<typeof CreateRateCardItemBodySchema>;

export const BannerSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  imageFileId: z.string().uuid().nullable(),
  targetType: z.string(),
  targetId: z.string().nullable(),
  areaId: z.string().uuid().nullable(),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
});
export type Banner = z.infer<typeof BannerSchema>;

export const CreateBannerBodySchema = z.object({
  title: z.string().trim().min(2).max(140),
  imageFileId: z.string().uuid().nullable().optional(),
  targetType: z.enum(['category', 'service', 'offer', 'none']).default('none'),
  targetId: z.string().nullable().optional(),
  areaId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});
export type CreateBannerBody = z.infer<typeof CreateBannerBodySchema>;

export const UploadFileBodySchema = z.object({
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  visibility: FileVisibilitySchema.default('public'),
  base64Data: z.string().min(1),
});
export type UploadFileBody = z.infer<typeof UploadFileBodySchema>;

export const FileRecordSchema = z.object({
  id: z.string().uuid(),
  visibility: FileVisibilitySchema,
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  url: z.string(),
  createdAt: z.string().datetime(),
});
export type FileRecord = z.infer<typeof FileRecordSchema>;

export const GeoPlaceSchema = z.object({
  placeId: z.string(),
  displayName: z.string(),
  street: z.string().nullable(),
  city: z.string().nullable(),
  pincode: z.string().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type GeoPlace = z.infer<typeof GeoPlaceSchema>;

export const GeoReverseResponseSchema = z.object({
  displayName: z.string(),
  street: z.string().nullable(),
  city: z.string().nullable(),
  pincode: z.string().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type GeoReverseResponse = z.infer<typeof GeoReverseResponseSchema>;

export const GeoValidateCityResponseSchema = z.object({
  valid: z.boolean(),
  normalizedName: z.string().nullable(),
  displayName: z.string().nullable(),
  state: z.string().nullable(),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
});
export type GeoValidateCityResponse = z.infer<typeof GeoValidateCityResponseSchema>;

export const GeoValidatePincodeResponseSchema = z.object({
  valid: z.boolean(),
  pincode: z.string(),
  cities: z.array(z.string()),
  displayName: z.string().nullable(),
  matchesCity: z.boolean().nullable(),
});
export type GeoValidatePincodeResponse = z.infer<typeof GeoValidatePincodeResponseSchema>;
