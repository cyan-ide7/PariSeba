import type {
  Address,
  AdminProviderSummary,
  AreaCheckResponse,
  AvailableProviderSummary,
  AvailableSlot,
  Banner,
  BookingDetail,
  BookingExtra,
  BookingStatus,
  BookingSummary,
  CashSettlement,
  Category,
  Checklist,
  Coupon,
  CreateAddressBody,
  CreateAreaPincodeBody,
  CreateBannerBody,
  CreateBookingBody,
  CreateBookingExtraBody,
  CreateCategoryBody,
  CreateChecklistBody,
  CreateCouponBody,
  CreateRateCardItemBody,
  CreateRatingBody,
  CreateServiceAreaBody,
  CreateServiceBody,
  CreateServiceOptionBody,
  CreateSlotRuleBody,
  CreateTicketActionBody,
  CreateTicketBody,
  DashboardSummary,
  DataRequest,
  DevicePlatform,
  FileVisibility,
  Invoice,
  JobStatusUpdateBody,
  LedgerEntry,
  NotificationItem,
  PaymentRecord,
  PayoutSummary,
  PlatformSettings,
  PrimaryRole,
  ProviderDocType,
  ProviderDocument,
  ProviderEarningsResponse,
  ProviderJobSummary,
  ProviderOnboardingStatus,
  ProviderServiceCatalogItem,
  ProviderServiceOffering,
  ProviderStatusResponse,
  RateCardItem,
  Rating,
  Refund,
  ReportSummaryRow,
  ServiceArea,
  ServiceDetail,
  ServiceOption,
  ServicePrice,
  ServiceSummary,
  SlotRule,
  SosAlert,
  Ticket,
  TicketMessage,
  TicketStatus,
  UpdateServiceAreaBody,
  UpdateServiceBody,
  UpsertProviderServiceItem,
  UpsertServicePriceBody,
} from '@pariseva/shared';
import { Prisma, PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { HttpError } from '../middleware/errorHandler.js';
import { sha256Hex, verifySha256Hex } from '../services/crypto.js';
import { decryptSensitive, encryptSensitive, maskUpiId } from '../services/encryption.js';
import { citiesMatch } from '../services/geocoding.js';
import type { InvoicePdfData } from '../services/invoice.js';
import { buildBalancedBookingLedger, ManualPaymentProvider } from '../services/paymentProvider.js';
import {
  ALLOWED_JOB_TRANSITIONS,
  buildGstBreakup,
  buildLocalityLabel,
  computeProviderOfferingsSummary,
  computeProviderTier,
  computeReliabilityPercent,
  doTimeSlotsOverlap,
  extractSnapshotCoords,
  formatAddressSnapshot,
  haversineKm,
  parsePlatformSettings,
  SETTINGS_KEYS,
} from './domainHelpers.js';
import type {
  ConsentRecordDto,
  DomainStore,
  LiveMapProvider,
  ProviderBankAccountInputEncrypted,
  StoredFileRecord,
} from './domainTypes.js';
import {
  calculateCouponDiscountPaise,
  doesSlotMatchRule,
  generateBookingCode,
  generateFourDigitOtp,
  generateSlotWindows,
  getDayOfWeekFromDate,
  parseTimeToMinutes,
} from './slotUtils.js';

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

function parseFaqs(raw: unknown): Array<{ question: string; answer: string }> {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter(
    (item): item is { question: string; answer: string } =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as { question?: unknown }).question === 'string' &&
      typeof (item as { answer?: unknown }).answer === 'string',
  );
}

export class PrismaDomainStore implements DomainStore {
  private readonly prisma: PrismaClient;
  private readonly encryptionSecret: string;
  private readonly paymentProvider = new ManualPaymentProvider();

  constructor(prisma: PrismaClient, encryptionSecret: string) {
    this.prisma = prisma;
    this.encryptionSecret = encryptionSecret;
  }

  private decryptMaskedNumber(encrypted: string | null): string | null {
    if (!encrypted) {
      return null;
    }
    try {
      return decryptSensitive(encrypted, this.encryptionSecret);
    } catch {
      return null;
    }
  }

  private decryptAndMaskUpi(encrypted: string | null): string | null {
    if (!encrypted) {
      return null;
    }
    try {
      return maskUpiId(decryptSensitive(encrypted, this.encryptionSecret));
    } catch {
      return null;
    }
  }

  private mapArea(area: {
    id: string;
    name: string;
    areaType: 'city' | 'town' | 'village';
    isActive: boolean;
    createdAt: Date;
    pincodes?: Array<{ pincode: string }>;
  }): ServiceArea {
    return {
      id: area.id,
      name: area.name,
      areaType: area.areaType,
      isActive: area.isActive,
      ...(area.pincodes ? { pincodes: area.pincodes.map((p) => p.pincode) } : {}),
      createdAt: area.createdAt.toISOString(),
    };
  }

  private mapProviderDoc(doc: {
    id: string;
    providerId: string;
    docType: ProviderDocType;
    fileId: string;
    maskedNumberEncrypted: string | null;
    status: 'pending' | 'approved' | 'rejected';
    rejectionReason: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
  }): ProviderDocument {
    return {
      id: doc.id,
      providerId: doc.providerId,
      docType: doc.docType,
      fileId: doc.fileId,
      maskedNumber: this.decryptMaskedNumber(doc.maskedNumberEncrypted),
      status: doc.status,
      rejectionReason: doc.rejectionReason,
      reviewedAt: doc.reviewedAt ? doc.reviewedAt.toISOString() : null,
      createdAt: doc.createdAt.toISOString(),
    };
  }

  async checkAreaByPincode(pincode: string): Promise<AreaCheckResponse> {
    const match = await this.prisma.areaPincode.findUnique({
      where: { pincode },
      include: {
        area: {
          include: {
            pincodes: { where: { isActive: true }, select: { pincode: true } },
          },
        },
      },
    });

    if (!match || !match.isActive || !match.area.isActive) {
      return { serviceable: false, pincode, area: null };
    }

    return {
      serviceable: true,
      pincode,
      area: this.mapArea(match.area),
    };
  }

  async checkAreaByCity(city: string): Promise<AreaCheckResponse> {
    const trimmed = city.trim();
    if (!trimmed) {
      return { serviceable: false, pincode: '', area: null };
    }
    const areas = await this.prisma.serviceArea.findMany({
      where: { isActive: true },
      include: {
        pincodes: { where: { isActive: true }, select: { pincode: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const match = areas.find((area) => citiesMatch(area.name, trimmed));
    if (!match) {
      return { serviceable: false, pincode: '', area: null };
    }
    return {
      serviceable: true,
      pincode: '',
      area: this.mapArea(match),
    };
  }

  async listServiceAreas(): Promise<ServiceArea[]> {
    const areas = await this.prisma.serviceArea.findMany({
      include: { pincodes: { select: { pincode: true }, orderBy: { pincode: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    return areas.map((a) => this.mapArea(a));
  }

  async getServiceAreaById(id: string): Promise<ServiceArea | null> {
    const area = await this.prisma.serviceArea.findUnique({
      where: { id },
      include: { pincodes: { select: { pincode: true } } },
    });
    return area ? this.mapArea(area) : null;
  }

  async createServiceArea(input: CreateServiceAreaBody): Promise<ServiceArea> {
    try {
      const area = await this.prisma.$transaction(async (tx) => {
        const created = await tx.serviceArea.create({
          data: {
            name: input.name,
            areaType: input.areaType,
            isActive: input.isActive,
          },
        });
        if (input.pincodes && input.pincodes.length > 0) {
          await tx.areaPincode.createMany({
            data: input.pincodes.map((pincode) => ({
              areaId: created.id,
              pincode,
              isActive: true,
            })),
          });
        }
        return tx.serviceArea.findUniqueOrThrow({
          where: { id: created.id },
          include: { pincodes: { select: { pincode: true } } },
        });
      });
      return this.mapArea(area);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, 'PINCODE_ALREADY_EXISTS', 'One or more pincodes already exist');
      }
      throw error;
    }
  }

  async updateServiceArea(id: string, input: UpdateServiceAreaBody): Promise<ServiceArea | null> {
    const existing = await this.prisma.serviceArea.findUnique({ where: { id } });
    if (!existing) {
      return null;
    }
    const updated = await this.prisma.serviceArea.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.areaType !== undefined ? { areaType: input.areaType } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: { pincodes: { select: { pincode: true } } },
    });
    return this.mapArea(updated);
  }

  async addAreaPincode(
    input: CreateAreaPincodeBody,
  ): Promise<{ id: string; areaId: string; pincode: string; isActive: boolean }> {
    const area = await this.prisma.serviceArea.findUnique({ where: { id: input.areaId } });
    if (!area) {
      throw new HttpError(404, 'AREA_NOT_FOUND', 'Service area not found');
    }
    try {
      return await this.prisma.areaPincode.create({
        data: {
          areaId: input.areaId,
          pincode: input.pincode,
          isActive: input.isActive,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, 'PINCODE_ALREADY_EXISTS', 'Pincode is already assigned');
      }
      throw error;
    }
  }

  async removeAreaPincode(areaId: string, pincode: string): Promise<boolean> {
    const result = await this.prisma.areaPincode.deleteMany({
      where: { areaId, pincode },
    });
    return result.count > 0;
  }

  async listCategories(activeOnly = true): Promise<Category[]> {
    return this.prisma.category.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
    });
  }

  async getCategoryById(id: string): Promise<Category | null> {
    return this.prisma.category.findUnique({ where: { id } });
  }

  async createCategory(input: CreateCategoryBody): Promise<Category> {
    try {
      return await this.prisma.category.create({
        data: {
          slug: input.slug,
          nameEn: input.nameEn,
          nameLocal: input.nameLocal ?? null,
          iconFileId: input.iconFileId ?? null,
          commissionBps: input.commissionBps,
          isActive: input.isActive,
          sortOrder: input.sortOrder,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, 'CATEGORY_SLUG_EXISTS', 'Category slug already exists');
      }
      throw error;
    }
  }

  async updateCategory(id: string, input: Partial<CreateCategoryBody>): Promise<Category | null> {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) {
      return null;
    }
    try {
      return await this.prisma.category.update({
        where: { id },
        data: {
          ...(input.slug !== undefined ? { slug: input.slug } : {}),
          ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
          ...(input.nameLocal !== undefined ? { nameLocal: input.nameLocal } : {}),
          ...(input.iconFileId !== undefined ? { iconFileId: input.iconFileId } : {}),
          ...(input.commissionBps !== undefined ? { commissionBps: input.commissionBps } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, 'CATEGORY_SLUG_EXISTS', 'Category slug already exists');
      }
      throw error;
    }
  }

  private async getServiceOfferingStatsMap(
    serviceIds: string[],
    areaId?: string,
  ): Promise<Map<string, { minPartnerPricePaise: number | null; activeProvidersCount: number }>> {
    if (serviceIds.length === 0) {
      return new Map();
    }
    const groups = await this.prisma.providerServiceOffering.groupBy({
      by: ['serviceId'],
      where: {
        serviceId: { in: serviceIds },
        isActive: true,
        provider: {
          onboardingStatus: 'active',
          user: { status: 'active' },
          ...(areaId ? { serviceAreas: { some: { areaId } } } : {}),
        },
      },
      _min: { customPricePaise: true },
      _count: { _all: true },
    });

    return new Map(
      groups.map((g) => [
        g.serviceId,
        {
          minPartnerPricePaise: g._min.customPricePaise ?? null,
          activeProvidersCount: g._count._all,
        },
      ]),
    );
  }

  async listServices(params: {
    categoryId?: string;
    areaId?: string;
    activeOnly?: boolean;
  }): Promise<ServiceSummary[]> {
    const services = await this.prisma.service.findMany({
      where: {
        ...(params.activeOnly !== false ? { isActive: true } : {}),
        ...(params.categoryId ? { categoryId: params.categoryId } : {}),
      },
      include: params.areaId
        ? {
            prices: {
              where: { areaId: params.areaId, isActive: true },
              take: 1,
            },
          }
        : undefined,
      orderBy: { nameEn: 'asc' },
    });

    const statsMap = await this.getServiceOfferingStatsMap(
      services.map((s) => s.id),
      params.areaId,
    );

    return services.map((svc) => {
      const stats = statsMap.get(svc.id);
      return {
        id: svc.id,
        categoryId: svc.categoryId,
        slug: svc.slug,
        nameEn: svc.nameEn,
        nameLocal: svc.nameLocal,
        description: svc.description,
        durationMinutes: svc.durationMinutes,
        gstRateBps: svc.gstRateBps,
        visitingChargePaise: svc.visitingChargePaise,
        ...(params.areaId
          ? {
              areaPricePaise:
                'prices' in svc && Array.isArray(svc.prices) && svc.prices[0]
                  ? svc.prices[0].basePricePaise
                  : null,
            }
          : {}),
        minPricePaise: svc.minPricePaise,
        maxPricePaise: svc.maxPricePaise,
        minPartnerPricePaise: stats?.minPartnerPricePaise ?? null,
        activeProvidersCount: stats?.activeProvidersCount ?? 0,
        isActive: svc.isActive,
      };
    });
  }

  async getServiceDetail(id: string, areaId?: string): Promise<ServiceDetail | null> {
    const svc = await this.prisma.service.findUnique({
      where: { id },
      include: {
        options: true,
        ...(areaId
          ? {
              prices: {
                where: { areaId, isActive: true },
                take: 1,
              },
            }
          : {}),
      },
    });
    if (!svc) {
      return null;
    }

    const statsMap = await this.getServiceOfferingStatsMap([svc.id], areaId);
    const stats = statsMap.get(svc.id);
    const prices = 'prices' in svc && Array.isArray(svc.prices) ? svc.prices : undefined;
    return {
      id: svc.id,
      categoryId: svc.categoryId,
      slug: svc.slug,
      nameEn: svc.nameEn,
      nameLocal: svc.nameLocal,
      description: svc.description,
      durationMinutes: svc.durationMinutes,
      gstRateBps: svc.gstRateBps,
      visitingChargePaise: svc.visitingChargePaise,
      ...(areaId ? { areaPricePaise: prices?.[0]?.basePricePaise ?? null } : {}),
      minPricePaise: svc.minPricePaise,
      maxPricePaise: svc.maxPricePaise,
      minPartnerPricePaise: stats?.minPartnerPricePaise ?? null,
      activeProvidersCount: stats?.activeProvidersCount ?? 0,
      isActive: svc.isActive,
      inclusions: svc.inclusions,
      exclusions: svc.exclusions,
      faqs: parseFaqs(svc.faqs),
      options: svc.options,
    };
  }

  async searchServices(q: string, areaId?: string): Promise<ServiceSummary[]> {
    const term = q.trim();
    const services = await this.prisma.service.findMany({
      where: {
        isActive: true,
        OR: [
          { nameEn: { contains: term, mode: 'insensitive' } },
          { nameLocal: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { slug: { contains: term, mode: 'insensitive' } },
        ],
      },
      include: areaId
        ? {
            prices: {
              where: { areaId, isActive: true },
              take: 1,
            },
          }
        : undefined,
      orderBy: { nameEn: 'asc' },
    });

    const statsMap = await this.getServiceOfferingStatsMap(
      services.map((s) => s.id),
      areaId,
    );

    return services.map((svc) => {
      const stats = statsMap.get(svc.id);
      return {
        id: svc.id,
        categoryId: svc.categoryId,
        slug: svc.slug,
        nameEn: svc.nameEn,
        nameLocal: svc.nameLocal,
        description: svc.description,
        durationMinutes: svc.durationMinutes,
        gstRateBps: svc.gstRateBps,
        visitingChargePaise: svc.visitingChargePaise,
        ...(areaId
          ? {
              areaPricePaise:
                'prices' in svc && Array.isArray(svc.prices) && svc.prices[0]
                  ? svc.prices[0].basePricePaise
                  : null,
            }
          : {}),
        minPricePaise: svc.minPricePaise,
        maxPricePaise: svc.maxPricePaise,
        minPartnerPricePaise: stats?.minPartnerPricePaise ?? null,
        activeProvidersCount: stats?.activeProvidersCount ?? 0,
        isActive: svc.isActive,
      };
    });
  }

  async createService(input: CreateServiceBody): Promise<ServiceDetail> {
    const category = await this.prisma.category.findUnique({ where: { id: input.categoryId } });
    if (!category) {
      throw new HttpError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }

    const minPricePaise = input.minPricePaise ?? null;
    const maxPricePaise = input.maxPricePaise ?? null;
    if (minPricePaise !== null && maxPricePaise !== null && maxPricePaise < minPricePaise) {
      throw new HttpError(
        400,
        'INVALID_PRICE_BOUNDS',
        'maxPricePaise must be greater than or equal to minPricePaise',
      );
    }

    try {
      const created = await this.prisma.service.create({
        data: {
          categoryId: input.categoryId,
          slug: input.slug,
          nameEn: input.nameEn,
          nameLocal: input.nameLocal ?? null,
          description: input.description,
          inclusions: input.inclusions,
          exclusions: input.exclusions,
          faqs: input.faqs as Prisma.InputJsonValue,
          durationMinutes: input.durationMinutes,
          gstRateBps: input.gstRateBps,
          visitingChargePaise: input.visitingChargePaise,
          minPricePaise,
          maxPricePaise,
          isActive: input.isActive,
        },
        include: { options: true },
      });

      return {
        id: created.id,
        categoryId: created.categoryId,
        slug: created.slug,
        nameEn: created.nameEn,
        nameLocal: created.nameLocal,
        description: created.description,
        durationMinutes: created.durationMinutes,
        gstRateBps: created.gstRateBps,
        visitingChargePaise: created.visitingChargePaise,
        minPricePaise: created.minPricePaise,
        maxPricePaise: created.maxPricePaise,
        minPartnerPricePaise: null,
        activeProvidersCount: 0,
        isActive: created.isActive,
        inclusions: created.inclusions,
        exclusions: created.exclusions,
        faqs: parseFaqs(created.faqs),
        options: created.options,
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, 'SERVICE_SLUG_EXISTS', 'Service slug already exists');
      }
      throw error;
    }
  }

  async updateService(id: string, input: UpdateServiceBody): Promise<ServiceDetail | null> {
    const existing = await this.prisma.service.findUnique({ where: { id } });
    if (!existing) {
      return null;
    }
    const nextMinPrice =
      input.minPricePaise !== undefined ? input.minPricePaise : existing.minPricePaise;
    const nextMaxPrice =
      input.maxPricePaise !== undefined ? input.maxPricePaise : existing.maxPricePaise;
    if (nextMinPrice !== null && nextMaxPrice !== null && nextMaxPrice < nextMinPrice) {
      throw new HttpError(
        400,
        'INVALID_PRICE_BOUNDS',
        'maxPricePaise must be greater than or equal to minPricePaise',
      );
    }

    try {
      const updated = await this.prisma.service.update({
        where: { id },
        data: {
          ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
          ...(input.slug !== undefined ? { slug: input.slug } : {}),
          ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
          ...(input.nameLocal !== undefined ? { nameLocal: input.nameLocal } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.inclusions !== undefined ? { inclusions: input.inclusions } : {}),
          ...(input.exclusions !== undefined ? { exclusions: input.exclusions } : {}),
          ...(input.faqs !== undefined ? { faqs: input.faqs as Prisma.InputJsonValue } : {}),
          ...(input.durationMinutes !== undefined
            ? { durationMinutes: input.durationMinutes }
            : {}),
          ...(input.gstRateBps !== undefined ? { gstRateBps: input.gstRateBps } : {}),
          ...(input.visitingChargePaise !== undefined
            ? { visitingChargePaise: input.visitingChargePaise }
            : {}),
          ...(input.minPricePaise !== undefined ? { minPricePaise: input.minPricePaise } : {}),
          ...(input.maxPricePaise !== undefined ? { maxPricePaise: input.maxPricePaise } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        include: { options: true },
      });
      const statsMap = await this.getServiceOfferingStatsMap([updated.id]);
      const stats = statsMap.get(updated.id);
      return {
        id: updated.id,
        categoryId: updated.categoryId,
        slug: updated.slug,
        nameEn: updated.nameEn,
        nameLocal: updated.nameLocal,
        description: updated.description,
        durationMinutes: updated.durationMinutes,
        gstRateBps: updated.gstRateBps,
        visitingChargePaise: updated.visitingChargePaise,
        minPricePaise: updated.minPricePaise,
        maxPricePaise: updated.maxPricePaise,
        minPartnerPricePaise: stats?.minPartnerPricePaise ?? null,
        activeProvidersCount: stats?.activeProvidersCount ?? 0,
        isActive: updated.isActive,
        inclusions: updated.inclusions,
        exclusions: updated.exclusions,
        faqs: parseFaqs(updated.faqs),
        options: updated.options,
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, 'SERVICE_SLUG_EXISTS', 'Service slug already exists');
      }
      throw error;
    }
  }

  async createServiceOption(
    serviceId: string,
    input: CreateServiceOptionBody,
  ): Promise<ServiceOption> {
    const svc = await this.prisma.service.findUnique({ where: { id: serviceId } });
    if (!svc) {
      throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found');
    }
    return this.prisma.serviceOption.create({
      data: {
        serviceId,
        name: input.name,
        optionType: input.optionType,
        priceDeltaPaise: input.priceDeltaPaise,
        durationDeltaMinutes: input.durationDeltaMinutes,
      },
    });
  }

  async upsertServicePrice(input: UpsertServicePriceBody): Promise<ServicePrice> {
    const [svc, area] = await Promise.all([
      this.prisma.service.findUnique({ where: { id: input.serviceId } }),
      this.prisma.serviceArea.findUnique({ where: { id: input.areaId } }),
    ]);
    if (!svc) {
      throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found');
    }
    if (!area) {
      throw new HttpError(404, 'AREA_NOT_FOUND', 'Service area not found');
    }

    return this.prisma.servicePrice.upsert({
      where: {
        serviceId_areaId: {
          serviceId: input.serviceId,
          areaId: input.areaId,
        },
      },
      update: {
        basePricePaise: input.basePricePaise,
        isActive: input.isActive,
      },
      create: {
        serviceId: input.serviceId,
        areaId: input.areaId,
        basePricePaise: input.basePricePaise,
        isActive: input.isActive,
      },
    });
  }

  async listRateCardItems(categoryId?: string, activeOnly = true): Promise<RateCardItem[]> {
    return this.prisma.rateCardItem.findMany({
      where: {
        ...(activeOnly ? { isActive: true } : {}),
        ...(categoryId ? { categoryId } : {}),
      },
      orderBy: { title: 'asc' },
    });
  }

  async createRateCardItem(input: CreateRateCardItemBody): Promise<RateCardItem> {
    const category = await this.prisma.category.findUnique({ where: { id: input.categoryId } });
    if (!category) {
      throw new HttpError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }
    return this.prisma.rateCardItem.create({
      data: {
        categoryId: input.categoryId,
        title: input.title,
        unit: input.unit,
        pricePaise: input.pricePaise,
        isActive: input.isActive,
      },
    });
  }

  async listAvailableProviders(params: {
    areaId: string;
    categoryId: string;
    serviceIds?: string[];
    slotDate?: string;
    slotStart?: string;
    lat?: number;
    lng?: number;
  }): Promise<AvailableProviderSummary[]> {
    const profiles = await this.prisma.providerProfile.findMany({
      where: {
        onboardingStatus: 'active',
        user: { status: 'active' },
        serviceAreas: { some: { areaId: params.areaId } },
        categories: { some: { categoryId: params.categoryId } },
      },
      include: {
        stats: true,
        availability: true,
        lastLocation: true,
        serviceAreas: {
          include: { area: { select: { name: true } } },
          orderBy: { area: { name: 'asc' } },
        },
      },
    });

    if (profiles.length === 0) {
      return [];
    }

    const providerIds = profiles.map((p) => p.userId);
    const slotStartMin = params.slotStart ? parseTimeToMinutes(params.slotStart) : null;
    const requestedServiceIds = params.serviceIds ? Array.from(new Set(params.serviceIds)) : [];

    const [
      busyBookings,
      penaltyGroups,
      declinedGroups,
      providerOfferingRows,
      requestedServices,
      areaServicePrices,
    ] = await Promise.all([
      params.slotDate && slotStartMin !== null
        ? this.prisma.booking.findMany({
            where: {
              providerId: { in: providerIds },
              slotDate: params.slotDate,
              status: { notIn: ['cancelled', 'completed'] },
            },
            select: { providerId: true, slotStart: true, slotEnd: true },
          })
        : Promise.resolve([]),
      this.prisma.providerPenalty.groupBy({
        by: ['providerId'],
        where: { providerId: { in: providerIds } },
        _count: { _all: true },
      }),
      this.prisma.jobOffer.groupBy({
        by: ['providerId'],
        where: { providerId: { in: providerIds }, status: 'declined' },
        _count: { _all: true },
      }),
      requestedServiceIds.length > 0
        ? this.prisma.providerServiceOffering.findMany({
            where: {
              providerId: { in: providerIds },
              serviceId: { in: requestedServiceIds },
            },
          })
        : Promise.resolve([]),
      requestedServiceIds.length > 0
        ? this.prisma.service.findMany({
            where: { id: { in: requestedServiceIds } },
            select: { id: true, durationMinutes: true },
          })
        : Promise.resolve([]),
      requestedServiceIds.length > 0
        ? this.prisma.servicePrice.findMany({
            where: {
              serviceId: { in: requestedServiceIds },
              areaId: params.areaId,
              isActive: true,
            },
            select: { serviceId: true, basePricePaise: true },
          })
        : Promise.resolve([]),
    ]);

    const busyIds = new Set<string>();
    if (slotStartMin !== null) {
      for (const b of busyBookings) {
        if (!b.providerId) continue;
        const bStart = parseTimeToMinutes(b.slotStart);
        const bEnd = parseTimeToMinutes(b.slotEnd);
        if (bStart <= slotStartMin && slotStartMin < bEnd) {
          busyIds.add(b.providerId);
        }
      }
    }

    const penaltyMap = new Map(penaltyGroups.map((g) => [g.providerId, g._count._all]));
    const declinedMap = new Map(declinedGroups.map((g) => [g.providerId, g._count._all]));
    const offeringsByProvider = new Map<string, typeof providerOfferingRows>();
    for (const row of providerOfferingRows) {
      const list = offeringsByProvider.get(row.providerId) ?? [];
      list.push(row);
      offeringsByProvider.set(row.providerId, list);
    }
    const fallbackAreaPrices = new Map(
      areaServicePrices.map((p) => [p.serviceId, p.basePricePaise]),
    );
    const defaultDurations = new Map(requestedServices.map((s) => [s.id, s.durationMinutes]));

    const results: AvailableProviderSummary[] = [];
    for (const profile of profiles) {
      if (busyIds.has(profile.userId)) continue;

      const offeringSummary = computeProviderOfferingsSummary({
        requestedServiceIds,
        providerOfferings: offeringsByProvider.get(profile.userId) ?? [],
        fallbackAreaPrices,
        defaultDurations,
      });
      if (offeringSummary.excluded) continue;

      const completedJobs = profile.stats?.completedJobs ?? 0;
      const reliabilityPercent = computeReliabilityPercent({
        completedJobs,
        penaltyCount: penaltyMap.get(profile.userId) ?? 0,
        declinedCount: declinedMap.get(profile.userId) ?? 0,
      });
      const originAreaName = profile.serviceAreas[0]?.area.name ?? null;
      const distanceKm =
        profile.lastLocation && params.lat !== undefined && params.lng !== undefined
          ? haversineKm(profile.lastLocation.lat, profile.lastLocation.lng, params.lat, params.lng)
          : null;

      results.push({
        providerId: profile.userId,
        fullName: profile.fullName,
        tier: profile.stats?.tier ?? 'bronze',
        avgRating: profile.stats?.avgRating ?? 0,
        completedJobs,
        reliabilityPercent,
        originAreaName,
        distanceKm,
        isOnline: profile.availability?.isOnline ?? false,
        ...(requestedServiceIds.length > 0
          ? {
              estimatedSubtotalPaise: offeringSummary.estimatedSubtotalPaise ?? null,
              customDurationMinutes: offeringSummary.customDurationMinutes ?? null,
              customHighlights: offeringSummary.customHighlights ?? [],
              serviceOfferings: offeringSummary.serviceOfferings ?? [],
            }
          : {}),
      });
    }

    return results.sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      if (b.avgRating !== a.avgRating) return b.avgRating - a.avgRating;
      if (a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) {
        return a.distanceKm - b.distanceKm;
      }
      if (a.distanceKm !== null && b.distanceKm === null) return -1;
      if (a.distanceKm === null && b.distanceKm !== null) return 1;
      if (b.completedJobs !== a.completedJobs) return b.completedJobs - a.completedJobs;
      return a.fullName.localeCompare(b.fullName);
    });
  }

  async listBanners(areaId?: string, activeOnly = true): Promise<Banner[]> {
    return this.prisma.banner.findMany({
      where: {
        ...(activeOnly ? { isActive: true } : {}),
        ...(areaId ? { OR: [{ areaId: null }, { areaId }] } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
    });
  }

  async createBanner(input: CreateBannerBody): Promise<Banner> {
    return this.prisma.banner.create({
      data: {
        title: input.title,
        imageFileId: input.imageFileId ?? null,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        areaId: input.areaId ?? null,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
    });
  }

  async createFileRecord(input: {
    id: string;
    ownerUserId: string;
    visibility: FileVisibility;
    storageKey: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<StoredFileRecord> {
    return this.prisma.file.create({
      data: {
        id: input.id,
        ownerUserId: input.ownerUserId,
        visibility: input.visibility,
        storageKey: input.storageKey,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
      },
    });
  }

  async findFileById(id: string): Promise<StoredFileRecord | null> {
    return this.prisma.file.findUnique({ where: { id } });
  }

  // Step 3 — Provider KYC, Device Tokens & Notifications

  async getProviderStatus(providerId: string): Promise<ProviderStatusResponse | null> {
    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId: providerId },
      include: {
        documents: { orderBy: { createdAt: 'asc' } },
        bankAccount: true,
        serviceAreas: { select: { areaId: true } },
        categories: { select: { categoryId: true } },
        availability: { select: { isOnline: true } },
      },
    });

    if (!profile) {
      return null;
    }

    return {
      providerId: profile.userId,
      fullName: profile.fullName,
      onboardingStatus: profile.onboardingStatus,
      isOnline: profile.availability?.isOnline ?? false,
      documents: profile.documents.map((doc) => this.mapProviderDoc(doc)),
      bankAccount: profile.bankAccount
        ? {
            accountHolder: profile.bankAccount.accountHolder,
            accountLast4: profile.bankAccount.accountLast4,
            ifsc: profile.bankAccount.ifsc,
            upiIdMasked: this.decryptAndMaskUpi(profile.bankAccount.upiIdEncrypted),
          }
        : null,
      areaIds: profile.serviceAreas.map((a) => a.areaId),
      categoryIds: profile.categories.map((c) => c.categoryId),
    };
  }

  async updateProviderPreferences(
    providerId: string,
    input: {
      areaIds: string[];
      categoryIds: string[];
      bankAccount?: ProviderBankAccountInputEncrypted;
    },
  ): Promise<ProviderStatusResponse> {
    const uniqueAreaIds = Array.from(new Set(input.areaIds));
    const uniqueCategoryIds = Array.from(new Set(input.categoryIds));

    const [areasCount, categoriesCount] = await Promise.all([
      this.prisma.serviceArea.count({ where: { id: { in: uniqueAreaIds } } }),
      this.prisma.category.count({ where: { id: { in: uniqueCategoryIds } } }),
    ]);
    if (areasCount !== uniqueAreaIds.length) {
      throw new HttpError(400, 'INVALID_AREA_IDS', 'One or more service area IDs do not exist');
    }
    if (categoriesCount !== uniqueCategoryIds.length) {
      throw new HttpError(400, 'INVALID_CATEGORY_IDS', 'One or more category IDs do not exist');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.providerServiceArea.deleteMany({ where: { providerId } });
      await tx.providerServiceArea.createMany({
        data: uniqueAreaIds.map((areaId) => ({ providerId, areaId })),
      });

      await tx.providerCategory.deleteMany({ where: { providerId } });
      await tx.providerCategory.createMany({
        data: uniqueCategoryIds.map((categoryId) => ({ providerId, categoryId })),
      });

      if (input.bankAccount) {
        await tx.providerBankAccount.upsert({
          where: { providerId },
          update: {
            accountHolder: input.bankAccount.accountHolder,
            accountNumberEncrypted: input.bankAccount.accountNumberEncrypted,
            accountLast4: input.bankAccount.accountLast4,
            ifsc: input.bankAccount.ifsc,
            upiIdEncrypted: input.bankAccount.upiIdEncrypted,
          },
          create: {
            providerId,
            accountHolder: input.bankAccount.accountHolder,
            accountNumberEncrypted: input.bankAccount.accountNumberEncrypted,
            accountLast4: input.bankAccount.accountLast4,
            ifsc: input.bankAccount.ifsc,
            upiIdEncrypted: input.bankAccount.upiIdEncrypted,
          },
        });
      }
    });

    const status = await this.getProviderStatus(providerId);
    if (!status) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }
    return status;
  }

  async upsertProviderDocument(input: {
    providerId: string;
    docType: ProviderDocType;
    fileId: string;
    maskedNumberEncrypted: string | null;
  }): Promise<ProviderDocument> {
    const existing = await this.prisma.providerDocument.findFirst({
      where: { providerId: input.providerId, docType: input.docType },
    });

    const saved = existing
      ? await this.prisma.providerDocument.update({
          where: { id: existing.id },
          data: {
            fileId: input.fileId,
            maskedNumberEncrypted: input.maskedNumberEncrypted,
            status: 'pending',
            rejectionReason: null,
            reviewedBy: null,
            reviewedAt: null,
          },
        })
      : await this.prisma.providerDocument.create({
          data: {
            providerId: input.providerId,
            docType: input.docType,
            fileId: input.fileId,
            maskedNumberEncrypted: input.maskedNumberEncrypted,
            status: 'pending',
          },
        });

    return this.mapProviderDoc(saved);
  }

  async submitProviderKyc(providerId: string): Promise<ProviderStatusResponse> {
    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId: providerId },
      include: {
        documents: true,
        serviceAreas: true,
        categories: true,
      },
    });
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }
    if (!['draft', 'rejected'].includes(profile.onboardingStatus)) {
      throw new HttpError(
        409,
        'INVALID_ONBOARDING_STATE',
        `Cannot submit KYC while status is ${profile.onboardingStatus}`,
      );
    }
    if (profile.serviceAreas.length === 0 || profile.categories.length === 0) {
      throw new HttpError(
        400,
        'PREFERENCES_REQUIRED',
        'Select at least one service area and category before submitting KYC',
      );
    }
    if (profile.documents.length === 0) {
      throw new HttpError(
        400,
        'DOCUMENTS_REQUIRED',
        'Upload at least one KYC document before submitting',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.providerProfile.update({
        where: { userId: providerId },
        data: {
          onboardingStatus: 'submitted',
          termsAcceptedAt: new Date(),
        },
      });
      await tx.providerStatusHistory.create({
        data: {
          providerId,
          fromStatus: profile.onboardingStatus,
          toStatus: 'submitted',
          reason: 'Provider submitted KYC for verification',
          actorUserId: providerId,
        },
      });
    });

    const status = await this.getProviderStatus(providerId);
    if (!status) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }
    return status;
  }

  private mapProviderServiceOffering(row: {
    id: string;
    providerId: string;
    serviceId: string;
    customPricePaise: number;
    customDurationMinutes: number | null;
    customNotes: string | null;
    isActive: boolean;
    updatedAt: Date;
  }): ProviderServiceOffering {
    return {
      id: row.id,
      providerId: row.providerId,
      serviceId: row.serviceId,
      customPricePaise: row.customPricePaise,
      customDurationMinutes: row.customDurationMinutes,
      customNotes: row.customNotes,
      isActive: row.isActive,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listProviderServiceOfferings(providerId: string): Promise<ProviderServiceCatalogItem[]> {
    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId: providerId },
      include: { categories: { select: { categoryId: true } } },
    });
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }

    const enabledCategoryIds = profile.categories.map((c) => c.categoryId);
    if (enabledCategoryIds.length === 0) {
      return [];
    }

    const [services, offerings] = await Promise.all([
      this.prisma.service.findMany({
        where: { isActive: true, categoryId: { in: enabledCategoryIds } },
        include: { category: { select: { nameEn: true } } },
        orderBy: { nameEn: 'asc' },
      }),
      this.prisma.providerServiceOffering.findMany({
        where: { providerId },
      }),
    ]);

    const offeringByService = new Map(offerings.map((o) => [o.serviceId, o]));

    return services.map((svc) => {
      const existing = offeringByService.get(svc.id);
      return {
        serviceId: svc.id,
        categoryId: svc.categoryId,
        categoryName: svc.category.nameEn,
        slug: svc.slug,
        nameEn: svc.nameEn,
        nameLocal: svc.nameLocal,
        description: svc.description,
        durationMinutes: svc.durationMinutes,
        gstRateBps: svc.gstRateBps,
        visitingChargePaise: svc.visitingChargePaise,
        minPricePaise: svc.minPricePaise,
        maxPricePaise: svc.maxPricePaise,
        isActive: svc.isActive,
        offering: existing ? this.mapProviderServiceOffering(existing) : null,
      };
    });
  }

  async upsertProviderServiceOfferings(
    providerId: string,
    offerings: UpsertProviderServiceItem[],
  ): Promise<ProviderServiceCatalogItem[]> {
    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId: providerId },
      include: { categories: { select: { categoryId: true } } },
    });
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }

    const enabledCategoryIds = new Set(profile.categories.map((c) => c.categoryId));
    const serviceIds = Array.from(new Set(offerings.map((o) => o.serviceId)));

    if (serviceIds.length > 0) {
      const services = await this.prisma.service.findMany({
        where: { id: { in: serviceIds }, isActive: true },
      });
      const serviceMap = new Map(services.map((s) => [s.id, s]));

      for (const item of offerings) {
        const svc = serviceMap.get(item.serviceId);
        if (!svc) {
          throw new HttpError(404, 'SERVICE_NOT_FOUND', `Service ${item.serviceId} not found`);
        }
        if (!enabledCategoryIds.has(svc.categoryId)) {
          throw new HttpError(
            400,
            'CATEGORY_NOT_ENABLED',
            `Service ${svc.nameEn} belongs to a category not enabled in provider preferences`,
          );
        }
        if (
          (svc.minPricePaise !== null && item.customPricePaise < svc.minPricePaise) ||
          (svc.maxPricePaise !== null && item.customPricePaise > svc.maxPricePaise)
        ) {
          throw new HttpError(
            400,
            'PRICE_OUT_OF_BOUNDS',
            `Custom price ${item.customPricePaise} is outside allowed bounds [${svc.minPricePaise ?? 0}, ${svc.maxPricePaise ?? 'unlimited'}]`,
          );
        }
      }

      await this.prisma.$transaction(
        offerings.map((item) =>
          this.prisma.providerServiceOffering.upsert({
            where: {
              providerId_serviceId: {
                providerId,
                serviceId: item.serviceId,
              },
            },
            update: {
              customPricePaise: item.customPricePaise,
              customDurationMinutes: item.customDurationMinutes ?? null,
              customNotes: item.customNotes ?? null,
              isActive: item.isActive,
            },
            create: {
              providerId,
              serviceId: item.serviceId,
              customPricePaise: item.customPricePaise,
              customDurationMinutes: item.customDurationMinutes ?? null,
              customNotes: item.customNotes ?? null,
              isActive: item.isActive,
            },
          }),
        ),
      );
    }

    return this.listProviderServiceOfferings(providerId);
  }

  async listAdminProviders(status?: ProviderOnboardingStatus): Promise<AdminProviderSummary[]> {
    const rows = await this.prisma.providerProfile.findMany({
      where: status ? { onboardingStatus: status } : undefined,
      include: {
        user: { select: { phone: true, createdAt: true } },
        _count: { select: { documents: true } },
        stats: true,
      },
      orderBy: { user: { createdAt: 'desc' } },
    });

    return rows.map((row) => ({
      userId: row.userId,
      phone: row.user.phone,
      fullName: row.fullName,
      onboardingStatus: row.onboardingStatus,
      documentsCount: row._count.documents,
      tier: row.stats?.tier ?? 'bronze',
      avgRating: row.stats?.avgRating ?? 0,
      completedJobs: row.stats?.completedJobs ?? 0,
      createdAt: row.user.createdAt.toISOString(),
    }));
  }

  async reviewProviderDocument(input: {
    providerId: string;
    docId: string;
    decision: 'approved' | 'rejected';
    rejectionReason?: string | null;
    reviewerUserId: string;
  }): Promise<ProviderDocument> {
    const doc = await this.prisma.providerDocument.findFirst({
      where: { id: input.docId, providerId: input.providerId },
    });
    if (!doc) {
      throw new HttpError(404, 'DOCUMENT_NOT_FOUND', 'Provider document not found');
    }

    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId: input.providerId },
    });
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }

    const reviewedAt = new Date();
    const updatedDoc = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.providerDocument.update({
        where: { id: doc.id },
        data: {
          status: input.decision,
          rejectionReason: input.decision === 'rejected' ? (input.rejectionReason ?? null) : null,
          reviewedBy: input.reviewerUserId,
          reviewedAt,
        },
      });

      const allDocs = await tx.providerDocument.findMany({
        where: { providerId: input.providerId },
      });

      let nextStatus: ProviderOnboardingStatus = profile.onboardingStatus;
      if (input.decision === 'rejected') {
        nextStatus = 'rejected';
      } else if (allDocs.length > 0 && allDocs.every((d) => d.status === 'approved')) {
        nextStatus = 'approved';
      } else if (profile.onboardingStatus === 'submitted') {
        nextStatus = 'under_review';
      }

      if (nextStatus !== profile.onboardingStatus) {
        await tx.providerProfile.update({
          where: { userId: input.providerId },
          data: { onboardingStatus: nextStatus },
        });
        await tx.providerStatusHistory.create({
          data: {
            providerId: input.providerId,
            fromStatus: profile.onboardingStatus,
            toStatus: nextStatus,
            reason:
              input.decision === 'rejected'
                ? (input.rejectionReason ?? 'KYC document rejected')
                : 'KYC document approved',
            actorUserId: input.reviewerUserId,
          },
        });
      }

      return saved;
    });

    return this.mapProviderDoc(updatedDoc);
  }

  async activateProvider(input: {
    providerId: string;
    actorUserId: string;
    reason?: string;
  }): Promise<ProviderStatusResponse> {
    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId: input.providerId },
      include: { documents: true },
    });
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }

    const hasApprovedDoc = profile.documents.some((d) => d.status === 'approved');
    const hasUnapprovedDoc = profile.documents.some((d) => d.status !== 'approved');
    if (!hasApprovedDoc || hasUnapprovedDoc) {
      throw new HttpError(
        400,
        'KYC_INCOMPLETE',
        'All uploaded KYC documents must be approved before activation',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.providerProfile.update({
        where: { userId: input.providerId },
        data: { onboardingStatus: 'active' },
      });
      await tx.providerStats.upsert({
        where: { providerId: input.providerId },
        update: {},
        create: {
          providerId: input.providerId,
          avgRating: 0,
          completedJobs: 0,
          tier: 'bronze',
        },
      });
      await tx.providerStatusHistory.create({
        data: {
          providerId: input.providerId,
          fromStatus: profile.onboardingStatus,
          toStatus: 'active',
          reason: input.reason ?? 'Activated by verifier',
          actorUserId: input.actorUserId,
        },
      });
    });

    const status = await this.getProviderStatus(input.providerId);
    if (!status) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }
    return status;
  }

  async suspendProvider(input: {
    providerId: string;
    actorUserId: string;
    reason?: string;
  }): Promise<ProviderStatusResponse> {
    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId: input.providerId },
    });
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.providerProfile.update({
        where: { userId: input.providerId },
        data: { onboardingStatus: 'suspended' },
      });
      await tx.providerAvailability.upsert({
        where: { providerId: input.providerId },
        update: { isOnline: false },
        create: { providerId: input.providerId, isOnline: false },
      });
      await tx.providerStatusHistory.create({
        data: {
          providerId: input.providerId,
          fromStatus: profile.onboardingStatus,
          toStatus: 'suspended',
          reason: input.reason ?? 'Suspended by verifier',
          actorUserId: input.actorUserId,
        },
      });
    });

    const status = await this.getProviderStatus(input.providerId);
    if (!status) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }
    return status;
  }

  async registerDeviceToken(input: {
    userId: string;
    platform: DevicePlatform;
    fcmToken: string;
  }): Promise<void> {
    await this.prisma.deviceToken.upsert({
      where: {
        userId_fcmToken: {
          userId: input.userId,
          fcmToken: input.fcmToken,
        },
      },
      update: { platform: input.platform },
      create: {
        userId: input.userId,
        platform: input.platform,
        fcmToken: input.fcmToken,
      },
    });
  }

  async listUserDeviceTokens(userId: string): Promise<string[]> {
    const rows = await this.prisma.deviceToken.findMany({
      where: { userId },
      select: { fcmToken: true },
    });
    return rows.map((r) => r.fcmToken);
  }

  async createNotification(input: {
    userId: string;
    channel: 'push' | 'in_app';
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }): Promise<NotificationItem> {
    const created = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        channel: input.channel,
        title: input.title,
        body: input.body,
        data: (input.data ?? {}) as Prisma.InputJsonValue,
      },
    });
    return {
      id: created.id,
      channel: created.channel,
      title: created.title,
      body: created.body,
      data: created.data,
      readAt: created.readAt ? created.readAt.toISOString() : null,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listNotifications(userId: string): Promise<NotificationItem[]> {
    const rows = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      id: row.id,
      channel: row.channel,
      title: row.title,
      body: row.body,
      data: row.data,
      readAt: row.readAt ? row.readAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async markNotificationRead(
    userId: string,
    notificationId: string,
  ): Promise<NotificationItem | null> {
    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });
    if (!existing) {
      return null;
    }
    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: existing.readAt ?? new Date() },
    });
    return {
      id: updated.id,
      channel: updated.channel,
      title: updated.title,
      body: updated.body,
      data: updated.data,
      readAt: updated.readAt ? updated.readAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  // Step 4 — Addresses, Slots & Bookings

  async listAddresses(customerId: string): Promise<Address[]> {
    return this.prisma.address.findMany({
      where: { customerId },
      orderBy: [{ isDefault: 'desc' }, { houseNo: 'asc' }],
    });
  }

  async getAddressById(id: string): Promise<Address | null> {
    return this.prisma.address.findUnique({ where: { id } });
  }

  private async resolveServiceableArea(pincode: string, city?: string): Promise<ServiceArea> {
    let areaCheck = await this.checkAreaByPincode(pincode);
    if ((!areaCheck.serviceable || !areaCheck.area) && city) {
      areaCheck = await this.checkAreaByCity(city);
    }
    if (!areaCheck.serviceable || !areaCheck.area) {
      throw new HttpError(
        400,
        'AREA_NOT_SERVICEABLE',
        `Pincode ${pincode} is not currently serviceable`,
      );
    }
    return areaCheck.area;
  }

  async createAddress(customerId: string, input: CreateAddressBody): Promise<Address> {
    const area = await this.resolveServiceableArea(input.pincode, input.city);

    const areaId = area.id;
    return this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.address.updateMany({
          where: { customerId, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.address.create({
        data: {
          customerId,
          label: input.label,
          areaId,
          pincode: input.pincode,
          houseNo: input.houseNo,
          landmark: input.landmark ?? null,
          street: input.street,
          lat: input.lat,
          lng: input.lng,
          isDefault: input.isDefault,
        },
      });
    });
  }

  async updateAddress(
    customerId: string,
    id: string,
    input: Partial<CreateAddressBody>,
  ): Promise<Address | null> {
    const existing = await this.prisma.address.findFirst({ where: { id, customerId } });
    if (!existing) {
      return null;
    }

    let nextAreaId = existing.areaId;
    if (input.pincode !== undefined && input.pincode !== existing.pincode) {
      const area = await this.resolveServiceableArea(input.pincode, input.city);
      nextAreaId = area.id;
    }

    return this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.address.updateMany({
          where: { customerId, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.address.update({
        where: { id },
        data: {
          ...(input.label !== undefined ? { label: input.label } : {}),
          ...(input.pincode !== undefined ? { pincode: input.pincode, areaId: nextAreaId } : {}),
          ...(input.houseNo !== undefined ? { houseNo: input.houseNo } : {}),
          ...(input.landmark !== undefined ? { landmark: input.landmark } : {}),
          ...(input.street !== undefined ? { street: input.street } : {}),
          ...(input.lat !== undefined ? { lat: input.lat } : {}),
          ...(input.lng !== undefined ? { lng: input.lng } : {}),
          ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
        },
      });
    });
  }

  async deleteAddress(customerId: string, id: string): Promise<boolean> {
    const existing = await this.prisma.address.findFirst({ where: { id, customerId } });
    if (!existing) {
      return false;
    }
    await this.prisma.address.delete({ where: { id } });
    return true;
  }

  async listSlotRules(): Promise<SlotRule[]> {
    return this.prisma.slotRule.findMany({
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  async createSlotRule(input: CreateSlotRuleBody): Promise<SlotRule> {
    if (parseTimeToMinutes(input.startTime) >= parseTimeToMinutes(input.endTime)) {
      throw new HttpError(400, 'INVALID_SLOT_RANGE', 'startTime must be before endTime');
    }
    const [area, category] = await Promise.all([
      this.prisma.serviceArea.findUnique({ where: { id: input.areaId } }),
      this.prisma.category.findUnique({ where: { id: input.categoryId } }),
    ]);
    if (!area) {
      throw new HttpError(404, 'AREA_NOT_FOUND', 'Service area not found');
    }
    if (!category) {
      throw new HttpError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }

    return this.prisma.slotRule.create({
      data: {
        areaId: input.areaId,
        categoryId: input.categoryId,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
        slotMinutes: input.slotMinutes,
        capacity: input.capacity,
        isActive: input.isActive,
      },
    });
  }

  async listAvailableSlots(
    areaId: string,
    categoryId: string,
    date: string,
  ): Promise<AvailableSlot[]> {
    const dayOfWeek = getDayOfWeekFromDate(date);
    const rules = await this.prisma.slotRule.findMany({
      where: { areaId, categoryId, dayOfWeek, isActive: true },
      orderBy: { startTime: 'asc' },
    });
    if (rules.length === 0) {
      return [];
    }

    const bookings = await this.prisma.booking.findMany({
      where: {
        areaId,
        categoryId,
        slotDate: date,
        status: { not: 'cancelled' },
      },
      select: { slotStart: true, slotEnd: true },
    });

    const slotCounts = new Map<string, number>();
    for (const b of bookings) {
      const key = `${b.slotStart}-${b.slotEnd}`;
      slotCounts.set(key, (slotCounts.get(key) ?? 0) + 1);
    }

    const capacityByWindow = new Map<
      string,
      { slotStart: string; slotEnd: string; capacity: number }
    >();
    for (const rule of rules) {
      const windows = generateSlotWindows(rule.startTime, rule.endTime, rule.slotMinutes);
      for (const w of windows) {
        const key = `${w.slotStart}-${w.slotEnd}`;
        const existing = capacityByWindow.get(key);
        capacityByWindow.set(key, {
          slotStart: w.slotStart,
          slotEnd: w.slotEnd,
          capacity: (existing?.capacity ?? 0) + rule.capacity,
        });
      }
    }

    return Array.from(capacityByWindow.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, window]) => ({
        slotStart: window.slotStart,
        slotEnd: window.slotEnd,
        remainingCapacity: Math.max(0, window.capacity - (slotCounts.get(key) ?? 0)),
      }));
  }

  private decryptOtp(encrypted: string | null | undefined): string | null {
    if (!encrypted) return null;
    try {
      return decryptSensitive(encrypted, this.encryptionSecret);
    } catch {
      return null;
    }
  }

  private getVisibleOtpsForBooking(
    booking: {
      status: BookingStatus;
      startOtpEncrypted?: string | null;
      endOtpEncrypted?: string | null;
    },
    viewerRole?: PrimaryRole,
  ): { startOtp?: string | null; endOtp?: string | null } | undefined {
    if (viewerRole !== 'customer') {
      return undefined;
    }
    const startOtp =
      booking.status === 'on_the_way' || booking.status === 'arrived'
        ? this.decryptOtp(booking.startOtpEncrypted)
        : null;
    const endOtp =
      booking.status === 'in_progress' ? this.decryptOtp(booking.endOtpEncrypted) : null;
    return { startOtp, endOtp };
  }

  private mapBookingDetail(
    booking: {
      id: string;
      bookingCode: string;
      customerId: string;
      providerId: string | null;
      areaId: string;
      categoryId: string;
      slotDate: string;
      slotStart: string;
      slotEnd: string;
      status: BookingStatus;
      subtotalPaise: number;
      discountPaise: number;
      visitingChargePaise: number;
      extrasPaise: number;
      gstPaise: number;
      totalPaise: number;
      commissionPaise: number;
      startOtpEncrypted?: string | null;
      endOtpEncrypted?: string | null;
      createdAt: Date;
      addressSnapshot: unknown;
      notes: string | null;
      items: Array<{
        id: string;
        serviceId: string;
        titleSnapshot: string;
        quantity: number;
        unitPricePaise: number;
        lineTotalPaise: number;
      }>;
      extras: Array<{
        id: string;
        bookingId: string;
        rateCardItemId: string | null;
        title: string;
        quantity: number;
        unitPricePaise: number;
        status: 'pending' | 'approved' | 'rejected';
        respondedAt: Date | null;
      }>;
      statusHistory: Array<{
        fromStatus: BookingStatus | null;
        toStatus: BookingStatus;
        reason: string | null;
        createdAt: Date;
      }>;
    },
    otps?: { startOtp?: string | null; endOtp?: string | null },
  ): BookingDetail {
    return {
      id: booking.id,
      bookingCode: booking.bookingCode,
      customerId: booking.customerId,
      providerId: booking.providerId,
      areaId: booking.areaId,
      categoryId: booking.categoryId,
      slotDate: booking.slotDate,
      slotStart: booking.slotStart,
      slotEnd: booking.slotEnd,
      status: booking.status,
      subtotalPaise: booking.subtotalPaise,
      discountPaise: booking.discountPaise,
      visitingChargePaise: booking.visitingChargePaise,
      extrasPaise: booking.extrasPaise,
      gstPaise: booking.gstPaise,
      totalPaise: booking.totalPaise,
      commissionPaise: booking.commissionPaise,
      createdAt: booking.createdAt.toISOString(),
      addressSnapshot: (booking.addressSnapshot ?? {}) as Record<string, unknown>,
      notes: booking.notes,
      ...(otps?.startOtp !== undefined ? { startOtp: otps.startOtp } : {}),
      ...(otps?.endOtp !== undefined ? { endOtp: otps.endOtp } : {}),
      items: booking.items.map((item) => ({
        id: item.id,
        serviceId: item.serviceId,
        titleSnapshot: item.titleSnapshot,
        quantity: item.quantity,
        unitPricePaise: item.unitPricePaise,
        lineTotalPaise: item.lineTotalPaise,
      })),
      extras: booking.extras.map((ex) => ({
        id: ex.id,
        bookingId: ex.bookingId,
        rateCardItemId: ex.rateCardItemId,
        title: ex.title,
        quantity: ex.quantity,
        unitPricePaise: ex.unitPricePaise,
        status: ex.status,
        respondedAt: ex.respondedAt ? ex.respondedAt.toISOString() : null,
      })),
      statusHistory: booking.statusHistory.map((h) => ({
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        reason: h.reason,
        createdAt: h.createdAt.toISOString(),
      })),
    };
  }

  async createBooking(input: {
    customerId: string;
    createdByAdminId?: string | null;
    body: CreateBookingBody;
  }): Promise<BookingDetail> {
    const { body } = input;
    const dayOfWeek = getDayOfWeekFromDate(body.slotDate);
    const startOtp = generateFourDigitOtp();
    const endOtp = generateFourDigitOtp();

    const created = await this.prisma.$transaction(async (tx) => {
      const address = await tx.address.findFirst({
        where: { id: body.addressId, customerId: input.customerId },
      });
      if (!address) {
        throw new HttpError(404, 'ADDRESS_NOT_FOUND', 'Address not found for customer');
      }

      const category = await tx.category.findUnique({ where: { id: body.categoryId } });
      if (!category || !category.isActive) {
        throw new HttpError(404, 'CATEGORY_NOT_FOUND', 'Category not found or inactive');
      }

      // Lock matching active slot rules to serialize concurrent bookings for the same area/category/day
      const lockedRules = await tx.$queryRaw<
        Array<{
          id: string;
          start_time: string;
          end_time: string;
          slot_minutes: number;
          capacity: number;
        }>
      >`
        SELECT "id", "start_time", "end_time", "slot_minutes", "capacity"
        FROM "slot_rules"
        WHERE "area_id" = ${address.areaId}::uuid
          AND "category_id" = ${body.categoryId}::uuid
          AND "day_of_week" = ${dayOfWeek}
          AND "is_active" = true
        FOR UPDATE
      `;

      const matchingRules = lockedRules.filter((rule) =>
        doesSlotMatchRule(
          {
            startTime: rule.start_time,
            endTime: rule.end_time,
            slotMinutes: rule.slot_minutes,
          },
          body.slotStart,
          body.slotEnd,
        ),
      );
      if (matchingRules.length === 0) {
        throw new HttpError(400, 'SLOT_UNAVAILABLE', 'Selected slot is not available');
      }

      const totalCapacity = matchingRules.reduce((sum, rule) => sum + rule.capacity, 0);
      const existingCount = await tx.booking.count({
        where: {
          areaId: address.areaId,
          categoryId: body.categoryId,
          slotDate: body.slotDate,
          slotStart: body.slotStart,
          status: { not: 'cancelled' },
        },
      });
      if (existingCount >= totalCapacity) {
        throw new HttpError(409, 'SLOT_FULL', 'Selected time slot has reached capacity');
      }

      // Compute server-side price, GST & commission snapshot
      const serviceIds = Array.from(new Set(body.items.map((item) => item.serviceId)));
      const services = await tx.service.findMany({
        where: { id: { in: serviceIds }, isActive: true },
        include: {
          options: true,
          prices: { where: { areaId: address.areaId, isActive: true } },
        },
      });
      const serviceMap = new Map(services.map((s) => [s.id, s]));

      let subtotalPaise = 0;
      let maxVisitingChargePaise = 0;
      const computedItems: Array<{
        serviceId: string;
        titleSnapshot: string;
        quantity: number;
        unitPricePaise: number;
        optionsSnapshot: unknown;
        lineTotalPaise: number;
        gstRateBps: number;
      }> = [];

      for (const itemInput of body.items) {
        const svc = serviceMap.get(itemInput.serviceId);
        if (!svc || svc.categoryId !== body.categoryId) {
          throw new HttpError(
            400,
            'INVALID_SERVICE',
            `Service ${itemInput.serviceId} is unavailable for this category`,
          );
        }

        let basePricePaise: number | null = null;
        if (body.preferredProviderId) {
          const prefOffering = await tx.providerServiceOffering.findUnique({
            where: {
              providerId_serviceId: {
                providerId: body.preferredProviderId,
                serviceId: svc.id,
              },
            },
          });
          if (prefOffering && prefOffering.isActive) {
            basePricePaise = prefOffering.customPricePaise;
          }
        }
        if (basePricePaise === null) {
          const areaPrice = svc.prices[0];
          if (areaPrice) {
            basePricePaise = areaPrice.basePricePaise;
          }
        }
        if (basePricePaise === null) {
          const lowestOffering = await tx.providerServiceOffering.aggregate({
            where: {
              serviceId: svc.id,
              isActive: true,
              provider: {
                onboardingStatus: 'active',
                user: { status: 'active' },
                serviceAreas: { some: { areaId: address.areaId } },
              },
            },
            _min: { customPricePaise: true },
          });
          basePricePaise = lowestOffering._min.customPricePaise ?? null;
        }
        if (basePricePaise === null) {
          throw new HttpError(
            400,
            'SERVICE_NOT_PRICED_FOR_AREA',
            `Service ${svc.nameEn} is not priced in this service area`,
          );
        }

        const optionMap = new Map(svc.options.map((o) => [o.id, o]));
        const selectedOptions = itemInput.optionIds.map((optId) => {
          const opt = optionMap.get(optId);
          if (!opt) {
            throw new HttpError(400, 'INVALID_SERVICE_OPTION', `Invalid option ${optId}`);
          }
          return opt;
        });

        const optionDelta = selectedOptions.reduce((sum, opt) => sum + opt.priceDeltaPaise, 0);
        const unitPricePaise = Math.max(0, basePricePaise + optionDelta);
        const lineTotalPaise = unitPricePaise * itemInput.quantity;
        subtotalPaise += lineTotalPaise;
        maxVisitingChargePaise = Math.max(maxVisitingChargePaise, svc.visitingChargePaise);

        computedItems.push({
          serviceId: svc.id,
          titleSnapshot: svc.nameEn,
          quantity: itemInput.quantity,
          unitPricePaise,
          optionsSnapshot: selectedOptions.map((o) => ({
            id: o.id,
            name: o.name,
            optionType: o.optionType,
            priceDeltaPaise: o.priceDeltaPaise,
          })),
          lineTotalPaise,
          gstRateBps: svc.gstRateBps,
        });
      }

      let discountPaise = 0;
      let appliedCouponId: string | null = null;
      if (body.couponCode) {
        const normalizedCode = body.couponCode.trim().toUpperCase();
        const coupon = await tx.coupon.findUnique({ where: { code: normalizedCode } });
        if (!coupon) {
          throw new HttpError(400, 'COUPON_INVALID', 'Invalid coupon code');
        }
        const [totalRedemptions, userRedemptions] = await Promise.all([
          tx.couponRedemption.count({ where: { couponId: coupon.id } }),
          tx.couponRedemption.count({
            where: { couponId: coupon.id, userId: input.customerId },
          }),
        ]);
        discountPaise = calculateCouponDiscountPaise({
          coupon,
          subtotalPaise,
          totalRedemptions,
          userRedemptions,
        });
        appliedCouponId = coupon.id;
      }

      const discountedSubtotal = Math.max(0, subtotalPaise - discountPaise);
      const gstPaise = computedItems.reduce((sum, item) => {
        const proportion = subtotalPaise > 0 ? item.lineTotalPaise / subtotalPaise : 0;
        const taxableShare = Math.round((discountedSubtotal + maxVisitingChargePaise) * proportion);
        return sum + Math.round((taxableShare * item.gstRateBps) / 10000);
      }, 0);

      const totalPaise = discountedSubtotal + maxVisitingChargePaise + gstPaise;
      const commissionPaise = Math.round((discountedSubtotal * category.commissionBps) / 10000);

      const booking = await tx.booking.create({
        data: {
          bookingCode: generateBookingCode(),
          customerId: input.customerId,
          areaId: address.areaId,
          categoryId: body.categoryId,
          addressSnapshot: {
            id: address.id,
            label: address.label,
            pincode: address.pincode,
            houseNo: address.houseNo,
            landmark: address.landmark,
            street: address.street,
            lat: address.lat,
            lng: address.lng,
          },
          slotDate: body.slotDate,
          slotStart: body.slotStart,
          slotEnd: body.slotEnd,
          status: 'confirmed',
          subtotalPaise,
          discountPaise,
          visitingChargePaise: maxVisitingChargePaise,
          extrasPaise: 0,
          gstPaise,
          totalPaise,
          commissionPaise,
          startOtpHash: sha256Hex(startOtp),
          endOtpHash: sha256Hex(endOtp),
          startOtpEncrypted: encryptSensitive(startOtp, this.encryptionSecret),
          endOtpEncrypted: encryptSensitive(endOtp, this.encryptionSecret),
          preferredProviderId: body.preferredProviderId ?? null,
          notes: body.notes ?? null,
          createdByAdminId: input.createdByAdminId ?? null,
          items: {
            create: computedItems.map((item) => ({
              serviceId: item.serviceId,
              titleSnapshot: item.titleSnapshot,
              quantity: item.quantity,
              unitPricePaise: item.unitPricePaise,
              optionsSnapshot: item.optionsSnapshot as Prisma.InputJsonValue,
              lineTotalPaise: item.lineTotalPaise,
            })),
          },
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: 'confirmed',
              actorUserId: input.createdByAdminId ?? input.customerId,
              reason: 'Booking confirmed',
            },
          },
        },
        include: {
          items: true,
          extras: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });

      if (appliedCouponId && discountPaise > 0) {
        await tx.couponRedemption.create({
          data: {
            couponId: appliedCouponId,
            userId: input.customerId,
            bookingId: booking.id,
            discountPaise,
          },
        });
      }

      if (body.issuePhotoFileIds && body.issuePhotoFileIds.length > 0) {
        const files = await tx.file.findMany({
          where: { id: { in: body.issuePhotoFileIds }, ownerUserId: input.customerId },
          select: { id: true },
        });
        if (files.length !== body.issuePhotoFileIds.length) {
          throw new HttpError(400, 'INVALID_PHOTO_FILE', 'Invalid issue photo file reference');
        }
        await tx.bookingPhoto.createMany({
          data: body.issuePhotoFileIds.map((fileId) => ({
            bookingId: booking.id,
            stage: 'issue',
            fileId,
          })),
        });
      }

      return booking;
    });

    return this.mapBookingDetail(created, { startOtp, endOtp });
  }

  private mapBookingSummary(b: {
    id: string;
    bookingCode: string;
    customerId: string;
    providerId: string | null;
    areaId: string;
    categoryId: string;
    slotDate: string;
    slotStart: string;
    slotEnd: string;
    status: BookingStatus;
    subtotalPaise: number;
    discountPaise: number;
    visitingChargePaise: number;
    extrasPaise: number;
    gstPaise: number;
    totalPaise: number;
    commissionPaise: number;
    createdAt: Date;
  }): BookingSummary {
    return {
      id: b.id,
      bookingCode: b.bookingCode,
      customerId: b.customerId,
      providerId: b.providerId,
      areaId: b.areaId,
      categoryId: b.categoryId,
      slotDate: b.slotDate,
      slotStart: b.slotStart,
      slotEnd: b.slotEnd,
      status: b.status,
      subtotalPaise: b.subtotalPaise,
      discountPaise: b.discountPaise,
      visitingChargePaise: b.visitingChargePaise,
      extrasPaise: b.extrasPaise,
      gstPaise: b.gstPaise,
      totalPaise: b.totalPaise,
      commissionPaise: b.commissionPaise,
      createdAt: b.createdAt.toISOString(),
    };
  }

  async listCustomerBookings(customerId: string): Promise<BookingSummary[]> {
    const rows = await this.prisma.booking.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((b) => this.mapBookingSummary(b));
  }

  async listAdminBookings(status?: BookingStatus): Promise<BookingSummary[]> {
    const rows = await this.prisma.booking.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((b) => this.mapBookingSummary(b));
  }

  async getBookingDetail(
    bookingId: string,
    viewerRole?: PrimaryRole,
  ): Promise<BookingDetail | null> {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        items: true,
        extras: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!booking) {
      return null;
    }
    const otps = this.getVisibleOtpsForBooking(booking, viewerRole);
    return this.buildBookingDetailWithProvider(booking, otps);
  }

  async cancelBooking(input: {
    bookingId: string;
    actorUserId: string;
    reason: string;
    allowAnyCustomer?: boolean;
  }): Promise<BookingDetail> {
    const booking = await this.prisma.booking.findUnique({ where: { id: input.bookingId } });
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    if (!input.allowAnyCustomer && booking.customerId !== input.actorUserId) {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this booking');
    }
    if (booking.status === 'cancelled' || booking.status === 'completed') {
      throw new HttpError(
        409,
        'BOOKING_NOT_CANCELLABLE',
        `Cannot cancel booking in status ${booking.status}`,
      );
    }

    const updated = await this.prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: 'cancelled',
        statusHistory: {
          create: {
            fromStatus: booking.status,
            toStatus: 'cancelled',
            actorUserId: input.actorUserId,
            reason: input.reason,
          },
        },
      },
      include: {
        items: true,
        extras: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    return this.mapBookingDetail(updated);
  }

  async rescheduleBooking(input: {
    bookingId: string;
    actorUserId: string;
    slotDate: string;
    slotStart: string;
    slotEnd: string;
  }): Promise<BookingDetail> {
    const dayOfWeek = getDayOfWeekFromDate(input.slotDate);

    const updated = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: input.bookingId } });
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.customerId !== input.actorUserId) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this booking');
      }
      if (!['requested', 'confirmed', 'assigned'].includes(booking.status)) {
        throw new HttpError(
          409,
          'BOOKING_NOT_RESCHEDULABLE',
          `Cannot reschedule booking in status ${booking.status}`,
        );
      }

      const lockedRules = await tx.$queryRaw<
        Array<{
          id: string;
          start_time: string;
          end_time: string;
          slot_minutes: number;
          capacity: number;
        }>
      >`
        SELECT "id", "start_time", "end_time", "slot_minutes", "capacity"
        FROM "slot_rules"
        WHERE "area_id" = ${booking.areaId}::uuid
          AND "category_id" = ${booking.categoryId}::uuid
          AND "day_of_week" = ${dayOfWeek}
          AND "is_active" = true
        FOR UPDATE
      `;

      const matchingRules = lockedRules.filter((rule) =>
        doesSlotMatchRule(
          {
            startTime: rule.start_time,
            endTime: rule.end_time,
            slotMinutes: rule.slot_minutes,
          },
          input.slotStart,
          input.slotEnd,
        ),
      );
      if (matchingRules.length === 0) {
        throw new HttpError(400, 'SLOT_UNAVAILABLE', 'Selected slot is not available');
      }

      const totalCapacity = matchingRules.reduce((sum, rule) => sum + rule.capacity, 0);
      const existingCount = await tx.booking.count({
        where: {
          id: { not: booking.id },
          areaId: booking.areaId,
          categoryId: booking.categoryId,
          slotDate: input.slotDate,
          slotStart: input.slotStart,
          status: { not: 'cancelled' },
        },
      });
      if (existingCount >= totalCapacity) {
        throw new HttpError(409, 'SLOT_FULL', 'Selected time slot has reached capacity');
      }

      return tx.booking.update({
        where: { id: booking.id },
        data: {
          slotDate: input.slotDate,
          slotStart: input.slotStart,
          slotEnd: input.slotEnd,
          statusHistory: {
            create: {
              fromStatus: booking.status,
              toStatus: booking.status,
              actorUserId: input.actorUserId,
              reason: `Rescheduled to ${input.slotDate} ${input.slotStart}-${input.slotEnd}`,
            },
          },
        },
        include: {
          items: true,
          extras: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    return this.mapBookingDetail(updated);
  }

  async requestBookingReassign(input: {
    bookingId: string;
    actorUserId: string;
    reason?: string;
    excludeCurrentProvider: boolean;
  }): Promise<{ booking: BookingDetail; previousProviderId: string | null }> {
    const result = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: input.bookingId } });
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.customerId !== input.actorUserId) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this booking');
      }
      if (!['requested', 'confirmed', 'assigned', 'on_the_way'].includes(booking.status)) {
        throw new HttpError(
          400,
          'BOOKING_NOT_REASSIGNABLE',
          `Cannot request reassignment for booking in status ${booking.status}`,
        );
      }

      const now = new Date();
      const previousProviderId = booking.providerId;

      await tx.assignment.updateMany({
        where: { bookingId: booking.id, releasedAt: null },
        data: { releasedAt: now },
      });

      if (input.excludeCurrentProvider && previousProviderId) {
        const existingOffer = await tx.jobOffer.findFirst({
          where: { bookingId: booking.id, providerId: previousProviderId },
        });
        if (existingOffer) {
          await tx.jobOffer.update({
            where: { id: existingOffer.id },
            data: { status: 'declined' },
          });
        } else {
          await tx.jobOffer.create({
            data: {
              bookingId: booking.id,
              providerId: previousProviderId,
              status: 'declined',
              expiresAt: now,
            },
          });
        }
      }

      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: {
          providerId: null,
          status: 'requested',
          ...(input.excludeCurrentProvider ? { preferredProviderId: null } : {}),
          statusHistory: {
            create: {
              fromStatus: booking.status,
              toStatus: 'requested',
              actorUserId: input.actorUserId,
              reason: input.reason ?? 'Customer requested a different service partner',
            },
          },
        },
        include: {
          items: true,
          extras: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });

      return { updated, previousProviderId };
    });

    return {
      booking: await this.buildBookingDetailWithProvider(result.updated),
      previousProviderId: result.previousProviderId,
    };
  }

  private async buildBookingDetailWithProvider(
    booking: Parameters<PrismaDomainStore['mapBookingDetail']>[0],
    otps?: { startOtp?: string | null; endOtp?: string | null },
  ): Promise<BookingDetail> {
    const base = this.mapBookingDetail(booking, otps);
    if (!booking.providerId) {
      return { ...base, providerInfo: null };
    }
    const [profile, penaltyCount, declinedCount] = await Promise.all([
      this.prisma.providerProfile.findUnique({
        where: { userId: booking.providerId },
        include: {
          user: { select: { phone: true } },
          stats: true,
          lastLocation: true,
          serviceAreas: {
            include: { area: { select: { name: true } } },
            orderBy: { area: { name: 'asc' } },
          },
        },
      }),
      this.prisma.providerPenalty.count({ where: { providerId: booking.providerId } }),
      this.prisma.jobOffer.count({
        where: { providerId: booking.providerId, status: 'declined' },
      }),
    ]);

    const completedJobs = profile?.stats?.completedJobs ?? 0;
    const reliabilityPercent = computeReliabilityPercent({
      completedJobs,
      penaltyCount,
      declinedCount,
    });
    const originAreaName = profile?.serviceAreas[0]?.area.name ?? null;
    const addrCoords = extractSnapshotCoords(booking.addressSnapshot);
    const distanceKm =
      profile?.lastLocation && addrCoords
        ? haversineKm(
            profile.lastLocation.lat,
            profile.lastLocation.lng,
            addrCoords.lat,
            addrCoords.lng,
          )
        : null;

    return {
      ...base,
      providerInfo: profile
        ? {
            id: booking.providerId,
            fullName: profile.fullName,
            phone: profile.user.phone,
            avgRating: profile.stats?.avgRating ?? 0,
            tier: profile.stats?.tier ?? 'bronze',
            completedJobs,
            reliabilityPercent,
            originAreaName,
            distanceKm,
          }
        : null,
    };
  }

  private async ensureActiveProvider(providerId: string): Promise<void> {
    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId: providerId },
      include: { user: { select: { status: true } } },
    });
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }
    if (profile.onboardingStatus !== 'active' || profile.user.status !== 'active') {
      throw new HttpError(
        403,
        'PROVIDER_NOT_ACTIVE',
        `Provider account is ${profile.onboardingStatus} and must be active`,
      );
    }
  }

  private hasSlotOverlap(
    existing: Array<{ id: string; slotDate: string; slotStart: string; slotEnd: string }>,
    target: { id: string; slotDate: string; slotStart: string; slotEnd: string },
  ): boolean {
    const tStart = parseTimeToMinutes(target.slotStart);
    const tEnd = parseTimeToMinutes(target.slotEnd);
    return existing.some(
      (b) =>
        b.id !== target.id &&
        b.slotDate === target.slotDate &&
        doTimeSlotsOverlap(
          tStart,
          tEnd,
          parseTimeToMinutes(b.slotStart),
          parseTimeToMinutes(b.slotEnd),
        ),
    );
  }

  private toProviderJobSummary(
    b: {
      id: string;
      bookingCode: string;
      status: BookingStatus;
      slotDate: string;
      slotStart: string;
      slotEnd: string;
      addressSnapshot: unknown;
      subtotalPaise: number;
      visitingChargePaise: number;
      totalPaise: number;
      gstPaise: number;
      commissionPaise: number;
      area: { name: string };
      category: { nameEn: string };
    },
    offerId?: string | null,
    providerLoc?: { lat: number; lng: number } | null,
  ): ProviderJobSummary {
    const snapshot = (b.addressSnapshot ?? {}) as Record<string, unknown>;
    const addrCoords = extractSnapshotCoords(snapshot);
    const distanceKm =
      providerLoc && addrCoords
        ? haversineKm(providerLoc.lat, providerLoc.lng, addrCoords.lat, addrCoords.lng)
        : null;
    return {
      ...(offerId !== undefined ? { offerId } : {}),
      bookingId: b.id,
      bookingCode: b.bookingCode,
      status: b.status,
      categoryName: b.category.nameEn,
      areaName: b.area.name,
      slotDate: b.slotDate,
      slotStart: b.slotStart,
      slotEnd: b.slotEnd,
      addressText: formatAddressSnapshot(snapshot),
      localityLabel: buildLocalityLabel(snapshot, b.area.name),
      distanceKm,
      subtotalPaise: b.subtotalPaise,
      visitingChargePaise: b.visitingChargePaise,
      commissionPaise: b.commissionPaise,
      gstPaise: b.gstPaise,
      providerEarningPaise: Math.max(0, b.totalPaise - b.gstPaise - b.commissionPaise),
      totalPaise: b.totalPaise,
    };
  }

  // Step 5 — Dispatch & Matching

  async setProviderOnline(providerId: string, isOnline: boolean): Promise<{ isOnline: boolean }> {
    await this.ensureActiveProvider(providerId);
    if (!isOnline) {
      const activeCount = await this.prisma.booking.count({
        where: {
          providerId,
          status: { in: ['assigned', 'on_the_way', 'arrived', 'in_progress'] },
        },
      });
      if (activeCount > 0) {
        throw new HttpError(
          409,
          'ACTIVE_JOB_IN_PROGRESS',
          'Complete your active job before going offline',
        );
      }
    }
    const saved = await this.prisma.providerAvailability.upsert({
      where: { providerId },
      update: { isOnline },
      create: { providerId, isOnline },
    });
    return { isOnline: saved.isOnline };
  }

  async dispatchBooking(
    bookingId: string,
    options?: { excludeProviderIds?: string[] },
  ): Promise<{ offeredProviderIds: string[] }> {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (
      !booking ||
      booking.providerId !== null ||
      !['requested', 'confirmed'].includes(booking.status)
    ) {
      return { offeredProviderIds: [] };
    }

    const excludedSet = new Set(options?.excludeProviderIds ?? []);
    const candidates = await this.prisma.providerProfile.findMany({
      where: {
        onboardingStatus: 'active',
        user: { status: 'active' },
        availability: { isOnline: true },
        serviceAreas: { some: { areaId: booking.areaId } },
        categories: { some: { categoryId: booking.categoryId } },
      },
      select: { userId: true },
    });

    if (candidates.length === 0) {
      return { offeredProviderIds: [] };
    }

    const candidateIds = candidates.map((c) => c.userId).filter((id) => !excludedSet.has(id));
    if (candidateIds.length === 0) {
      return { offeredProviderIds: [] };
    }

    const [existingOffers, busyBookings] = await Promise.all([
      this.prisma.jobOffer.findMany({
        where: { bookingId, providerId: { in: candidateIds } },
      }),
      this.prisma.booking.findMany({
        where: {
          providerId: { in: candidateIds },
          slotDate: booking.slotDate,
          status: { notIn: ['cancelled', 'completed'] },
        },
        select: { id: true, providerId: true, slotDate: true, slotStart: true, slotEnd: true },
      }),
    ]);

    const offerByProvider = new Map(existingOffers.map((o) => [o.providerId, o]));
    const eligibleProviderIds = candidateIds.filter((providerId) => {
      const providerBookings = busyBookings.filter((b) => b.providerId === providerId);
      return !this.hasSlotOverlap(providerBookings, booking);
    });

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const offeredProviderIds: string[] = [];
    const toCreate: Array<{ bookingId: string; providerId: string; expiresAt: Date }> = [];

    if (booking.preferredProviderId && eligibleProviderIds.includes(booking.preferredProviderId)) {
      const existingPrefOffer = offerByProvider.get(booking.preferredProviderId);
      if (!existingPrefOffer) {
        await this.prisma.jobOffer.create({
          data: { bookingId, providerId: booking.preferredProviderId, expiresAt },
        });
        return { offeredProviderIds: [booking.preferredProviderId] };
      }
      if (existingPrefOffer.status === 'pending') {
        return { offeredProviderIds: [booking.preferredProviderId] };
      }
    }

    for (const providerId of eligibleProviderIds) {
      const existingOffer = offerByProvider.get(providerId);
      if (existingOffer) {
        if (existingOffer.status === 'pending') {
          offeredProviderIds.push(providerId);
        }
        continue;
      }

      toCreate.push({ bookingId, providerId, expiresAt });
      offeredProviderIds.push(providerId);
    }

    if (toCreate.length > 0) {
      await this.prisma.jobOffer.createMany({ data: toCreate });
    }

    return { offeredProviderIds };
  }

  async listProviderJobs(providerId: string): Promise<ProviderJobSummary[]> {
    await this.ensureActiveProvider(providerId);

    const [offers, providerLoc, availability] = await Promise.all([
      this.prisma.jobOffer.findMany({
        where: {
          providerId,
          status: 'pending',
          booking: {
            providerId: null,
            status: { in: ['requested', 'confirmed'] },
          },
        },
        include: {
          booking: {
            include: {
              area: { select: { name: true } },
              category: { select: { nameEn: true } },
            },
          },
        },
        orderBy: [{ booking: { slotDate: 'asc' } }, { booking: { slotStart: 'asc' } }],
      }),
      this.prisma.providerLastLocation.findUnique({ where: { providerId } }),
      this.prisma.providerAvailability.findUnique({ where: { providerId } }),
    ]);

    const results = offers.map((o) => this.toProviderJobSummary(o.booking, o.id, providerLoc));
    const seenBookingIds = new Set(offers.map((o) => o.bookingId));

    if (availability?.isOnline) {
      const [areas, cats, declinedOffers, activeBookings] = await Promise.all([
        this.prisma.providerServiceArea.findMany({
          where: { providerId },
          select: { areaId: true },
        }),
        this.prisma.providerCategory.findMany({
          where: { providerId },
          select: { categoryId: true },
        }),
        this.prisma.jobOffer.findMany({
          where: { providerId, status: 'declined' },
          select: { bookingId: true },
        }),
        this.prisma.booking.findMany({
          where: {
            providerId,
            status: { notIn: ['cancelled', 'completed'] },
          },
          select: { id: true, slotDate: true, slotStart: true, slotEnd: true },
        }),
      ]);

      const declinedIds = new Set(declinedOffers.map((d) => d.bookingId));
      const areaIds = areas.map((a) => a.areaId);
      const categoryIds = cats.map((c) => c.categoryId);

      if (areaIds.length > 0 && categoryIds.length > 0) {
        const openBookings = await this.prisma.booking.findMany({
          where: {
            providerId: null,
            status: { in: ['requested', 'confirmed'] },
            areaId: { in: areaIds },
            categoryId: { in: categoryIds },
          },
          include: {
            area: { select: { name: true } },
            category: { select: { nameEn: true } },
          },
        });

        for (const b of openBookings) {
          if (seenBookingIds.has(b.id) || declinedIds.has(b.id)) continue;
          if (this.hasSlotOverlap(activeBookings, b)) continue;
          results.push(this.toProviderJobSummary(b, null, providerLoc));
        }
      }
    }

    return results.sort(
      (a, b) => a.slotDate.localeCompare(b.slotDate) || a.slotStart.localeCompare(b.slotStart),
    );
  }

  async getProviderJobDetail(providerId: string, bookingId: string): Promise<BookingDetail> {
    await this.ensureActiveProvider(providerId);
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        items: true,
        extras: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }

    if (booking.providerId !== providerId) {
      const offer = await this.prisma.jobOffer.findFirst({
        where: { bookingId, providerId, status: { not: 'declined' } },
      });
      if (!offer) {
        const [hasArea, hasCat] = await Promise.all([
          this.prisma.providerServiceArea.findUnique({
            where: { providerId_areaId: { providerId, areaId: booking.areaId } },
          }),
          this.prisma.providerCategory.findUnique({
            where: { providerId_categoryId: { providerId, categoryId: booking.categoryId } },
          }),
        ]);
        const isOpenMatch =
          booking.providerId === null &&
          ['requested', 'confirmed'].includes(booking.status) &&
          hasArea !== null &&
          hasCat !== null;
        if (!isOpenMatch) {
          throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this job');
        }
      }
    }

    return this.buildBookingDetailWithProvider(booking);
  }

  async acceptProviderJob(providerId: string, bookingId: string): Promise<BookingDetail> {
    await this.ensureActiveProvider(providerId);

    const updatedBooking = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }

      const activeBookings = await tx.booking.findMany({
        where: {
          providerId,
          slotDate: booking.slotDate,
          status: { notIn: ['cancelled', 'completed'] },
        },
        select: { id: true, slotDate: true, slotStart: true, slotEnd: true },
      });
      if (this.hasSlotOverlap(activeBookings, booking)) {
        throw new HttpError(
          409,
          'PROVIDER_SLOT_CLASH',
          'You already have a conflicting job in this slot',
        );
      }

      const atomicUpdate = await tx.booking.updateMany({
        where: {
          id: bookingId,
          providerId: null,
          status: { in: ['requested', 'confirmed'] },
        },
        data: {
          providerId,
          status: 'assigned',
        },
      });
      if (atomicUpdate.count === 0) {
        throw new HttpError(
          409,
          'BOOKING_ALREADY_ASSIGNED',
          'Booking has already been assigned or is no longer open',
        );
      }

      await tx.assignment.upsert({
        where: { bookingId },
        update: { providerId, assignedBy: 'auto', assignedAt: new Date(), releasedAt: null },
        create: { bookingId, providerId, assignedBy: 'auto' },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          fromStatus: booking.status,
          toStatus: 'assigned',
          actorUserId: providerId,
          reason: 'Accepted by service partner',
        },
      });

      await tx.jobOffer.updateMany({
        where: { bookingId, providerId, status: 'pending' },
        data: { status: 'accepted' },
      });
      await tx.jobOffer.updateMany({
        where: { bookingId, providerId: { not: providerId }, status: 'pending' },
        data: { status: 'expired' },
      });

      return tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: {
          items: true,
          extras: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    return this.buildBookingDetailWithProvider(updatedBooking);
  }

  async declineProviderJob(providerId: string, bookingId: string): Promise<{ success: boolean }> {
    await this.ensureActiveProvider(providerId);
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }

    const existing = await this.prisma.jobOffer.findFirst({
      where: { bookingId, providerId },
    });
    if (existing) {
      await this.prisma.jobOffer.update({
        where: { id: existing.id },
        data: { status: 'declined' },
      });
    } else {
      await this.prisma.jobOffer.create({
        data: {
          bookingId,
          providerId,
          status: 'declined',
          expiresAt: new Date(),
        },
      });
    }
    return { success: true };
  }

  async listProviderSchedule(providerId: string): Promise<ProviderJobSummary[]> {
    await this.ensureActiveProvider(providerId);
    const [rows, providerLoc] = await Promise.all([
      this.prisma.booking.findMany({
        where: { providerId, status: { not: 'cancelled' } },
        include: {
          area: { select: { name: true } },
          category: { select: { nameEn: true } },
        },
        orderBy: [{ slotDate: 'asc' }, { slotStart: 'asc' }],
      }),
      this.prisma.providerLastLocation.findUnique({ where: { providerId } }),
    ]);
    return rows.map((b) => this.toProviderJobSummary(b, undefined, providerLoc));
  }

  async listUnassignedBookings(): Promise<BookingSummary[]> {
    const rows = await this.prisma.booking.findMany({
      where: {
        providerId: null,
        status: { in: ['requested', 'confirmed'] },
      },
      orderBy: [{ slotDate: 'asc' }, { slotStart: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((b) => this.mapBookingSummary(b));
  }

  async adminAssignBooking(input: {
    bookingId: string;
    providerId: string;
    actorUserId: string;
    reason?: string;
  }): Promise<{ booking: BookingDetail; previousProviderId: string | null }> {
    await this.ensureActiveProvider(input.providerId);

    const result = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: input.bookingId } });
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (['completed', 'cancelled'].includes(booking.status)) {
        throw new HttpError(
          409,
          'BOOKING_NOT_ASSIGNABLE',
          `Cannot assign booking in status ${booking.status}`,
        );
      }

      const activeBookings = await tx.booking.findMany({
        where: {
          providerId: input.providerId,
          slotDate: booking.slotDate,
          status: { notIn: ['cancelled', 'completed'] },
        },
        select: { id: true, slotDate: true, slotStart: true, slotEnd: true },
      });
      if (this.hasSlotOverlap(activeBookings, booking)) {
        throw new HttpError(
          409,
          'PROVIDER_SLOT_CLASH',
          'Target provider has a conflicting booking in this time slot',
        );
      }

      const previousProviderId = booking.providerId;
      const nextStatus: BookingStatus = ['requested', 'confirmed'].includes(booking.status)
        ? 'assigned'
        : booking.status;

      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: {
          providerId: input.providerId,
          status: nextStatus,
          statusHistory: {
            create: {
              fromStatus: booking.status,
              toStatus: nextStatus,
              actorUserId: input.actorUserId,
              reason: input.reason ?? 'Assigned by operations admin',
            },
          },
        },
        include: {
          items: true,
          extras: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });

      await tx.assignment.upsert({
        where: { bookingId: booking.id },
        update: {
          providerId: input.providerId,
          assignedBy: 'admin',
          assignedAt: new Date(),
          releasedAt: null,
        },
        create: {
          bookingId: booking.id,
          providerId: input.providerId,
          assignedBy: 'admin',
        },
      });

      await tx.jobOffer.updateMany({
        where: { bookingId: booking.id, status: 'pending' },
        data: { status: 'expired' },
      });

      return { updated, previousProviderId };
    });

    return {
      booking: await this.buildBookingDetailWithProvider(result.updated),
      previousProviderId: result.previousProviderId,
    };
  }

  // Step 6 — Execution, Tracking & Safety

  async updateJobStatus(input: {
    bookingId: string;
    providerId: string;
    body: JobStatusUpdateBody;
  }): Promise<BookingDetail> {
    const { bookingId, providerId, body } = input;

    const updated = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.providerId !== providerId) {
        throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to this booking');
      }

      if (body.clientEventId) {
        const existingEvent = await tx.jobEvent.findUnique({
          where: { clientEventId: body.clientEventId },
        });
        if (existingEvent) {
          if (existingEvent.bookingId === bookingId && existingEvent.providerId === providerId) {
            return tx.booking.findUniqueOrThrow({
              where: { id: bookingId },
              include: {
                items: true,
                extras: true,
                statusHistory: { orderBy: { createdAt: 'asc' } },
              },
            });
          }
          throw new HttpError(409, 'DUPLICATE_CLIENT_EVENT_ID', 'clientEventId already used');
        }
      }

      const expectedNext = ALLOWED_JOB_TRANSITIONS[booking.status];
      if (expectedNext !== body.status) {
        throw new HttpError(
          409,
          'INVALID_STATUS_TRANSITION',
          `Cannot transition job from ${booking.status} to ${body.status}`,
        );
      }

      if (body.status === 'in_progress') {
        if (!body.otp) {
          throw new HttpError(
            400,
            'OTP_REQUIRED',
            '4-digit start OTP is required to start the job',
          );
        }
        if (!verifySha256Hex(body.otp, booking.startOtpHash)) {
          throw new HttpError(400, 'INVALID_START_OTP', 'Invalid start OTP');
        }
      }

      if (body.status === 'completed') {
        if (!body.otp) {
          throw new HttpError(
            400,
            'OTP_REQUIRED',
            '4-digit end OTP is required to complete the job',
          );
        }
        if (!verifySha256Hex(body.otp, booking.endOtpHash)) {
          throw new HttpError(400, 'INVALID_END_OTP', 'Invalid end OTP');
        }
      }

      const photoCreates: Array<{
        bookingId: string;
        stage: 'before' | 'after';
        fileId: string;
      }> = [];
      for (const fileId of body.beforePhotoFileIds ?? []) {
        const file = await tx.file.findUnique({ where: { id: fileId }, select: { id: true } });
        if (!file) {
          throw new HttpError(400, 'INVALID_PHOTO_FILE', 'Invalid before photo file reference');
        }
        photoCreates.push({ bookingId, stage: 'before', fileId });
      }
      for (const fileId of body.afterPhotoFileIds ?? []) {
        const file = await tx.file.findUnique({ where: { id: fileId }, select: { id: true } });
        if (!file) {
          throw new HttpError(400, 'INVALID_PHOTO_FILE', 'Invalid after photo file reference');
        }
        photoCreates.push({ bookingId, stage: 'after', fileId });
      }
      if (photoCreates.length > 0) {
        await tx.bookingPhoto.createMany({ data: photoCreates });
      }

      if (body.checklistResponses) {
        await tx.checklistResponse.create({
          data: {
            bookingId,
            responses: body.checklistResponses as Prisma.InputJsonValue,
          },
        });
      }

      await tx.jobEvent.create({
        data: {
          bookingId,
          providerId,
          clientEventId: body.clientEventId ?? randomUUID(),
          eventType: `status:${body.status}`,
          payload: body as unknown as Prisma.InputJsonValue,
          occurredAt: body.occurredAt ? new Date(body.occurredAt) : new Date(),
        },
      });

      return tx.booking.update({
        where: { id: bookingId },
        data: {
          status: body.status,
          statusHistory: {
            create: {
              fromStatus: booking.status,
              toStatus: body.status,
              actorUserId: providerId,
              reason: `Partner updated status to ${body.status}`,
            },
          },
        },
        include: {
          items: true,
          extras: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    if (body.status === 'completed') {
      await this.refreshProviderStatsPrisma(providerId);
    }

    return this.buildBookingDetailWithProvider(updated);
  }

  async recordLocationPing(input: {
    providerId: string;
    bookingId: string;
    lat: number;
    lng: number;
    recordedAt?: Date;
  }): Promise<{ success: boolean }> {
    const booking = await this.prisma.booking.findUnique({ where: { id: input.bookingId } });
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    if (booking.providerId !== input.providerId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to this booking');
    }

    const recordedAt = input.recordedAt ?? new Date();
    await this.prisma.$transaction([
      this.prisma.providerLastLocation.upsert({
        where: { providerId: input.providerId },
        update: { lat: input.lat, lng: input.lng, recordedAt },
        create: { providerId: input.providerId, lat: input.lat, lng: input.lng, recordedAt },
      }),
      this.prisma.locationPing.create({
        data: {
          bookingId: input.bookingId,
          providerId: input.providerId,
          lat: input.lat,
          lng: input.lng,
          recordedAt,
        },
      }),
    ]);

    return { success: true };
  }

  async listBookingExtras(bookingId: string): Promise<BookingExtra[]> {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { extras: true },
    });
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    return booking.extras.map((e) => ({
      id: e.id,
      bookingId: e.bookingId,
      rateCardItemId: e.rateCardItemId,
      title: e.title,
      quantity: e.quantity,
      unitPricePaise: e.unitPricePaise,
      status: e.status,
      respondedAt: e.respondedAt ? e.respondedAt.toISOString() : null,
    }));
  }

  async addBookingExtra(input: {
    bookingId: string;
    providerId: string;
    body: CreateBookingExtraBody;
  }): Promise<BookingExtra> {
    const booking = await this.prisma.booking.findUnique({ where: { id: input.bookingId } });
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    if (booking.providerId !== input.providerId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to this booking');
    }
    if (['completed', 'cancelled'].includes(booking.status)) {
      throw new HttpError(
        409,
        'BOOKING_CLOSED',
        `Cannot add extras to booking in status ${booking.status}`,
      );
    }
    if (input.body.rateCardItemId) {
      const rateItem = await this.prisma.rateCardItem.findUnique({
        where: { id: input.body.rateCardItemId },
      });
      if (!rateItem) {
        throw new HttpError(404, 'RATE_CARD_ITEM_NOT_FOUND', 'Rate card item not found');
      }
    }

    const extra = await this.prisma.bookingExtra.create({
      data: {
        bookingId: booking.id,
        rateCardItemId: input.body.rateCardItemId ?? null,
        title: input.body.title,
        quantity: input.body.quantity,
        unitPricePaise: input.body.unitPricePaise,
        status: 'pending',
      },
    });
    return {
      id: extra.id,
      bookingId: extra.bookingId,
      rateCardItemId: extra.rateCardItemId,
      title: extra.title,
      quantity: extra.quantity,
      unitPricePaise: extra.unitPricePaise,
      status: extra.status,
      respondedAt: extra.respondedAt ? extra.respondedAt.toISOString() : null,
    };
  }

  async respondBookingExtra(input: {
    bookingId: string;
    extraId: string;
    customerId: string;
    decision: 'approved' | 'rejected';
  }): Promise<BookingExtra> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: input.bookingId },
        include: {
          category: { select: { commissionBps: true } },
          items: { include: { service: { select: { gstRateBps: true } } }, take: 1 },
        },
      });
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.customerId !== input.customerId) {
        throw new HttpError(403, 'FORBIDDEN', 'Only the booking customer can respond to extras');
      }

      const extra = await tx.bookingExtra.findFirst({
        where: { id: input.extraId, bookingId: input.bookingId },
      });
      if (!extra) {
        throw new HttpError(404, 'BOOKING_EXTRA_NOT_FOUND', 'Booking extra not found');
      }
      if (extra.status !== 'pending') {
        throw new HttpError(409, 'EXTRA_ALREADY_RESPONDED', 'Extra has already been responded to');
      }

      const savedExtra = await tx.bookingExtra.update({
        where: { id: extra.id },
        data: {
          status: input.decision,
          respondedAt: new Date(),
        },
      });

      if (input.decision === 'approved') {
        const addedAmount = extra.quantity * extra.unitPricePaise;
        const gstRateBps = booking.items[0]?.service.gstRateBps ?? 1800;
        const commissionBps = booking.category.commissionBps;
        const addedGst = Math.round((addedAmount * gstRateBps) / 10000);
        const addedCommission = Math.round((addedAmount * commissionBps) / 10000);

        await tx.booking.update({
          where: { id: booking.id },
          data: {
            extrasPaise: { increment: addedAmount },
            gstPaise: { increment: addedGst },
            totalPaise: { increment: addedAmount + addedGst },
            commissionPaise: { increment: addedCommission },
          },
        });
      }

      return savedExtra;
    });

    return {
      id: updated.id,
      bookingId: updated.bookingId,
      rateCardItemId: updated.rateCardItemId,
      title: updated.title,
      quantity: updated.quantity,
      unitPricePaise: updated.unitPricePaise,
      status: updated.status,
      respondedAt: updated.respondedAt ? updated.respondedAt.toISOString() : null,
    };
  }

  async createSosAlert(input: {
    bookingId: string;
    userId: string;
    lat: number;
    lng: number;
    note?: string;
  }): Promise<SosAlert> {
    const booking = await this.prisma.booking.findUnique({ where: { id: input.bookingId } });
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    if (booking.customerId !== input.userId && booking.providerId !== input.userId) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'You do not have access to trigger SOS on this booking',
      );
    }

    const created = await this.prisma.sosAlert.create({
      data: {
        bookingId: booking.id,
        userId: input.userId,
        lat: input.lat,
        lng: input.lng,
        status: 'open',
      },
    });
    return {
      id: created.id,
      bookingId: created.bookingId,
      userId: created.userId,
      lat: created.lat,
      lng: created.lng,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listSosAlerts(): Promise<SosAlert[]> {
    const rows = await this.prisma.sosAlert.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      bookingId: r.bookingId,
      userId: r.userId,
      lat: r.lat,
      lng: r.lng,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async resolveSosAlert(input: {
    sosId: string;
    resolverUserId: string;
    status?: 'acknowledged' | 'resolved';
  }): Promise<SosAlert> {
    const existing = await this.prisma.sosAlert.findUnique({ where: { id: input.sosId } });
    if (!existing) {
      throw new HttpError(404, 'SOS_NOT_FOUND', 'SOS alert not found');
    }
    const updated = await this.prisma.sosAlert.update({
      where: { id: existing.id },
      data: {
        status: input.status ?? 'resolved',
        resolvedBy: input.resolverUserId,
      },
    });
    return {
      id: updated.id,
      bookingId: updated.bookingId,
      userId: updated.userId,
      lat: updated.lat,
      lng: updated.lng,
      status: updated.status,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async listChecklists(serviceId?: string): Promise<Checklist[]> {
    const rows = await this.prisma.checklist.findMany({
      where: serviceId ? { serviceId } : undefined,
    });
    return rows.map((r) => ({
      id: r.id,
      serviceId: r.serviceId,
      items: Array.isArray(r.items)
        ? r.items.filter((x): x is string => typeof x === 'string')
        : [],
    }));
  }

  async upsertChecklist(input: CreateChecklistBody): Promise<Checklist> {
    const service = await this.prisma.service.findUnique({ where: { id: input.serviceId } });
    if (!service) {
      throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found');
    }
    const existing = await this.prisma.checklist.findFirst({
      where: { serviceId: input.serviceId },
    });
    const saved = existing
      ? await this.prisma.checklist.update({
          where: { id: existing.id },
          data: { items: input.items as Prisma.InputJsonValue },
        })
      : await this.prisma.checklist.create({
          data: {
            serviceId: input.serviceId,
            items: input.items as Prisma.InputJsonValue,
          },
        });

    return {
      id: saved.id,
      serviceId: saved.serviceId,
      items: Array.isArray(saved.items)
        ? saved.items.filter((x): x is string => typeof x === 'string')
        : [],
    };
  }

  async listLiveMapProviders(): Promise<LiveMapProvider[]> {
    const providers = await this.prisma.providerProfile.findMany({
      where: {
        onboardingStatus: 'active',
        OR: [{ availability: { isOnline: true } }, { lastLocation: { isNot: null } }],
      },
      include: {
        availability: true,
        lastLocation: true,
        user: {
          include: {
            providerBookings: {
              where: { status: { in: ['assigned', 'on_the_way', 'arrived', 'in_progress'] } },
              select: { id: true },
              take: 1,
            },
          },
        },
      },
    });

    return providers.map((p) => ({
      providerId: p.userId,
      fullName: p.fullName,
      isOnline: p.availability?.isOnline ?? false,
      lat: p.lastLocation?.lat ?? null,
      lng: p.lastLocation?.lng ?? null,
      recordedAt: p.lastLocation ? p.lastLocation.recordedAt.toISOString() : null,
      activeBookingId: p.user.providerBookings[0]?.id ?? null,
    }));
  }

  async purgeOldLocationPings(retentionDays = 30): Promise<{ deletedCount: number }> {
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    const res = await this.prisma.locationPing.deleteMany({
      where: { recordedAt: { lt: cutoff } },
    });
    return { deletedCount: res.count };
  }

  // Step 7 — Payments, Ledger, Invoices & Payouts

  async recordProviderPayment(input: {
    bookingId: string;
    providerId: string;
    method: 'cash' | 'upi';
    amountPaise: number;
  }): Promise<PaymentRecord> {
    const booking = await this.prisma.booking.findUnique({ where: { id: input.bookingId } });
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    if (booking.providerId !== input.providerId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to this booking');
    }
    if (booking.status === 'cancelled') {
      throw new HttpError(409, 'BOOKING_CANCELLED', 'Cannot record payment for cancelled booking');
    }
    if (input.amountPaise !== booking.totalPaise) {
      throw new HttpError(
        400,
        'PAYMENT_AMOUNT_MISMATCH',
        `Expected payment amount ${booking.totalPaise} paise`,
      );
    }

    const existingConfirmed = await this.prisma.payment.findFirst({
      where: {
        bookingId: booking.id,
        status: { not: 'collected_by_provider' },
      },
    });
    if (existingConfirmed) {
      throw new HttpError(409, 'PAYMENT_ALREADY_CONFIRMED', 'Payment is already confirmed');
    }

    await this.paymentProvider.collectPayment({
      bookingId: booking.id,
      amountPaise: input.amountPaise,
      method: input.method,
    });

    const created = await this.prisma.payment.create({
      data: {
        bookingId: booking.id,
        providerId: input.providerId,
        method: input.method,
        amountPaise: input.amountPaise,
        status: 'collected_by_provider',
      },
    });
    return {
      id: created.id,
      bookingId: created.bookingId,
      providerId: created.providerId,
      method: created.method,
      amountPaise: created.amountPaise,
      status: created.status,
      collectedAt: created.collectedAt.toISOString(),
      confirmedAt: created.confirmedAt ? created.confirmedAt.toISOString() : null,
    };
  }

  async confirmCustomerPayment(input: {
    bookingId: string;
    customerId: string;
  }): Promise<PaymentRecord> {
    const result = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: input.bookingId } });
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.customerId !== input.customerId) {
        throw new HttpError(403, 'FORBIDDEN', 'Only the booking customer can confirm payment');
      }

      const payment = await tx.payment.findFirst({
        where: { bookingId: booking.id },
        orderBy: { collectedAt: 'desc' },
      });
      if (!payment) {
        throw new HttpError(400, 'PAYMENT_NOT_RECORDED', 'Provider has not recorded payment yet');
      }
      if (payment.status !== 'collected_by_provider') {
        return payment;
      }

      const confirmed = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'confirmed_by_customer',
          confirmedAt: new Date(),
        },
      });

      const lines = buildBalancedBookingLedger({
        totalPaise: booking.totalPaise,
        commissionPaise: booking.commissionPaise,
        gstPaise: booking.gstPaise,
        method: confirmed.method,
      });
      if (lines.length > 0) {
        await tx.ledgerEntry.createMany({
          data: lines.map((line) => ({
            bookingId: booking.id,
            account: line.account,
            direction: line.direction,
            amountPaise: line.amountPaise,
            entryType: line.entryType,
          })),
        });
      }

      const existingInvoice = await tx.invoice.findUnique({ where: { bookingId: booking.id } });
      if (!existingInvoice) {
        const invoiceNumber = `INV-${booking.bookingCode.replace(/^PSV-/, '')}`;
        const fileId = randomUUID();
        const invoiceFile = await tx.file.create({
          data: {
            id: fileId,
            ownerUserId: booking.customerId,
            visibility: 'private',
            storageKey: `private/invoice-${booking.id}-${fileId}.pdf`,
            mimeType: 'application/pdf',
            sizeBytes: 0,
          },
        });
        await tx.invoice.create({
          data: {
            bookingId: booking.id,
            invoiceNumber,
            fileId: invoiceFile.id,
            gstBreakup: buildGstBreakup(
              booking.totalPaise,
              booking.gstPaise,
            ) as Prisma.InputJsonValue,
            totalPaise: booking.totalPaise,
          },
        });
      }

      return confirmed;
    });

    return {
      id: result.id,
      bookingId: result.bookingId,
      providerId: result.providerId,
      method: result.method,
      amountPaise: result.amountPaise,
      status: result.status,
      collectedAt: result.collectedAt.toISOString(),
      confirmedAt: result.confirmedAt ? result.confirmedAt.toISOString() : null,
    };
  }

  async getProviderEarnings(providerId: string): Promise<ProviderEarningsResponse> {
    const [completedBookings, cashPayments, settlements, penalties, paidPayoutItems] =
      await Promise.all([
        this.prisma.booking.findMany({
          where: { providerId, status: 'completed' },
          select: { totalPaise: true, gstPaise: true, commissionPaise: true },
        }),
        this.prisma.payment.findMany({
          where: { providerId, method: 'cash' },
          select: { amountPaise: true },
        }),
        this.prisma.cashSettlement.findMany({
          where: { providerId },
          select: { amountPaise: true },
        }),
        this.prisma.providerPenalty.findMany({
          where: { providerId },
          select: { amountPaise: true },
        }),
        this.prisma.payoutItem.findMany({
          where: { providerId, payout: { status: 'paid' } },
          select: {
            grossPaise: true,
            commissionPaise: true,
            cashDeductedPaise: true,
            penaltiesPaise: true,
          },
        }),
      ]);

    const totalEarnedPaise = completedBookings.reduce(
      (sum, b) => sum + Math.max(0, b.totalPaise - b.gstPaise),
      0,
    );
    const commissionDeductedPaise = completedBookings.reduce(
      (sum, b) => sum + b.commissionPaise,
      0,
    );
    const cashCollected = cashPayments.reduce((sum, p) => sum + p.amountPaise, 0);
    const cashSettled = settlements.reduce((sum, s) => sum + s.amountPaise, 0);
    const penaltiesPaise = penalties.reduce((sum, p) => sum + p.amountPaise, 0);

    const paidOutGrossMinusComm = paidPayoutItems.reduce(
      (sum, item) => sum + (item.grossPaise - item.commissionPaise - item.penaltiesPaise),
      0,
    );
    const paidCashDeducted = paidPayoutItems.reduce((sum, item) => sum + item.cashDeductedPaise, 0);

    const cashHeldByProviderPaise = Math.max(0, cashCollected - cashSettled - paidCashDeducted);
    const unsettledNet =
      totalEarnedPaise -
      commissionDeductedPaise -
      penaltiesPaise -
      paidOutGrossMinusComm -
      cashHeldByProviderPaise;

    return {
      totalEarnedPaise,
      commissionDeductedPaise,
      cashHeldByProviderPaise,
      netPayableToProviderPaise: Math.max(0, unsettledNet),
      providerOwesPlatformPaise: Math.max(0, -unsettledNet),
      completedJobs: completedBookings.length,
    };
  }

  async getBookingInvoice(bookingId: string): Promise<Invoice | null> {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) return null;

    let inv = await this.prisma.invoice.findUnique({ where: { bookingId } });
    if (!inv) {
      if (booking.status !== 'completed') return null;

      const fileId = randomUUID();
      const invoiceFile = await this.prisma.file.create({
        data: {
          id: fileId,
          ownerUserId: booking.customerId,
          visibility: 'private',
          storageKey: `private/invoice-${booking.id}-${fileId}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 0,
        },
      });
      inv = await this.prisma.invoice.create({
        data: {
          bookingId: booking.id,
          invoiceNumber: `INV-${booking.bookingCode.replace(/^PSV-/, '')}`,
          fileId: invoiceFile.id,
          gstBreakup: buildGstBreakup(
            booking.totalPaise,
            booking.gstPaise,
          ) as Prisma.InputJsonValue,
          totalPaise: booking.totalPaise,
        },
      });
    }

    return {
      id: inv.id,
      bookingId: inv.bookingId,
      invoiceNumber: inv.invoiceNumber,
      totalPaise: inv.totalPaise,
      gstBreakup: (inv.gstBreakup ?? {}) as Record<string, unknown>,
      issuedAt: inv.issuedAt.toISOString(),
    };
  }

  async getBookingInvoicePdfData(bookingId: string): Promise<InvoicePdfData | null> {
    const invoice = await this.getBookingInvoice(bookingId);
    if (!invoice) return null;
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        items: true,
        customer: { include: { customerProfile: true } },
      },
    });
    if (!booking) return null;

    return {
      invoiceNumber: invoice.invoiceNumber,
      issuedAt: invoice.issuedAt,
      bookingCode: booking.bookingCode,
      customerName: booking.customer.customerProfile?.fullName || undefined,
      addressText: formatAddressSnapshot(
        (booking.addressSnapshot ?? {}) as Record<string, unknown>,
      ),
      items: booking.items.map((item) => ({
        title: item.titleSnapshot,
        quantity: item.quantity,
        unitPricePaise: item.unitPricePaise,
        lineTotalPaise: item.lineTotalPaise,
      })),
      subtotalPaise: booking.subtotalPaise,
      discountPaise: booking.discountPaise,
      visitingChargePaise: booking.visitingChargePaise,
      extrasPaise: booking.extrasPaise,
      gstPaise: booking.gstPaise,
      totalPaise: booking.totalPaise,
      gstBreakup: buildGstBreakup(booking.totalPaise, booking.gstPaise),
    };
  }

  async listBookingLedgerEntries(bookingId: string): Promise<LedgerEntry[]> {
    const rows = await this.prisma.ledgerEntry.findMany({
      where: { bookingId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      bookingId: r.bookingId,
      payoutId: r.payoutId,
      account: r.account,
      direction: r.direction,
      amountPaise: r.amountPaise,
      entryType: r.entryType,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async runPayout(input: { periodStart: Date; periodEnd: Date }): Promise<PayoutSummary> {
    const paidPayouts = await this.prisma.payout.findMany({
      where: { status: 'paid' },
      select: { periodStart: true, periodEnd: true },
    });

    const bookings = await this.prisma.booking.findMany({
      where: {
        providerId: { not: null },
        status: 'completed',
        createdAt: { gte: input.periodStart, lte: input.periodEnd },
      },
      include: {
        payments: { where: { method: 'cash' } },
      },
    });

    const byProvider = new Map<
      string,
      { grossPaise: number; commissionPaise: number; cashCollectedPaise: number }
    >();

    for (const b of bookings) {
      if (!b.providerId) continue;
      const alreadyPaidPeriod = paidPayouts.some(
        (p) => b.createdAt >= p.periodStart && b.createdAt <= p.periodEnd,
      );
      if (alreadyPaidPeriod) continue;

      const cur = byProvider.get(b.providerId) ?? {
        grossPaise: 0,
        commissionPaise: 0,
        cashCollectedPaise: 0,
      };
      cur.grossPaise += Math.max(0, b.totalPaise - b.gstPaise);
      cur.commissionPaise += b.commissionPaise;
      cur.cashCollectedPaise += b.payments.reduce((s, p) => s + p.amountPaise, 0);
      byProvider.set(b.providerId, cur);
    }

    const providerIds = Array.from(byProvider.keys());
    const [penalties, settlements] = await Promise.all([
      providerIds.length > 0
        ? this.prisma.providerPenalty.findMany({
            where: {
              providerId: { in: providerIds },
              createdAt: { gte: input.periodStart, lte: input.periodEnd },
            },
          })
        : [],
      providerIds.length > 0
        ? this.prisma.cashSettlement.findMany({
            where: { providerId: { in: providerIds } },
          })
        : [],
    ]);

    const draftItems: Array<{
      providerId: string;
      grossPaise: number;
      commissionPaise: number;
      cashDeductedPaise: number;
      penaltiesPaise: number;
      netPaise: number;
    }> = [];
    let totalPaise = 0;

    for (const [providerId, agg] of byProvider.entries()) {
      const penaltiesPaise = penalties
        .filter((p) => p.providerId === providerId)
        .reduce((s, p) => s + p.amountPaise, 0);
      const settled = settlements
        .filter((s) => s.providerId === providerId)
        .reduce((s, p) => s + p.amountPaise, 0);
      const cashDeductedPaise = Math.max(0, agg.cashCollectedPaise - settled);
      const netPaise = agg.grossPaise - agg.commissionPaise - cashDeductedPaise - penaltiesPaise;
      draftItems.push({
        providerId,
        grossPaise: agg.grossPaise,
        commissionPaise: agg.commissionPaise,
        cashDeductedPaise,
        penaltiesPaise,
        netPaise,
      });
      if (netPaise > 0) {
        totalPaise += netPaise;
      }
    }

    const payout = await this.prisma.payout.create({
      data: {
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        status: 'draft',
        totalPaise,
        items: {
          create: draftItems,
        },
      },
      include: { items: true },
    });

    return {
      id: payout.id,
      periodStart: payout.periodStart.toISOString(),
      periodEnd: payout.periodEnd.toISOString(),
      status: payout.status,
      totalPaise: payout.totalPaise,
      bankReference: payout.bankReference,
      paidAt: payout.paidAt ? payout.paidAt.toISOString() : null,
      items: payout.items.map((item) => ({
        id: item.id,
        payoutId: item.payoutId,
        providerId: item.providerId,
        grossPaise: item.grossPaise,
        commissionPaise: item.commissionPaise,
        cashDeductedPaise: item.cashDeductedPaise,
        penaltiesPaise: item.penaltiesPaise,
        netPaise: item.netPaise,
      })),
    };
  }

  async listPayouts(): Promise<PayoutSummary[]> {
    const rows = await this.prisma.payout.findMany({
      include: { items: true },
      orderBy: { periodStart: 'desc' },
    });
    return rows.map((p) => ({
      id: p.id,
      periodStart: p.periodStart.toISOString(),
      periodEnd: p.periodEnd.toISOString(),
      status: p.status,
      totalPaise: p.totalPaise,
      bankReference: p.bankReference,
      paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      items: p.items.map((i) => ({ ...i })),
    }));
  }

  async getPayoutById(payoutId: string): Promise<PayoutSummary | null> {
    const p = await this.prisma.payout.findUnique({
      where: { id: payoutId },
      include: { items: true },
    });
    if (!p) return null;
    return {
      id: p.id,
      periodStart: p.periodStart.toISOString(),
      periodEnd: p.periodEnd.toISOString(),
      status: p.status,
      totalPaise: p.totalPaise,
      bankReference: p.bankReference,
      paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      items: p.items.map((i) => ({ ...i })),
    };
  }

  async markPayoutPaid(input: {
    payoutId: string;
    bankReference: string;
    actorUserId: string;
  }): Promise<PayoutSummary> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.payout.findUnique({
        where: { id: input.payoutId },
        include: { items: true },
      });
      if (!existing) {
        throw new HttpError(404, 'PAYOUT_NOT_FOUND', 'Payout not found');
      }
      if (existing.status === 'paid') {
        throw new HttpError(409, 'PAYOUT_ALREADY_PAID', 'Payout has already been marked paid');
      }

      const paidAt = new Date();
      const saved = await tx.payout.update({
        where: { id: existing.id },
        data: {
          status: 'paid',
          bankReference: input.bankReference,
          approvedBy: input.actorUserId,
          paidAt,
        },
        include: { items: true },
      });

      const providerIds = existing.items.map((i) => i.providerId);
      if (providerIds.length > 0) {
        await tx.payment.updateMany({
          where: {
            providerId: { in: providerIds },
            booking: {
              status: 'completed',
              createdAt: { gte: existing.periodStart, lte: existing.periodEnd },
            },
          },
          data: { status: 'settled' },
        });
      }

      const ledgerData: Array<{
        payoutId: string;
        account: 'cash_held_by_provider' | 'customer_receivable' | 'provider_payable';
        direction: 'debit' | 'credit';
        amountPaise: number;
        entryType: string;
      }> = [];

      for (const item of existing.items) {
        const netPositive = Math.max(0, item.netPaise);
        if (item.cashDeductedPaise > 0) {
          ledgerData.push({
            payoutId: existing.id,
            account: 'cash_held_by_provider',
            direction: 'credit',
            amountPaise: item.cashDeductedPaise,
            entryType: 'payout_settled',
          });
        }
        if (netPositive > 0) {
          ledgerData.push({
            payoutId: existing.id,
            account: 'customer_receivable',
            direction: 'credit',
            amountPaise: netPositive,
            entryType: 'payout_settled',
          });
        }
        if (item.cashDeductedPaise + netPositive > 0) {
          ledgerData.push({
            payoutId: existing.id,
            account: 'provider_payable',
            direction: 'debit',
            amountPaise: item.cashDeductedPaise + netPositive,
            entryType: 'payout_settled',
          });
        }
      }

      if (ledgerData.length > 0) {
        await tx.ledgerEntry.createMany({ data: ledgerData });
      }

      return saved;
    });

    return {
      id: updated.id,
      periodStart: updated.periodStart.toISOString(),
      periodEnd: updated.periodEnd.toISOString(),
      status: updated.status,
      totalPaise: updated.totalPaise,
      bankReference: updated.bankReference,
      paidAt: updated.paidAt ? updated.paidAt.toISOString() : null,
      items: updated.items.map((i) => ({ ...i })),
    };
  }

  async createCashSettlement(input: {
    providerId: string;
    amountPaise: number;
    reference: string;
    recordedBy: string;
  }): Promise<CashSettlement> {
    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId: input.providerId },
    });
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
    }

    const settlement = await this.prisma.$transaction(async (tx) => {
      const created = await tx.cashSettlement.create({
        data: {
          providerId: input.providerId,
          amountPaise: input.amountPaise,
          reference: input.reference,
          recordedBy: input.recordedBy,
        },
      });
      await tx.ledgerEntry.createMany({
        data: [
          {
            account: 'customer_receivable',
            direction: 'debit',
            amountPaise: input.amountPaise,
            entryType: 'cash_settlement',
          },
          {
            account: 'cash_held_by_provider',
            direction: 'credit',
            amountPaise: input.amountPaise,
            entryType: 'cash_settlement',
          },
        ],
      });
      return created;
    });

    return {
      id: settlement.id,
      providerId: settlement.providerId,
      amountPaise: settlement.amountPaise,
      reference: settlement.reference,
      settledAt: settlement.settledAt.toISOString(),
    };
  }

  async createRefund(input: {
    bookingId: string;
    amountPaise: number;
    reason: string;
    processedBy: string;
    method?: 'manual' | 'gateway';
    reference?: string;
  }): Promise<Refund> {
    const booking = await this.prisma.booking.findUnique({ where: { id: input.bookingId } });
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    if (input.amountPaise > booking.totalPaise) {
      throw new HttpError(
        400,
        'REFUND_EXCEEDS_TOTAL',
        `Refund amount ${input.amountPaise} exceeds booking total ${booking.totalPaise}`,
      );
    }

    const providerRes = await this.paymentProvider.refundPayment({
      bookingId: booking.id,
      amountPaise: input.amountPaise,
      reason: input.reason,
    });

    const refund = await this.prisma.$transaction(async (tx) => {
      const created = await tx.refund.create({
        data: {
          bookingId: booking.id,
          amountPaise: input.amountPaise,
          reason: input.reason,
          method: input.method ?? 'manual',
          status: providerRes.status,
          reference: input.reference ?? providerRes.reference,
          processedBy: input.processedBy,
        },
      });

      await tx.ledgerEntry.createMany({
        data: [
          {
            bookingId: booking.id,
            account: 'refunds_payable',
            direction: 'debit',
            amountPaise: input.amountPaise,
            entryType: 'booking_refund',
          },
          {
            bookingId: booking.id,
            account: 'customer_receivable',
            direction: 'credit',
            amountPaise: input.amountPaise,
            entryType: 'booking_refund',
          },
        ],
      });

      return created;
    });

    return {
      id: refund.id,
      bookingId: refund.bookingId,
      amountPaise: refund.amountPaise,
      reason: refund.reason,
      method: refund.method,
      status: refund.status,
      createdAt: refund.createdAt.toISOString(),
    };
  }

  // Step 8 — Ratings, Tiers & Support

  private async refreshProviderStatsPrisma(providerId: string): Promise<void> {
    const [settings, completedJobs, ratingAgg] = await Promise.all([
      this.getSettings(),
      this.prisma.booking.count({ where: { providerId, status: 'completed' } }),
      this.prisma.rating.aggregate({
        where: { providerId, isHidden: false },
        _avg: { providerStars: true },
      }),
    ]);

    const avgRating = Number((ratingAgg._avg.providerStars ?? 0).toFixed(2));
    const tier = computeProviderTier(avgRating, completedJobs, settings);

    await this.prisma.providerStats.upsert({
      where: { providerId },
      update: { avgRating, completedJobs, tier },
      create: { providerId, avgRating, completedJobs, tier },
    });
  }

  async createRating(input: {
    bookingId: string;
    customerId: string;
    body: CreateRatingBody;
  }): Promise<Rating> {
    const booking = await this.prisma.booking.findUnique({ where: { id: input.bookingId } });
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    if (booking.customerId !== input.customerId) {
      throw new HttpError(403, 'FORBIDDEN', 'Only the booking customer can submit a rating');
    }
    if (booking.status !== 'completed' || !booking.providerId) {
      throw new HttpError(409, 'BOOKING_NOT_COMPLETED', 'Booking must be completed before rating');
    }

    try {
      const created = await this.prisma.rating.create({
        data: {
          bookingId: booking.id,
          customerId: input.customerId,
          providerId: booking.providerId,
          serviceStars: input.body.serviceStars,
          providerStars: input.body.providerStars,
          comment: input.body.comment ?? null,
        },
      });
      await this.refreshProviderStatsPrisma(booking.providerId);
      return {
        id: created.id,
        bookingId: created.bookingId,
        customerId: created.customerId,
        providerId: created.providerId,
        serviceStars: created.serviceStars,
        providerStars: created.providerStars,
        comment: created.comment ?? undefined,
        isHidden: created.isHidden,
        createdAt: created.createdAt.toISOString(),
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, 'ALREADY_RATED', 'This booking has already been rated');
      }
      throw error;
    }
  }

  async listRatings(providerId?: string): Promise<Rating[]> {
    const rows = await this.prisma.rating.findMany({
      where: providerId ? { providerId } : undefined,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      bookingId: r.bookingId,
      customerId: r.customerId,
      providerId: r.providerId,
      serviceStars: r.serviceStars,
      providerStars: r.providerStars,
      comment: r.comment ?? undefined,
      isHidden: r.isHidden,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async moderateRating(input: { ratingId: string; isHidden: boolean }): Promise<Rating> {
    const existing = await this.prisma.rating.findUnique({ where: { id: input.ratingId } });
    if (!existing) {
      throw new HttpError(404, 'RATING_NOT_FOUND', 'Rating not found');
    }
    const updated = await this.prisma.rating.update({
      where: { id: existing.id },
      data: { isHidden: input.isHidden },
    });
    await this.refreshProviderStatsPrisma(updated.providerId);
    return {
      id: updated.id,
      bookingId: updated.bookingId,
      customerId: updated.customerId,
      providerId: updated.providerId,
      serviceStars: updated.serviceStars,
      providerStars: updated.providerStars,
      comment: updated.comment ?? undefined,
      isHidden: updated.isHidden,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async recalculateProviderTiers(): Promise<{ updatedCount: number }> {
    const providers = await this.prisma.providerProfile.findMany({ select: { userId: true } });
    for (const p of providers) {
      await this.refreshProviderStatsPrisma(p.userId);
    }
    return { updatedCount: providers.length };
  }

  async listTickets(params?: { userId?: string; status?: TicketStatus }): Promise<Ticket[]> {
    const rows = await this.prisma.ticket.findMany({
      where: {
        ...(params?.userId ? { createdByUserId: params.userId } : {}),
        ...(params?.status ? { status: params.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((t) => ({
      id: t.id,
      bookingId: t.bookingId,
      createdByUserId: t.createdByUserId,
      assignedAdminId: t.assignedAdminId,
      subject: t.subject,
      status: t.status,
      priority: t.priority,
      createdAt: t.createdAt.toISOString(),
    }));
  }

  async createTicket(input: { userId: string; body: CreateTicketBody }): Promise<Ticket> {
    if (input.body.bookingId) {
      const booking = await this.prisma.booking.findUnique({ where: { id: input.body.bookingId } });
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.customerId !== input.userId && booking.providerId !== input.userId) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this booking');
      }
    }

    const created = await this.prisma.ticket.create({
      data: {
        bookingId: input.body.bookingId ?? null,
        createdByUserId: input.userId,
        subject: input.body.subject,
        status: 'open',
        priority: input.body.priority,
        messages: {
          create: {
            senderUserId: input.userId,
            isInternalNote: false,
            body: input.body.message,
            attachmentFileIds: (input.body.attachmentFileIds ?? []) as Prisma.InputJsonValue,
          },
        },
      },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    return {
      id: created.id,
      bookingId: created.bookingId,
      createdByUserId: created.createdByUserId,
      assignedAdminId: created.assignedAdminId,
      subject: created.subject,
      status: created.status,
      priority: created.priority,
      createdAt: created.createdAt.toISOString(),
      messages: created.messages.map((m) => ({
        id: m.id,
        ticketId: m.ticketId,
        senderUserId: m.senderUserId,
        isInternalNote: m.isInternalNote,
        body: m.body,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  }

  async getTicketDetail(input: {
    ticketId: string;
    includeInternalNotes: boolean;
  }): Promise<Ticket | null> {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: input.ticketId },
      include: {
        messages: {
          where: input.includeInternalNotes ? undefined : { isInternalNote: false },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!ticket) return null;

    return {
      id: ticket.id,
      bookingId: ticket.bookingId,
      createdByUserId: ticket.createdByUserId,
      assignedAdminId: ticket.assignedAdminId,
      subject: ticket.subject,
      status: ticket.status,
      priority: ticket.priority,
      createdAt: ticket.createdAt.toISOString(),
      messages: ticket.messages.map((m) => ({
        id: m.id,
        ticketId: m.ticketId,
        senderUserId: m.senderUserId,
        isInternalNote: m.isInternalNote,
        body: m.body,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  }

  async addTicketMessage(input: {
    ticketId: string;
    senderUserId: string;
    body: string;
    isInternalNote: boolean;
  }): Promise<TicketMessage> {
    const ticket = await this.prisma.ticket.findUnique({ where: { id: input.ticketId } });
    if (!ticket) {
      throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
    }
    const msg = await this.prisma.ticketMessage.create({
      data: {
        ticketId: ticket.id,
        senderUserId: input.senderUserId,
        isInternalNote: input.isInternalNote,
        body: input.body,
      },
    });
    return {
      id: msg.id,
      ticketId: msg.ticketId,
      senderUserId: msg.senderUserId,
      isInternalNote: msg.isInternalNote,
      body: msg.body,
      createdAt: msg.createdAt.toISOString(),
    };
  }

  async assignTicket(input: { ticketId: string; adminUserId: string }): Promise<Ticket> {
    const existing = await this.prisma.ticket.findUnique({ where: { id: input.ticketId } });
    if (!existing) {
      throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
    }
    const updated = await this.prisma.ticket.update({
      where: { id: existing.id },
      data: {
        assignedAdminId: input.adminUserId,
        ...(existing.status === 'open' ? { status: 'in_progress' } : {}),
      },
    });
    return {
      id: updated.id,
      bookingId: updated.bookingId,
      createdByUserId: updated.createdByUserId,
      assignedAdminId: updated.assignedAdminId,
      subject: updated.subject,
      status: updated.status,
      priority: updated.priority,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async updateTicketStatus(input: { ticketId: string; status: TicketStatus }): Promise<Ticket> {
    const existing = await this.prisma.ticket.findUnique({ where: { id: input.ticketId } });
    if (!existing) {
      throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
    }
    const updated = await this.prisma.ticket.update({
      where: { id: existing.id },
      data: { status: input.status },
    });
    return {
      id: updated.id,
      bookingId: updated.bookingId,
      createdByUserId: updated.createdByUserId,
      assignedAdminId: updated.assignedAdminId,
      subject: updated.subject,
      status: updated.status,
      priority: updated.priority,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async executeTicketAction(input: {
    ticketId: string;
    actorAdminId: string;
    body: CreateTicketActionBody;
  }): Promise<{ success: boolean; referenceId: string | null }> {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: input.ticketId },
      include: { booking: true },
    });
    if (!ticket) {
      throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
    }

    let referenceId: string | null = null;
    const booking = ticket.booking;

    switch (input.body.actionType) {
      case 'manual_refund': {
        if (!booking) {
          throw new HttpError(
            400,
            'BOOKING_REQUIRED',
            'Ticket must be linked to a booking for refund',
          );
        }
        const refund = await this.createRefund({
          bookingId: booking.id,
          amountPaise: input.body.amountPaise ?? booking.totalPaise,
          reason: input.body.reason ?? `Support ticket ${ticket.id} refund`,
          processedBy: input.actorAdminId,
          method: 'manual',
        });
        referenceId = refund.id;
        break;
      }

      case 'reservice_booking': {
        if (!booking) {
          throw new HttpError(
            400,
            'BOOKING_REQUIRED',
            'Ticket must be linked to a booking for reservice',
          );
        }
        referenceId = booking.id;
        break;
      }

      case 'provider_warning': {
        if (!booking?.providerId) {
          throw new HttpError(
            400,
            'PROVIDER_REQUIRED',
            'Ticket booking has no assigned provider to warn',
          );
        }
        referenceId = booking.providerId;
        await this.createNotification({
          userId: booking.providerId,
          channel: 'in_app',
          title: 'Quality Warning Issued',
          body: input.body.reason ?? 'A quality warning was logged on your recent service booking.',
          data: { ticketId: ticket.id, bookingId: booking.id },
        });
        break;
      }

      case 'provider_suspend': {
        if (!booking?.providerId) {
          throw new HttpError(
            400,
            'PROVIDER_REQUIRED',
            'Ticket booking has no assigned provider to suspend',
          );
        }
        await this.suspendProvider({
          providerId: booking.providerId,
          actorUserId: input.actorAdminId,
          reason: input.body.reason ?? `Suspended via ticket ${ticket.id}`,
        });
        referenceId = booking.providerId;
        break;
      }
    }

    await this.prisma.ticketAction.create({
      data: {
        ticketId: ticket.id,
        actionType: input.body.actionType,
        referenceId,
        actorAdminId: input.actorAdminId,
      },
    });

    return { success: true, referenceId };
  }

  // Step 9–10 — Offers, Reports, Settings, Campaigns & DPDP

  async getDashboardSummary(): Promise<DashboardSummary> {
    const today = new Date().toISOString().slice(0, 10);
    const [todayRows, unassignedJobs, activeProviders, openTickets, openSosAlerts] =
      await Promise.all([
        this.prisma.booking.groupBy({
          by: ['status'],
          where: { slotDate: today },
          _count: { _all: true },
        }),
        this.prisma.booking.count({
          where: { providerId: null, status: { in: ['requested', 'confirmed'] } },
        }),
        this.prisma.providerProfile.count({
          where: { onboardingStatus: 'active', user: { status: 'active' } },
        }),
        this.prisma.ticket.count({
          where: { status: { in: ['open', 'in_progress'] } },
        }),
        this.prisma.sosAlert.count({
          where: { status: { in: ['open', 'acknowledged'] } },
        }),
      ]);

    const todayBookingsByStatus: Record<string, number> = {};
    for (const row of todayRows) {
      todayBookingsByStatus[row.status] = row._count._all;
    }

    return {
      todayBookingsByStatus,
      unassignedJobs,
      activeProviders,
      openTickets,
      openSosAlerts,
    };
  }

  async getBusinessReportSummary(params?: {
    fromDate?: string;
    toDate?: string;
  }): Promise<ReportSummaryRow[]> {
    const conditions: Prisma.Sql[] = [];
    if (params?.fromDate) {
      conditions.push(Prisma.sql`"summary_date" >= ${params.fromDate}`);
    }
    if (params?.toDate) {
      conditions.push(Prisma.sql`"summary_date" <= ${params.toDate}`);
    }
    const whereSql =
      conditions.length > 0 ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty;

    const rows = await this.prisma.$queryRaw<
      Array<{
        summary_date: string;
        area_name: string;
        category_name: string;
        total_bookings: number;
        completed_bookings: number;
        cancelled_bookings: number;
        total_value_paise: number;
        commission_paise: number;
        cash_collected_paise: number;
      }>
    >(Prisma.sql`
      SELECT
        "summary_date",
        "area_name",
        "category_name",
        "total_bookings",
        "completed_bookings",
        "cancelled_bookings",
        "total_value_paise",
        "commission_paise",
        "cash_collected_paise"
      FROM "v_daily_business_summary"
      ${whereSql}
      ORDER BY "summary_date" DESC, "area_name" ASC, "category_name" ASC
    `);

    return rows.map((r) => ({
      summaryDate: r.summary_date,
      areaName: r.area_name,
      categoryName: r.category_name,
      totalBookings: Number(r.total_bookings),
      completedBookings: Number(r.completed_bookings),
      cancelledBookings: Number(r.cancelled_bookings),
      totalValuePaise: Number(r.total_value_paise),
      commissionPaise: Number(r.commission_paise),
      cashCollectedPaise: Number(r.cash_collected_paise),
    }));
  }

  async listOffers(): Promise<Coupon[]> {
    const now = new Date();
    const rows = await this.prisma.coupon.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        expiresAt: { gte: now },
      },
      orderBy: { expiresAt: 'asc' },
    });
    return rows.map((c) => ({
      id: c.id,
      code: c.code,
      discountType: c.discountType,
      value: c.value,
      maxDiscountPaise: c.maxDiscountPaise,
      minOrderPaise: c.minOrderPaise,
      perUserLimit: c.perUserLimit,
      totalLimit: c.totalLimit,
      startsAt: c.startsAt.toISOString(),
      expiresAt: c.expiresAt.toISOString(),
      isActive: c.isActive,
    }));
  }

  async createCoupon(input: CreateCouponBody): Promise<Coupon> {
    const code = input.code.trim().toUpperCase();
    const startsAt = new Date(input.startsAt);
    const expiresAt = new Date(input.expiresAt);
    if (expiresAt <= startsAt) {
      throw new HttpError(400, 'INVALID_COUPON_DATES', 'expiresAt must be after startsAt');
    }

    try {
      const created = await this.prisma.coupon.create({
        data: {
          code,
          discountType: input.discountType,
          value: input.value,
          maxDiscountPaise: input.maxDiscountPaise ?? null,
          minOrderPaise: input.minOrderPaise,
          perUserLimit: input.perUserLimit,
          totalLimit: input.totalLimit,
          startsAt,
          expiresAt,
          isActive: input.isActive,
        },
      });
      return {
        id: created.id,
        code: created.code,
        discountType: created.discountType,
        value: created.value,
        maxDiscountPaise: created.maxDiscountPaise,
        minOrderPaise: created.minOrderPaise,
        perUserLimit: created.perUserLimit,
        totalLimit: created.totalLimit,
        startsAt: created.startsAt.toISOString(),
        expiresAt: created.expiresAt.toISOString(),
        isActive: created.isActive,
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, 'COUPON_CODE_EXISTS', `Coupon code ${code} already exists`);
      }
      throw error;
    }
  }

  async listCoupons(): Promise<Coupon[]> {
    const rows = await this.prisma.coupon.findMany({ orderBy: { code: 'asc' } });
    return rows.map((c) => ({
      id: c.id,
      code: c.code,
      discountType: c.discountType,
      value: c.value,
      maxDiscountPaise: c.maxDiscountPaise,
      minOrderPaise: c.minOrderPaise,
      perUserLimit: c.perUserLimit,
      totalLimit: c.totalLimit,
      startsAt: c.startsAt.toISOString(),
      expiresAt: c.expiresAt.toISOString(),
      isActive: c.isActive,
    }));
  }

  async getSettings(): Promise<PlatformSettings> {
    const rows = await this.prisma.systemSetting.findMany({
      where: { key: { in: Object.values(SETTINGS_KEYS) } },
    });
    return parsePlatformSettings(rows);
  }

  async updateSettings(input: Partial<PlatformSettings>): Promise<PlatformSettings> {
    const updates: Array<{ key: string; value: string }> = [];
    if (input.cancellationFreeWindowMinutes !== undefined) {
      updates.push({
        key: SETTINGS_KEYS.cancellationFreeWindowMinutes,
        value: String(input.cancellationFreeWindowMinutes),
      });
    }
    if (input.defaultCommissionBps !== undefined) {
      updates.push({
        key: SETTINGS_KEYS.defaultCommissionBps,
        value: String(input.defaultCommissionBps),
      });
    }
    if (input.silverMinJobs !== undefined) {
      updates.push({ key: SETTINGS_KEYS.silverMinJobs, value: String(input.silverMinJobs) });
    }
    if (input.silverMinRating !== undefined) {
      updates.push({ key: SETTINGS_KEYS.silverMinRating, value: String(input.silverMinRating) });
    }
    if (input.goldMinJobs !== undefined) {
      updates.push({ key: SETTINGS_KEYS.goldMinJobs, value: String(input.goldMinJobs) });
    }
    if (input.goldMinRating !== undefined) {
      updates.push({ key: SETTINGS_KEYS.goldMinRating, value: String(input.goldMinRating) });
    }

    if (updates.length > 0) {
      await this.prisma.$transaction(
        updates.map((u) =>
          this.prisma.systemSetting.upsert({
            where: { key: u.key },
            update: { value: u.value },
            create: { key: u.key, value: u.value },
          }),
        ),
      );
    }

    return this.getSettings();
  }

  async createConsentRecord(input: {
    userId: string;
    policyType: 'terms' | 'privacy' | 'marketing';
    policyVersion: string;
    ip?: string | null;
  }): Promise<ConsentRecordDto> {
    const created = await this.prisma.consentRecord.create({
      data: {
        userId: input.userId,
        policyType: input.policyType,
        policyVersion: input.policyVersion,
        ip: input.ip ?? null,
      },
    });
    return {
      id: created.id,
      userId: created.userId,
      policyType: created.policyType,
      policyVersion: created.policyVersion,
      acceptedAt: created.acceptedAt.toISOString(),
      ip: created.ip,
    };
  }

  async createDataRequest(input: {
    userId: string;
    requestType: 'export' | 'delete';
  }): Promise<DataRequest> {
    const created = await this.prisma.dataRequest.create({
      data: {
        userId: input.userId,
        requestType: input.requestType,
        status: input.requestType === 'export' ? 'completed' : 'requested',
      },
    });
    return {
      id: created.id,
      userId: created.userId,
      requestType: created.requestType,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listCampaignRecipientUserIds(params: {
    targetRole?: 'customer' | 'provider';
    areaId?: string;
  }): Promise<string[]> {
    const ids = new Set<string>();
    if (!params.targetRole || params.targetRole === 'provider') {
      const providers = await this.prisma.providerProfile.findMany({
        where: {
          onboardingStatus: 'active',
          user: { status: 'active' },
          ...(params.areaId ? { serviceAreas: { some: { areaId: params.areaId } } } : {}),
        },
        select: { userId: true },
      });
      for (const p of providers) {
        ids.add(p.userId);
      }
    }
    if (!params.targetRole || params.targetRole === 'customer') {
      const customers = await this.prisma.user.findMany({
        where: {
          primaryRole: 'customer',
          status: 'active',
          ...(params.areaId ? { addresses: { some: { areaId: params.areaId } } } : {}),
        },
        select: { id: true },
      });
      for (const c of customers) {
        ids.add(c.id);
      }
    }
    return Array.from(ids);
  }
}
