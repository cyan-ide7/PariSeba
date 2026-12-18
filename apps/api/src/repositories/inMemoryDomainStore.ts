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
  PayoutItem,
  PayoutSummary,
  PlatformSettings,
  PrimaryRole,
  ProviderDocStatus,
  ProviderDocType,
  ProviderDocument,
  ProviderEarningsResponse,
  ProviderJobSummary,
  ProviderOnboardingStatus,
  ProviderServiceCatalogItem,
  ProviderServiceOffering,
  ProviderStatusResponse,
  ProviderTier,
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
import { randomUUID } from 'node:crypto';
import { HttpError } from '../middleware/errorHandler.js';
import { sha256Hex, verifySha256Hex } from '../services/crypto.js';
import { decryptSensitive, encryptSensitive, maskUpiId } from '../services/encryption.js';
import { citiesMatch } from '../services/geocoding.js';
import type { InvoicePdfData } from '../services/invoice.js';
import { buildBalancedBookingLedger, ManualPaymentProvider } from '../services/paymentProvider.js';
import type { AuthStore } from './authStore.js';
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
  type CouponCandidate,
} from './slotUtils.js';

interface AreaEntity {
  id: string;
  name: string;
  areaType: 'city' | 'town' | 'village';
  isActive: boolean;
  createdAt: Date;
}

interface PincodeEntity {
  id: string;
  areaId: string;
  pincode: string;
  isActive: boolean;
}

interface ServiceEntity {
  id: string;
  categoryId: string;
  slug: string;
  nameEn: string;
  nameLocal: string | null;
  description: string;
  inclusions: string[];
  exclusions: string[];
  faqs: Array<{ question: string; answer: string }>;
  durationMinutes: number;
  gstRateBps: number;
  visitingChargePaise: number;
  minPricePaise: number | null;
  maxPricePaise: number | null;
  isActive: boolean;
}

interface ProviderServiceOfferingEntity {
  id: string;
  providerId: string;
  serviceId: string;
  customPricePaise: number;
  customDurationMinutes: number | null;
  customNotes: string | null;
  isActive: boolean;
  updatedAt: Date;
}

interface ProviderDocEntity {
  id: string;
  providerId: string;
  docType: ProviderDocType;
  fileId: string;
  maskedNumberEncrypted: string | null;
  status: ProviderDocStatus;
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

interface BookingEntity {
  id: string;
  bookingCode: string;
  customerId: string;
  providerId: string | null;
  areaId: string;
  categoryId: string;
  addressSnapshot: Record<string, unknown>;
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
  startOtpHash: string;
  endOtpHash: string;
  startOtpEncrypted: string | null;
  endOtpEncrypted: string | null;
  preferredProviderId: string | null;
  notes: string | null;
  createdByAdminId: string | null;
  createdAt: Date;
  items: Array<{
    id: string;
    serviceId: string;
    titleSnapshot: string;
    quantity: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }>;
  extras: BookingExtra[];
  statusHistory: Array<{
    fromStatus: BookingStatus | null;
    toStatus: BookingStatus;
    reason: string | null;
    createdAt: Date;
  }>;
}

export class InMemoryDomainStore implements DomainStore {
  private readonly authStore: AuthStore;
  private readonly encryptionSecret: string;

  private readonly areas = new Map<string, AreaEntity>();
  private readonly pincodes = new Map<string, PincodeEntity>();
  private readonly categories = new Map<string, Category>();
  private readonly services = new Map<string, ServiceEntity>();
  private readonly serviceOptions = new Map<string, ServiceOption>();
  private readonly servicePrices = new Map<string, ServicePrice>();
  private readonly rateCardItems = new Map<string, RateCardItem>();
  private readonly banners = new Map<string, Banner>();
  private readonly files = new Map<string, StoredFileRecord>();

  private readonly providerDocs = new Map<string, ProviderDocEntity>();
  private readonly providerBankAccounts = new Map<string, ProviderBankAccountInputEncrypted>();
  private readonly providerAreas = new Map<string, string[]>();
  private readonly providerCategories = new Map<string, string[]>();
  private readonly providerServiceOfferings = new Map<string, ProviderServiceOfferingEntity>();
  private readonly providerOnline = new Map<string, boolean>();
  private readonly deviceTokens = new Map<string, Set<string>>();
  private readonly notifications = new Map<string, { userId: string; item: NotificationItem }>();

  private readonly addresses = new Map<string, Address>();
  private readonly slotRules = new Map<string, SlotRule>();
  private readonly bookings = new Map<string, BookingEntity>();
  private readonly coupons = new Map<string, CouponCandidate & { id: string; code: string }>();
  private readonly couponRedemptions: Array<{
    couponId: string;
    userId: string;
    bookingId: string;
    discountPaise: number;
  }> = [];

  private readonly slotLocks = new Map<string, Promise<void>>();
  private readonly bookingLocks = new Map<string, Promise<void>>();

  private readonly providerLastLocations = new Map<
    string,
    { providerId: string; lat: number; lng: number; recordedAt: Date }
  >();
  private readonly jobOffers = new Map<
    string,
    {
      id: string;
      bookingId: string;
      providerId: string;
      status: 'pending' | 'accepted' | 'declined' | 'expired';
      expiresAt: Date;
      createdAt: Date;
    }
  >();
  private readonly assignments = new Map<
    string,
    {
      id: string;
      bookingId: string;
      providerId: string;
      assignedBy: 'auto' | 'admin';
      assignedAt: Date;
      releasedAt: Date | null;
    }
  >();
  private readonly jobEvents = new Map<
    string,
    {
      id: string;
      bookingId: string;
      providerId: string;
      clientEventId: string;
      eventType: string;
      payload: unknown;
      occurredAt: Date;
      syncedAt: Date;
    }
  >();
  private readonly checklists = new Map<string, Checklist>();
  private readonly checklistResponses: Array<{
    id: string;
    bookingId: string;
    responses: Record<string, boolean>;
    completedAt: Date;
  }> = [];
  private readonly bookingPhotos: Array<{
    id: string;
    bookingId: string;
    stage: 'issue' | 'before' | 'after';
    fileId: string;
    capturedAt: Date;
  }> = [];
  private readonly sosAlerts = new Map<string, SosAlert & { resolvedBy: string | null }>();
  private readonly providerPenalties: Array<{
    id: string;
    providerId: string;
    bookingId: string;
    reason: string;
    amountPaise: number;
    createdAt: Date;
  }> = [];
  private readonly locationPings: Array<{
    id: string;
    bookingId: string;
    providerId: string;
    lat: number;
    lng: number;
    recordedAt: Date;
  }> = [];
  private readonly payments = new Map<string, PaymentRecord>();
  private readonly ledgerEntries: LedgerEntry[] = [];
  private readonly invoices = new Map<string, Invoice>();
  private readonly payouts = new Map<string, PayoutSummary>();
  private readonly paidBookingIds = new Set<string>();
  private readonly cashSettlements = new Map<string, CashSettlement & { recordedBy: string }>();
  private readonly refunds = new Map<
    string,
    Refund & { processedBy: string; reference: string | null }
  >();
  private readonly ratings = new Map<string, Rating>();
  private readonly providerStats = new Map<
    string,
    {
      providerId: string;
      avgRating: number;
      completedJobs: number;
      tier: ProviderTier;
      updatedAt: Date;
    }
  >();
  private readonly tickets = new Map<string, Ticket & { allMessages: TicketMessage[] }>();
  private readonly ticketActions: Array<{
    id: string;
    ticketId: string;
    actionType: string;
    referenceId: string | null;
    actorAdminId: string;
    createdAt: Date;
  }> = [];
  private readonly systemSettings = new Map<string, string>();
  private readonly consentRecords: ConsentRecordDto[] = [];
  private readonly dataRequests = new Map<string, DataRequest>();
  private readonly paymentProvider = new ManualPaymentProvider();

  constructor(deps: { authStore: AuthStore; encryptionSecret: string }) {
    this.authStore = deps.authStore;
    this.encryptionSecret = deps.encryptionSecret;
  }

  private async withBookingLock<T>(bookingId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.bookingLocks.get(bookingId) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chain = previous.then(() => next);
    this.bookingLocks.set(bookingId, chain);

    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.bookingLocks.get(bookingId) === chain) {
        this.bookingLocks.delete(bookingId);
      }
    }
  }

  private async withSlotLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.slotLocks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chain = previous.then(() => next);
    this.slotLocks.set(key, chain);

    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.slotLocks.get(key) === chain) {
        this.slotLocks.delete(key);
      }
    }
  }

  public addCouponForTest(input: CouponCandidate & { code: string }): void {
    const code = input.code.trim().toUpperCase();
    this.coupons.set(code, { ...input, id: randomUUID(), code });
  }

  private decryptMaskedNumber(encrypted: string | null): string | null {
    if (!encrypted) return null;
    try {
      return decryptSensitive(encrypted, this.encryptionSecret);
    } catch {
      return null;
    }
  }

  private decryptAndMaskUpi(encrypted: string | null): string | null {
    if (!encrypted) return null;
    try {
      return maskUpiId(decryptSensitive(encrypted, this.encryptionSecret));
    } catch {
      return null;
    }
  }

  private getAreaPincodes(areaId: string, activeOnly = false): string[] {
    const list: string[] = [];
    for (const p of this.pincodes.values()) {
      if (p.areaId === areaId && (!activeOnly || p.isActive)) {
        list.push(p.pincode);
      }
    }
    return list.sort();
  }

  private mapArea(area: AreaEntity): ServiceArea {
    return {
      id: area.id,
      name: area.name,
      areaType: area.areaType,
      isActive: area.isActive,
      pincodes: this.getAreaPincodes(area.id),
      createdAt: area.createdAt.toISOString(),
    };
  }

  private getAreaPrice(serviceId: string, areaId: string): number | null {
    for (const price of this.servicePrices.values()) {
      if (price.serviceId === serviceId && price.areaId === areaId && price.isActive) {
        return price.basePricePaise;
      }
    }
    return null;
  }

  private async getServiceOfferingStatsMap(
    serviceIds: string[],
    areaId?: string,
  ): Promise<Map<string, { minPartnerPricePaise: number | null; activeProvidersCount: number }>> {
    const result = new Map<
      string,
      { minPartnerPricePaise: number | null; activeProvidersCount: number }
    >();
    if (serviceIds.length === 0) {
      return result;
    }

    const serviceIdSet = new Set(serviceIds);
    const activeProviders = await this.authStore.listProviders('active');
    const eligibleProviderIds = new Set<string>();
    for (const { user } of activeProviders) {
      if (user.status !== 'active') continue;
      if (areaId) {
        const areas = this.providerAreas.get(user.id) ?? [];
        if (!areas.includes(areaId)) continue;
      }
      eligibleProviderIds.add(user.id);
    }

    for (const offering of this.providerServiceOfferings.values()) {
      if (
        !offering.isActive ||
        !serviceIdSet.has(offering.serviceId) ||
        !eligibleProviderIds.has(offering.providerId)
      ) {
        continue;
      }
      const prev = result.get(offering.serviceId);
      if (!prev) {
        result.set(offering.serviceId, {
          minPartnerPricePaise: offering.customPricePaise,
          activeProvidersCount: 1,
        });
      } else {
        result.set(offering.serviceId, {
          minPartnerPricePaise:
            prev.minPartnerPricePaise === null
              ? offering.customPricePaise
              : Math.min(prev.minPartnerPricePaise, offering.customPricePaise),
          activeProvidersCount: prev.activeProvidersCount + 1,
        });
      }
    }

    return result;
  }

  private mapServiceSummary(
    svc: ServiceEntity,
    areaId?: string,
    stats?: { minPartnerPricePaise: number | null; activeProvidersCount: number },
  ): ServiceSummary {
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
      ...(areaId ? { areaPricePaise: this.getAreaPrice(svc.id, areaId) } : {}),
      minPricePaise: svc.minPricePaise,
      maxPricePaise: svc.maxPricePaise,
      minPartnerPricePaise: stats?.minPartnerPricePaise ?? null,
      activeProvidersCount: stats?.activeProvidersCount ?? 0,
      isActive: svc.isActive,
    };
  }

  private mapServiceDetail(
    svc: ServiceEntity,
    areaId?: string,
    stats?: { minPartnerPricePaise: number | null; activeProvidersCount: number },
  ): ServiceDetail {
    const options = Array.from(this.serviceOptions.values()).filter((o) => o.serviceId === svc.id);
    return {
      ...this.mapServiceSummary(svc, areaId, stats),
      inclusions: [...svc.inclusions],
      exclusions: [...svc.exclusions],
      faqs: svc.faqs.map((f) => ({ ...f })),
      options: options.map((o) => ({ ...o })),
    };
  }

  private mapProviderDoc(doc: ProviderDocEntity): ProviderDocument {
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

  // Step 2

  async checkAreaByPincode(pincode: string): Promise<AreaCheckResponse> {
    const match = this.pincodes.get(pincode);
    if (!match || !match.isActive) {
      return { serviceable: false, pincode, area: null };
    }
    const area = this.areas.get(match.areaId);
    if (!area || !area.isActive) {
      return { serviceable: false, pincode, area: null };
    }
    return {
      serviceable: true,
      pincode,
      area: {
        ...this.mapArea(area),
        pincodes: this.getAreaPincodes(area.id, true),
      },
    };
  }

  async checkAreaByCity(city: string): Promise<AreaCheckResponse> {
    const trimmed = city.trim();
    if (!trimmed) {
      return { serviceable: false, pincode: '', area: null };
    }
    for (const area of this.areas.values()) {
      if (area.isActive && citiesMatch(area.name, trimmed)) {
        return {
          serviceable: true,
          pincode: '',
          area: {
            ...this.mapArea(area),
            pincodes: this.getAreaPincodes(area.id, true),
          },
        };
      }
    }
    return { serviceable: false, pincode: '', area: null };
  }

  async listServiceAreas(): Promise<ServiceArea[]> {
    return Array.from(this.areas.values())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((a) => this.mapArea(a));
  }

  async getServiceAreaById(id: string): Promise<ServiceArea | null> {
    const area = this.areas.get(id);
    return area ? this.mapArea(area) : null;
  }

  async createServiceArea(input: CreateServiceAreaBody): Promise<ServiceArea> {
    for (const pincode of input.pincodes ?? []) {
      if (this.pincodes.has(pincode)) {
        throw new HttpError(409, 'PINCODE_ALREADY_EXISTS', `Pincode ${pincode} already exists`);
      }
    }

    const area: AreaEntity = {
      id: randomUUID(),
      name: input.name,
      areaType: input.areaType,
      isActive: input.isActive,
      createdAt: new Date(),
    };
    this.areas.set(area.id, area);

    for (const pincode of input.pincodes ?? []) {
      this.pincodes.set(pincode, {
        id: randomUUID(),
        areaId: area.id,
        pincode,
        isActive: true,
      });
    }

    return this.mapArea(area);
  }

  async updateServiceArea(id: string, input: UpdateServiceAreaBody): Promise<ServiceArea | null> {
    const existing = this.areas.get(id);
    if (!existing) return null;
    const updated: AreaEntity = {
      ...existing,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.areaType !== undefined ? { areaType: input.areaType } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    };
    this.areas.set(id, updated);
    return this.mapArea(updated);
  }

  async addAreaPincode(
    input: CreateAreaPincodeBody,
  ): Promise<{ id: string; areaId: string; pincode: string; isActive: boolean }> {
    if (!this.areas.has(input.areaId)) {
      throw new HttpError(404, 'AREA_NOT_FOUND', 'Service area not found');
    }
    if (this.pincodes.has(input.pincode)) {
      throw new HttpError(409, 'PINCODE_ALREADY_EXISTS', 'Pincode is already assigned');
    }
    const record: PincodeEntity = {
      id: randomUUID(),
      areaId: input.areaId,
      pincode: input.pincode,
      isActive: input.isActive,
    };
    this.pincodes.set(input.pincode, record);
    return { ...record };
  }

  async removeAreaPincode(areaId: string, pincode: string): Promise<boolean> {
    const existing = this.pincodes.get(pincode);
    if (!existing || existing.areaId !== areaId) {
      return false;
    }
    this.pincodes.delete(pincode);
    return true;
  }

  async listCategories(activeOnly = true): Promise<Category[]> {
    return Array.from(this.categories.values())
      .filter((c) => !activeOnly || c.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.nameEn.localeCompare(b.nameEn))
      .map((c) => ({ ...c }));
  }

  async getCategoryById(id: string): Promise<Category | null> {
    const cat = this.categories.get(id);
    return cat ? { ...cat } : null;
  }

  async createCategory(input: CreateCategoryBody): Promise<Category> {
    for (const c of this.categories.values()) {
      if (c.slug === input.slug) {
        throw new HttpError(409, 'CATEGORY_SLUG_EXISTS', 'Category slug already exists');
      }
    }
    const category: Category = {
      id: randomUUID(),
      slug: input.slug,
      nameEn: input.nameEn,
      nameLocal: input.nameLocal ?? null,
      iconFileId: input.iconFileId ?? null,
      commissionBps: input.commissionBps,
      isActive: input.isActive,
      sortOrder: input.sortOrder,
    };
    this.categories.set(category.id, category);
    return { ...category };
  }

  async updateCategory(id: string, input: Partial<CreateCategoryBody>): Promise<Category | null> {
    const existing = this.categories.get(id);
    if (!existing) return null;
    if (input.slug !== undefined) {
      for (const c of this.categories.values()) {
        if (c.id !== id && c.slug === input.slug) {
          throw new HttpError(409, 'CATEGORY_SLUG_EXISTS', 'Category slug already exists');
        }
      }
    }
    const updated: Category = {
      ...existing,
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
      ...(input.nameLocal !== undefined ? { nameLocal: input.nameLocal } : {}),
      ...(input.iconFileId !== undefined ? { iconFileId: input.iconFileId } : {}),
      ...(input.commissionBps !== undefined ? { commissionBps: input.commissionBps } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    };
    this.categories.set(id, updated);
    return { ...updated };
  }

  async listServices(params: {
    categoryId?: string;
    areaId?: string;
    activeOnly?: boolean;
  }): Promise<ServiceSummary[]> {
    const filtered = Array.from(this.services.values())
      .filter((s) => (params.activeOnly !== false ? s.isActive : true))
      .filter((s) => (!params.categoryId ? true : s.categoryId === params.categoryId))
      .sort((a, b) => a.nameEn.localeCompare(b.nameEn));
    const statsMap = await this.getServiceOfferingStatsMap(
      filtered.map((s) => s.id),
      params.areaId,
    );
    return filtered.map((s) => this.mapServiceSummary(s, params.areaId, statsMap.get(s.id)));
  }

  async getServiceDetail(id: string, areaId?: string): Promise<ServiceDetail | null> {
    const svc = this.services.get(id);
    if (!svc) return null;
    const statsMap = await this.getServiceOfferingStatsMap([svc.id], areaId);
    return this.mapServiceDetail(svc, areaId, statsMap.get(svc.id));
  }

  async searchServices(q: string, areaId?: string): Promise<ServiceSummary[]> {
    const term = q.trim().toLowerCase();
    const filtered = Array.from(this.services.values())
      .filter((s) => s.isActive)
      .filter((s) => {
        const haystack = [s.nameEn, s.nameLocal ?? '', s.description, s.slug]
          .join(' ')
          .toLowerCase();
        return haystack.includes(term);
      })
      .sort((a, b) => a.nameEn.localeCompare(b.nameEn));
    const statsMap = await this.getServiceOfferingStatsMap(
      filtered.map((s) => s.id),
      areaId,
    );
    return filtered.map((s) => this.mapServiceSummary(s, areaId, statsMap.get(s.id)));
  }

  async createService(input: CreateServiceBody): Promise<ServiceDetail> {
    if (!this.categories.has(input.categoryId)) {
      throw new HttpError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }
    for (const s of this.services.values()) {
      if (s.slug === input.slug) {
        throw new HttpError(409, 'SERVICE_SLUG_EXISTS', 'Service slug already exists');
      }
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
    const svc: ServiceEntity = {
      id: randomUUID(),
      categoryId: input.categoryId,
      slug: input.slug,
      nameEn: input.nameEn,
      nameLocal: input.nameLocal ?? null,
      description: input.description,
      inclusions: [...input.inclusions],
      exclusions: [...input.exclusions],
      faqs: input.faqs.map((f) => ({ ...f })),
      durationMinutes: input.durationMinutes,
      gstRateBps: input.gstRateBps,
      visitingChargePaise: input.visitingChargePaise,
      minPricePaise,
      maxPricePaise,
      isActive: input.isActive,
    };
    this.services.set(svc.id, svc);
    return this.mapServiceDetail(svc);
  }

  async updateService(id: string, input: UpdateServiceBody): Promise<ServiceDetail | null> {
    const existing = this.services.get(id);
    if (!existing) return null;
    if (input.slug !== undefined) {
      for (const s of this.services.values()) {
        if (s.id !== id && s.slug === input.slug) {
          throw new HttpError(409, 'SERVICE_SLUG_EXISTS', 'Service slug already exists');
        }
      }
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
    const updated: ServiceEntity = {
      ...existing,
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
      ...(input.nameLocal !== undefined ? { nameLocal: input.nameLocal } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.inclusions !== undefined ? { inclusions: [...input.inclusions] } : {}),
      ...(input.exclusions !== undefined ? { exclusions: [...input.exclusions] } : {}),
      ...(input.faqs !== undefined ? { faqs: input.faqs.map((f) => ({ ...f })) } : {}),
      ...(input.durationMinutes !== undefined ? { durationMinutes: input.durationMinutes } : {}),
      ...(input.gstRateBps !== undefined ? { gstRateBps: input.gstRateBps } : {}),
      ...(input.visitingChargePaise !== undefined
        ? { visitingChargePaise: input.visitingChargePaise }
        : {}),
      minPricePaise: nextMinPrice,
      maxPricePaise: nextMaxPrice,
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    };
    this.services.set(id, updated);
    const statsMap = await this.getServiceOfferingStatsMap([id]);
    return this.mapServiceDetail(updated, undefined, statsMap.get(id));
  }

  async createServiceOption(
    serviceId: string,
    input: CreateServiceOptionBody,
  ): Promise<ServiceOption> {
    if (!this.services.has(serviceId)) {
      throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found');
    }
    const opt: ServiceOption = {
      id: randomUUID(),
      serviceId,
      name: input.name,
      optionType: input.optionType,
      priceDeltaPaise: input.priceDeltaPaise,
      durationDeltaMinutes: input.durationDeltaMinutes,
    };
    this.serviceOptions.set(opt.id, opt);
    return { ...opt };
  }

  async upsertServicePrice(input: UpsertServicePriceBody): Promise<ServicePrice> {
    if (!this.services.has(input.serviceId)) {
      throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found');
    }
    if (!this.areas.has(input.areaId)) {
      throw new HttpError(404, 'AREA_NOT_FOUND', 'Service area not found');
    }
    const key = `${input.serviceId}:${input.areaId}`;
    const existing = this.servicePrices.get(key);
    const saved: ServicePrice = {
      id: existing?.id ?? randomUUID(),
      serviceId: input.serviceId,
      areaId: input.areaId,
      basePricePaise: input.basePricePaise,
      isActive: input.isActive,
    };
    this.servicePrices.set(key, saved);
    return { ...saved };
  }

  async listRateCardItems(categoryId?: string, activeOnly = true): Promise<RateCardItem[]> {
    return Array.from(this.rateCardItems.values())
      .filter((r) => (!activeOnly || r.isActive) && (!categoryId || r.categoryId === categoryId))
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((r) => ({ ...r }));
  }

  async createRateCardItem(input: CreateRateCardItemBody): Promise<RateCardItem> {
    if (!this.categories.has(input.categoryId)) {
      throw new HttpError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }
    const item: RateCardItem = {
      id: randomUUID(),
      categoryId: input.categoryId,
      title: input.title,
      unit: input.unit,
      pricePaise: input.pricePaise,
      isActive: input.isActive,
    };
    this.rateCardItems.set(item.id, item);
    return { ...item };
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
    const activeProviders = await this.authStore.listProviders('active');
    const slotStartMin = params.slotStart ? parseTimeToMinutes(params.slotStart) : null;
    const requestedServiceIds = params.serviceIds ? Array.from(new Set(params.serviceIds)) : [];
    const fallbackAreaPrices = new Map<string, number>();
    const defaultDurations = new Map<string, number>();
    for (const sid of requestedServiceIds) {
      const areaPrice = this.getAreaPrice(sid, params.areaId);
      if (areaPrice !== null) {
        fallbackAreaPrices.set(sid, areaPrice);
      }
      const svc = this.services.get(sid);
      if (svc) {
        defaultDurations.set(sid, svc.durationMinutes);
      }
    }

    const results: AvailableProviderSummary[] = [];

    for (const { user, profile } of activeProviders) {
      if (user.status !== 'active') continue;
      const areaIds = this.providerAreas.get(user.id) ?? [];
      const categoryIds = this.providerCategories.get(user.id) ?? [];
      if (!areaIds.includes(params.areaId) || !categoryIds.includes(params.categoryId)) {
        continue;
      }

      if (params.slotDate && slotStartMin !== null) {
        const hasClash = Array.from(this.bookings.values()).some((b) => {
          if (
            b.providerId !== user.id ||
            b.slotDate !== params.slotDate ||
            b.status === 'cancelled' ||
            b.status === 'completed'
          ) {
            return false;
          }
          const bStart = parseTimeToMinutes(b.slotStart);
          const bEnd = parseTimeToMinutes(b.slotEnd);
          return bStart <= slotStartMin && slotStartMin < bEnd;
        });
        if (hasClash) continue;
      }

      const providerOfferings =
        requestedServiceIds.length > 0
          ? Array.from(this.providerServiceOfferings.values()).filter(
              (o) => o.providerId === user.id && requestedServiceIds.includes(o.serviceId),
            )
          : [];
      const offeringSummary = computeProviderOfferingsSummary({
        requestedServiceIds,
        providerOfferings,
        fallbackAreaPrices,
        defaultDurations,
      });
      if (offeringSummary.excluded) {
        continue;
      }

      const stats = this.providerStats.get(user.id);
      const completedJobs = stats?.completedJobs ?? 0;
      const reliabilityPercent = this.computeProviderReliability(user.id, completedJobs);
      const firstAreaId = areaIds[0];
      const originAreaName = firstAreaId ? (this.areas.get(firstAreaId)?.name ?? null) : null;
      const loc = this.providerLastLocations.get(user.id);
      const distanceKm =
        loc && params.lat !== undefined && params.lng !== undefined
          ? haversineKm(loc.lat, loc.lng, params.lat, params.lng)
          : null;

      results.push({
        providerId: user.id,
        fullName: profile.fullName,
        tier: stats?.tier ?? 'bronze',
        avgRating: stats?.avgRating ?? 0,
        completedJobs,
        reliabilityPercent,
        originAreaName,
        distanceKm,
        isOnline: this.providerOnline.get(user.id) ?? false,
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
    return Array.from(this.banners.values())
      .filter((b) => !activeOnly || b.isActive)
      .filter((b) => (!areaId ? true : b.areaId === null || b.areaId === areaId))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title))
      .map((b) => ({ ...b }));
  }

  async createBanner(input: CreateBannerBody): Promise<Banner> {
    const banner: Banner = {
      id: randomUUID(),
      title: input.title,
      imageFileId: input.imageFileId ?? null,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      areaId: input.areaId ?? null,
      isActive: input.isActive,
      sortOrder: input.sortOrder,
    };
    this.banners.set(banner.id, banner);
    return { ...banner };
  }

  async createFileRecord(input: {
    id: string;
    ownerUserId: string;
    visibility: FileVisibility;
    storageKey: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<StoredFileRecord> {
    const record: StoredFileRecord = {
      ...input,
      createdAt: new Date(),
    };
    this.files.set(record.id, record);
    return { ...record };
  }

  async findFileById(id: string): Promise<StoredFileRecord | null> {
    const record = this.files.get(id);
    return record ? { ...record } : null;
  }

  // Step 3

  async getProviderStatus(providerId: string): Promise<ProviderStatusResponse | null> {
    const profile = await this.authStore.getProviderProfile(providerId);
    if (!profile) {
      return null;
    }

    const docs = Array.from(this.providerDocs.values())
      .filter((d) => d.providerId === providerId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((d) => this.mapProviderDoc(d));

    const bank = this.providerBankAccounts.get(providerId);

    return {
      providerId: profile.userId,
      fullName: profile.fullName,
      onboardingStatus: profile.onboardingStatus,
      isOnline: this.providerOnline.get(providerId) ?? false,
      documents: docs,
      bankAccount: bank
        ? {
            accountHolder: bank.accountHolder,
            accountLast4: bank.accountLast4,
            ifsc: bank.ifsc,
            upiIdMasked: this.decryptAndMaskUpi(bank.upiIdEncrypted),
          }
        : null,
      areaIds: [...(this.providerAreas.get(providerId) ?? [])],
      categoryIds: [...(this.providerCategories.get(providerId) ?? [])],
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

    for (const areaId of uniqueAreaIds) {
      if (!this.areas.has(areaId)) {
        throw new HttpError(400, 'INVALID_AREA_IDS', 'One or more service area IDs do not exist');
      }
    }
    for (const catId of uniqueCategoryIds) {
      if (!this.categories.has(catId)) {
        throw new HttpError(400, 'INVALID_CATEGORY_IDS', 'One or more category IDs do not exist');
      }
    }

    this.providerAreas.set(providerId, uniqueAreaIds);
    this.providerCategories.set(providerId, uniqueCategoryIds);
    if (input.bankAccount) {
      this.providerBankAccounts.set(providerId, { ...input.bankAccount });
    }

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
    let existing: ProviderDocEntity | undefined;
    for (const doc of this.providerDocs.values()) {
      if (doc.providerId === input.providerId && doc.docType === input.docType) {
        existing = doc;
        break;
      }
    }

    const saved: ProviderDocEntity = existing
      ? {
          ...existing,
          fileId: input.fileId,
          maskedNumberEncrypted: input.maskedNumberEncrypted,
          status: 'pending',
          rejectionReason: null,
          reviewedBy: null,
          reviewedAt: null,
        }
      : {
          id: randomUUID(),
          providerId: input.providerId,
          docType: input.docType,
          fileId: input.fileId,
          maskedNumberEncrypted: input.maskedNumberEncrypted,
          status: 'pending',
          rejectionReason: null,
          reviewedBy: null,
          reviewedAt: null,
          createdAt: new Date(),
        };

    this.providerDocs.set(saved.id, saved);
    return this.mapProviderDoc(saved);
  }

  async submitProviderKyc(providerId: string): Promise<ProviderStatusResponse> {
    const profile = await this.authStore.getProviderProfile(providerId);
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

    const areas = this.providerAreas.get(providerId) ?? [];
    const cats = this.providerCategories.get(providerId) ?? [];
    if (areas.length === 0 || cats.length === 0) {
      throw new HttpError(
        400,
        'PREFERENCES_REQUIRED',
        'Select at least one service area and category before submitting KYC',
      );
    }

    const docs = Array.from(this.providerDocs.values()).filter((d) => d.providerId === providerId);
    if (docs.length === 0) {
      throw new HttpError(
        400,
        'DOCUMENTS_REQUIRED',
        'Upload at least one KYC document before submitting',
      );
    }

    await this.authStore.updateProviderOnboardingStatus(providerId, 'submitted', new Date());
    const status = await this.getProviderStatus(providerId);
    if (!status) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }
    return status;
  }

  private mapProviderServiceOffering(
    entity: ProviderServiceOfferingEntity,
  ): ProviderServiceOffering {
    return {
      id: entity.id,
      providerId: entity.providerId,
      serviceId: entity.serviceId,
      customPricePaise: entity.customPricePaise,
      customDurationMinutes: entity.customDurationMinutes,
      customNotes: entity.customNotes,
      isActive: entity.isActive,
      updatedAt: entity.updatedAt.toISOString(),
    };
  }

  async listProviderServiceOfferings(providerId: string): Promise<ProviderServiceCatalogItem[]> {
    const profile = await this.authStore.getProviderProfile(providerId);
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }

    const enabledCategoryIds = new Set(this.providerCategories.get(providerId) ?? []);
    if (enabledCategoryIds.size === 0) {
      return [];
    }

    return Array.from(this.services.values())
      .filter((svc) => svc.isActive && enabledCategoryIds.has(svc.categoryId))
      .sort((a, b) => a.nameEn.localeCompare(b.nameEn))
      .map((svc) => {
        const category = this.categories.get(svc.categoryId);
        const existing = this.providerServiceOfferings.get(`${providerId}:${svc.id}`);
        return {
          serviceId: svc.id,
          categoryId: svc.categoryId,
          ...(category ? { categoryName: category.nameEn } : {}),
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
    const profile = await this.authStore.getProviderProfile(providerId);
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }

    const enabledCategoryIds = new Set(this.providerCategories.get(providerId) ?? []);

    for (const item of offerings) {
      const svc = this.services.get(item.serviceId);
      if (!svc || !svc.isActive) {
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

    const now = new Date();
    for (const item of offerings) {
      const key = `${providerId}:${item.serviceId}`;
      const existing = this.providerServiceOfferings.get(key);
      const saved: ProviderServiceOfferingEntity = {
        id: existing?.id ?? randomUUID(),
        providerId,
        serviceId: item.serviceId,
        customPricePaise: item.customPricePaise,
        customDurationMinutes: item.customDurationMinutes ?? null,
        customNotes: item.customNotes ?? null,
        isActive: item.isActive,
        updatedAt: now,
      };
      this.providerServiceOfferings.set(key, saved);
    }

    return this.listProviderServiceOfferings(providerId);
  }

  async listAdminProviders(status?: ProviderOnboardingStatus): Promise<AdminProviderSummary[]> {
    const rows = await this.authStore.listProviders(status);
    return rows.map(({ user, profile }) => {
      const documentsCount = Array.from(this.providerDocs.values()).filter(
        (d) => d.providerId === user.id,
      ).length;
      const stats = this.providerStats.get(user.id);
      return {
        userId: user.id,
        phone: user.phone,
        fullName: profile.fullName,
        onboardingStatus: profile.onboardingStatus,
        documentsCount,
        tier: stats?.tier ?? 'bronze',
        avgRating: stats?.avgRating ?? 0,
        completedJobs: stats?.completedJobs ?? 0,
        createdAt: user.createdAt.toISOString(),
      };
    });
  }

  async reviewProviderDocument(input: {
    providerId: string;
    docId: string;
    decision: 'approved' | 'rejected';
    rejectionReason?: string | null;
    reviewerUserId: string;
  }): Promise<ProviderDocument> {
    const doc = this.providerDocs.get(input.docId);
    if (!doc || doc.providerId !== input.providerId) {
      throw new HttpError(404, 'DOCUMENT_NOT_FOUND', 'Provider document not found');
    }
    const profile = await this.authStore.getProviderProfile(input.providerId);
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }

    const updated: ProviderDocEntity = {
      ...doc,
      status: input.decision,
      rejectionReason: input.decision === 'rejected' ? (input.rejectionReason ?? null) : null,
      reviewedBy: input.reviewerUserId,
      reviewedAt: new Date(),
    };
    this.providerDocs.set(updated.id, updated);

    const allDocs = Array.from(this.providerDocs.values()).filter(
      (d) => d.providerId === input.providerId,
    );
    let nextStatus = profile.onboardingStatus;
    if (input.decision === 'rejected') {
      nextStatus = 'rejected';
    } else if (allDocs.length > 0 && allDocs.every((d) => d.status === 'approved')) {
      nextStatus = 'approved';
    } else if (profile.onboardingStatus === 'submitted') {
      nextStatus = 'under_review';
    }

    if (nextStatus !== profile.onboardingStatus) {
      await this.authStore.updateProviderOnboardingStatus(input.providerId, nextStatus);
    }

    return this.mapProviderDoc(updated);
  }

  async activateProvider(input: {
    providerId: string;
    actorUserId: string;
    reason?: string;
  }): Promise<ProviderStatusResponse> {
    const profile = await this.authStore.getProviderProfile(input.providerId);
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }

    const docs = Array.from(this.providerDocs.values()).filter(
      (d) => d.providerId === input.providerId,
    );
    const hasApprovedDoc = docs.some((d) => d.status === 'approved');
    const hasUnapprovedDoc = docs.some((d) => d.status !== 'approved');
    if (!hasApprovedDoc || hasUnapprovedDoc) {
      throw new HttpError(
        400,
        'KYC_INCOMPLETE',
        'All uploaded KYC documents must be approved before activation',
      );
    }

    await this.authStore.updateProviderOnboardingStatus(input.providerId, 'active');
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
    const profile = await this.authStore.getProviderProfile(input.providerId);
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }
    await this.authStore.updateProviderOnboardingStatus(input.providerId, 'suspended');
    this.providerOnline.set(input.providerId, false);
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
    const existing = this.deviceTokens.get(input.userId) ?? new Set<string>();
    existing.add(input.fcmToken);
    this.deviceTokens.set(input.userId, existing);
  }

  async listUserDeviceTokens(userId: string): Promise<string[]> {
    return Array.from(this.deviceTokens.get(userId) ?? []);
  }

  async createNotification(input: {
    userId: string;
    channel: 'push' | 'in_app';
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }): Promise<NotificationItem> {
    const item: NotificationItem = {
      id: randomUUID(),
      channel: input.channel,
      title: input.title,
      body: input.body,
      data: input.data ?? {},
      readAt: null,
      createdAt: new Date().toISOString(),
    };
    this.notifications.set(item.id, { userId: input.userId, item });
    return { ...item };
  }

  async listNotifications(userId: string): Promise<NotificationItem[]> {
    return Array.from(this.notifications.values())
      .filter((entry) => entry.userId === userId)
      .map((entry) => ({ ...entry.item }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async markNotificationRead(
    userId: string,
    notificationId: string,
  ): Promise<NotificationItem | null> {
    const entry = this.notifications.get(notificationId);
    if (!entry || entry.userId !== userId) {
      return null;
    }
    const updated: NotificationItem = {
      ...entry.item,
      readAt: entry.item.readAt ?? new Date().toISOString(),
    };
    this.notifications.set(notificationId, { userId, item: updated });
    return { ...updated };
  }

  // Step 4

  async listAddresses(customerId: string): Promise<Address[]> {
    return Array.from(this.addresses.values())
      .filter((a) => a.customerId === customerId)
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
      .map((a) => ({ ...a }));
  }

  async getAddressById(id: string): Promise<Address | null> {
    const addr = this.addresses.get(id);
    return addr ? { ...addr } : null;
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

    if (input.isDefault) {
      for (const [id, addr] of this.addresses.entries()) {
        if (addr.customerId === customerId && addr.isDefault) {
          this.addresses.set(id, { ...addr, isDefault: false });
        }
      }
    }

    const address: Address = {
      id: randomUUID(),
      customerId,
      label: input.label,
      areaId: area.id,
      pincode: input.pincode,
      houseNo: input.houseNo,
      landmark: input.landmark ?? null,
      street: input.street,
      lat: input.lat,
      lng: input.lng,
      isDefault: input.isDefault,
    };
    this.addresses.set(address.id, address);
    return { ...address };
  }

  async updateAddress(
    customerId: string,
    id: string,
    input: Partial<CreateAddressBody>,
  ): Promise<Address | null> {
    const existing = this.addresses.get(id);
    if (!existing || existing.customerId !== customerId) {
      return null;
    }

    let nextAreaId = existing.areaId;
    if (input.pincode !== undefined && input.pincode !== existing.pincode) {
      const area = await this.resolveServiceableArea(input.pincode, input.city);
      nextAreaId = area.id;
    }

    if (input.isDefault) {
      for (const [addrId, addr] of this.addresses.entries()) {
        if (addr.customerId === customerId && addr.isDefault) {
          this.addresses.set(addrId, { ...addr, isDefault: false });
        }
      }
    }

    const updated: Address = {
      ...existing,
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(input.pincode !== undefined ? { pincode: input.pincode, areaId: nextAreaId } : {}),
      ...(input.houseNo !== undefined ? { houseNo: input.houseNo } : {}),
      ...(input.landmark !== undefined ? { landmark: input.landmark } : {}),
      ...(input.street !== undefined ? { street: input.street } : {}),
      ...(input.lat !== undefined ? { lat: input.lat } : {}),
      ...(input.lng !== undefined ? { lng: input.lng } : {}),
      ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
    };
    this.addresses.set(id, updated);
    return { ...updated };
  }

  async deleteAddress(customerId: string, id: string): Promise<boolean> {
    const existing = this.addresses.get(id);
    if (!existing || existing.customerId !== customerId) {
      return false;
    }
    this.addresses.delete(id);
    return true;
  }

  async listSlotRules(): Promise<SlotRule[]> {
    return Array.from(this.slotRules.values())
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
      .map((r) => ({ ...r }));
  }

  async createSlotRule(input: CreateSlotRuleBody): Promise<SlotRule> {
    if (parseTimeToMinutes(input.startTime) >= parseTimeToMinutes(input.endTime)) {
      throw new HttpError(400, 'INVALID_SLOT_RANGE', 'startTime must be before endTime');
    }
    if (!this.areas.has(input.areaId)) {
      throw new HttpError(404, 'AREA_NOT_FOUND', 'Service area not found');
    }
    if (!this.categories.has(input.categoryId)) {
      throw new HttpError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }

    const rule: SlotRule = {
      id: randomUUID(),
      areaId: input.areaId,
      categoryId: input.categoryId,
      dayOfWeek: input.dayOfWeek,
      startTime: input.startTime,
      endTime: input.endTime,
      slotMinutes: input.slotMinutes,
      capacity: input.capacity,
      isActive: input.isActive,
    };
    this.slotRules.set(rule.id, rule);
    return { ...rule };
  }

  async listAvailableSlots(
    areaId: string,
    categoryId: string,
    date: string,
  ): Promise<AvailableSlot[]> {
    const dayOfWeek = getDayOfWeekFromDate(date);
    const rules = Array.from(this.slotRules.values()).filter(
      (r) =>
        r.areaId === areaId &&
        r.categoryId === categoryId &&
        r.dayOfWeek === dayOfWeek &&
        r.isActive,
    );
    if (rules.length === 0) {
      return [];
    }

    const slotCounts = new Map<string, number>();
    for (const b of this.bookings.values()) {
      if (
        b.areaId === areaId &&
        b.categoryId === categoryId &&
        b.slotDate === date &&
        b.status !== 'cancelled'
      ) {
        const key = `${b.slotStart}-${b.slotEnd}`;
        slotCounts.set(key, (slotCounts.get(key) ?? 0) + 1);
      }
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

  private mapBookingSummary(b: BookingEntity): BookingSummary {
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

  private decryptOtp(encrypted: string | null): string | null {
    if (!encrypted) return null;
    try {
      return decryptSensitive(encrypted, this.encryptionSecret);
    } catch {
      return null;
    }
  }

  private getVisibleOtpsForBooking(
    b: BookingEntity,
    viewerRole?: PrimaryRole,
  ): { startOtp?: string | null; endOtp?: string | null } | undefined {
    if (viewerRole !== 'customer') {
      return undefined;
    }
    const startOtp =
      b.status === 'on_the_way' || b.status === 'arrived'
        ? this.decryptOtp(b.startOtpEncrypted)
        : null;
    const endOtp = b.status === 'in_progress' ? this.decryptOtp(b.endOtpEncrypted) : null;
    return { startOtp, endOtp };
  }

  private computeProviderReliability(providerId: string, completedJobs: number): number {
    const penaltyCount = this.providerPenalties.filter((p) => p.providerId === providerId).length;
    const declinedCount = Array.from(this.jobOffers.values()).filter(
      (o) => o.providerId === providerId && o.status === 'declined',
    ).length;
    return computeReliabilityPercent({ completedJobs, penaltyCount, declinedCount });
  }

  private mapBookingDetail(
    b: BookingEntity,
    otps?: { startOtp?: string | null; endOtp?: string | null },
  ): BookingDetail {
    return {
      ...this.mapBookingSummary(b),
      addressSnapshot: { ...b.addressSnapshot },
      notes: b.notes,
      ...(otps?.startOtp !== undefined ? { startOtp: otps.startOtp } : {}),
      ...(otps?.endOtp !== undefined ? { endOtp: otps.endOtp } : {}),
      items: b.items.map((item) => ({ ...item })),
      extras: b.extras.map((ex) => ({ ...ex })),
      statusHistory: b.statusHistory.map((h) => ({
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
    const address = this.addresses.get(body.addressId);
    if (!address || address.customerId !== input.customerId) {
      throw new HttpError(404, 'ADDRESS_NOT_FOUND', 'Address not found for customer');
    }

    const dayOfWeek = getDayOfWeekFromDate(body.slotDate);
    const lockKey = `${address.areaId}:${body.categoryId}:${body.slotDate}:${body.slotStart}`;

    return this.withSlotLock(lockKey, async () => {
      const category = this.categories.get(body.categoryId);
      if (!category || !category.isActive) {
        throw new HttpError(404, 'CATEGORY_NOT_FOUND', 'Category not found or inactive');
      }

      const matchingRules = Array.from(this.slotRules.values()).filter(
        (rule) =>
          rule.areaId === address.areaId &&
          rule.categoryId === body.categoryId &&
          rule.dayOfWeek === dayOfWeek &&
          rule.isActive &&
          doesSlotMatchRule(rule, body.slotStart, body.slotEnd),
      );
      if (matchingRules.length === 0) {
        throw new HttpError(400, 'SLOT_UNAVAILABLE', 'Selected slot is not available');
      }

      const totalCapacity = matchingRules.reduce((sum, r) => sum + r.capacity, 0);
      let existingCount = 0;
      for (const b of this.bookings.values()) {
        if (
          b.areaId === address.areaId &&
          b.categoryId === body.categoryId &&
          b.slotDate === body.slotDate &&
          b.slotStart === body.slotStart &&
          b.status !== 'cancelled'
        ) {
          existingCount += 1;
        }
      }
      if (existingCount >= totalCapacity) {
        throw new HttpError(409, 'SLOT_FULL', 'Selected time slot has reached capacity');
      }

      let subtotalPaise = 0;
      let maxVisitingChargePaise = 0;
      const computedItems: Array<{
        id: string;
        serviceId: string;
        titleSnapshot: string;
        quantity: number;
        unitPricePaise: number;
        lineTotalPaise: number;
        gstRateBps: number;
      }> = [];

      for (const itemInput of body.items) {
        const svc = this.services.get(itemInput.serviceId);
        if (!svc || !svc.isActive || svc.categoryId !== body.categoryId) {
          throw new HttpError(
            400,
            'INVALID_SERVICE',
            `Service ${itemInput.serviceId} is unavailable for this category`,
          );
        }

        let basePricePaise: number | null = null;
        if (body.preferredProviderId) {
          const prefOffering = this.providerServiceOfferings.get(
            `${body.preferredProviderId}:${svc.id}`,
          );
          if (prefOffering && prefOffering.isActive) {
            basePricePaise = prefOffering.customPricePaise;
          }
        }
        if (basePricePaise === null) {
          basePricePaise = this.getAreaPrice(svc.id, address.areaId);
        }
        if (basePricePaise === null) {
          const statsMap = await this.getServiceOfferingStatsMap([svc.id], address.areaId);
          basePricePaise = statsMap.get(svc.id)?.minPartnerPricePaise ?? null;
        }
        if (basePricePaise === null) {
          throw new HttpError(
            400,
            'SERVICE_NOT_PRICED_FOR_AREA',
            `Service ${svc.nameEn} is not priced in this service area`,
          );
        }

        const selectedOptions = itemInput.optionIds.map((optId) => {
          const opt = this.serviceOptions.get(optId);
          if (!opt || opt.serviceId !== svc.id) {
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
          id: randomUUID(),
          serviceId: svc.id,
          titleSnapshot: svc.nameEn,
          quantity: itemInput.quantity,
          unitPricePaise,
          lineTotalPaise,
          gstRateBps: svc.gstRateBps,
        });
      }

      let discountPaise = 0;
      let appliedCouponId: string | null = null;
      if (body.couponCode) {
        const coupon = this.coupons.get(body.couponCode.trim().toUpperCase());
        if (!coupon) {
          throw new HttpError(400, 'COUPON_INVALID', 'Invalid coupon code');
        }
        const totalRedemptions = this.couponRedemptions.filter(
          (r) => r.couponId === coupon.id,
        ).length;
        const userRedemptions = this.couponRedemptions.filter(
          (r) => r.couponId === coupon.id && r.userId === input.customerId,
        ).length;
        discountPaise = calculateCouponDiscountPaise({
          coupon,
          subtotalPaise,
          totalRedemptions,
          userRedemptions,
        });
        appliedCouponId = coupon.id;
      }

      if (body.issuePhotoFileIds && body.issuePhotoFileIds.length > 0) {
        for (const fileId of body.issuePhotoFileIds) {
          const file = this.files.get(fileId);
          if (!file || file.ownerUserId !== input.customerId) {
            throw new HttpError(400, 'INVALID_PHOTO_FILE', 'Invalid issue photo file reference');
          }
        }
      }

      const discountedSubtotal = Math.max(0, subtotalPaise - discountPaise);
      const gstPaise = computedItems.reduce((sum, item) => {
        const proportion = subtotalPaise > 0 ? item.lineTotalPaise / subtotalPaise : 0;
        const taxableShare = Math.round((discountedSubtotal + maxVisitingChargePaise) * proportion);
        return sum + Math.round((taxableShare * item.gstRateBps) / 10000);
      }, 0);

      const totalPaise = discountedSubtotal + maxVisitingChargePaise + gstPaise;
      const commissionPaise = Math.round((discountedSubtotal * category.commissionBps) / 10000);

      const startOtp = generateFourDigitOtp();
      const endOtp = generateFourDigitOtp();
      const now = new Date();

      const entity: BookingEntity = {
        id: randomUUID(),
        bookingCode: generateBookingCode(now),
        customerId: input.customerId,
        providerId: null,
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
        createdAt: now,
        items: computedItems.map(({ gstRateBps: _gst, ...rest }) => rest),
        extras: [],
        statusHistory: [
          {
            fromStatus: null,
            toStatus: 'confirmed',
            reason: 'Booking confirmed',
            createdAt: now,
          },
        ],
      };

      this.bookings.set(entity.id, entity);
      if (appliedCouponId && discountPaise > 0) {
        this.couponRedemptions.push({
          couponId: appliedCouponId,
          userId: input.customerId,
          bookingId: entity.id,
          discountPaise,
        });
      }

      return this.mapBookingDetail(entity, { startOtp, endOtp });
    });
  }

  async listCustomerBookings(customerId: string): Promise<BookingSummary[]> {
    return Array.from(this.bookings.values())
      .filter((b) => b.customerId === customerId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((b) => this.mapBookingSummary(b));
  }

  async listAdminBookings(status?: BookingStatus): Promise<BookingSummary[]> {
    return Array.from(this.bookings.values())
      .filter((b) => (!status ? true : b.status === status))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((b) => this.mapBookingSummary(b));
  }

  async getBookingDetail(
    bookingId: string,
    viewerRole?: PrimaryRole,
  ): Promise<BookingDetail | null> {
    const booking = this.bookings.get(bookingId);
    if (!booking) return null;
    const otps = this.getVisibleOtpsForBooking(booking, viewerRole);
    return this.buildBookingDetailWithProvider(booking, otps);
  }

  async cancelBooking(input: {
    bookingId: string;
    actorUserId: string;
    reason: string;
    allowAnyCustomer?: boolean;
  }): Promise<BookingDetail> {
    const booking = this.bookings.get(input.bookingId);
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

    const prevStatus = booking.status;
    booking.status = 'cancelled';
    booking.statusHistory.push({
      fromStatus: prevStatus,
      toStatus: 'cancelled',
      reason: input.reason,
      createdAt: new Date(),
    });
    return this.mapBookingDetail(booking);
  }

  async rescheduleBooking(input: {
    bookingId: string;
    actorUserId: string;
    slotDate: string;
    slotStart: string;
    slotEnd: string;
  }): Promise<BookingDetail> {
    const existing = this.bookings.get(input.bookingId);
    if (!existing) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }

    const dayOfWeek = getDayOfWeekFromDate(input.slotDate);
    const lockKey = `${existing.areaId}:${existing.categoryId}:${input.slotDate}:${input.slotStart}`;

    return this.withSlotLock(lockKey, async () => {
      const booking = this.bookings.get(input.bookingId);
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

      const matchingRules = Array.from(this.slotRules.values()).filter(
        (rule) =>
          rule.areaId === booking.areaId &&
          rule.categoryId === booking.categoryId &&
          rule.dayOfWeek === dayOfWeek &&
          rule.isActive &&
          doesSlotMatchRule(rule, input.slotStart, input.slotEnd),
      );
      if (matchingRules.length === 0) {
        throw new HttpError(400, 'SLOT_UNAVAILABLE', 'Selected slot is not available');
      }

      const totalCapacity = matchingRules.reduce((sum, r) => sum + r.capacity, 0);
      let existingCount = 0;
      for (const b of this.bookings.values()) {
        if (
          b.id !== booking.id &&
          b.areaId === booking.areaId &&
          b.categoryId === booking.categoryId &&
          b.slotDate === input.slotDate &&
          b.slotStart === input.slotStart &&
          b.status !== 'cancelled'
        ) {
          existingCount += 1;
        }
      }
      if (existingCount >= totalCapacity) {
        throw new HttpError(409, 'SLOT_FULL', 'Selected time slot has reached capacity');
      }

      booking.slotDate = input.slotDate;
      booking.slotStart = input.slotStart;
      booking.slotEnd = input.slotEnd;
      booking.statusHistory.push({
        fromStatus: booking.status,
        toStatus: booking.status,
        reason: `Rescheduled to ${input.slotDate} ${input.slotStart}-${input.slotEnd}`,
        createdAt: new Date(),
      });

      return this.mapBookingDetail(booking);
    });
  }

  async requestBookingReassign(input: {
    bookingId: string;
    actorUserId: string;
    reason?: string;
    excludeCurrentProvider: boolean;
  }): Promise<{ booking: BookingDetail; previousProviderId: string | null }> {
    return this.withBookingLock(input.bookingId, async () => {
      const booking = this.bookings.get(input.bookingId);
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
      const existingAssignment = this.assignments.get(booking.id);
      if (existingAssignment && existingAssignment.releasedAt === null) {
        existingAssignment.releasedAt = now;
      }

      if (input.excludeCurrentProvider && previousProviderId) {
        const existingOffer = Array.from(this.jobOffers.values()).find(
          (o) => o.bookingId === booking.id && o.providerId === previousProviderId,
        );
        if (existingOffer) {
          existingOffer.status = 'declined';
        } else {
          const offerId = randomUUID();
          this.jobOffers.set(offerId, {
            id: offerId,
            bookingId: booking.id,
            providerId: previousProviderId,
            status: 'declined',
            expiresAt: now,
            createdAt: now,
          });
        }
      }

      const prevStatus = booking.status;
      booking.providerId = null;
      booking.status = 'requested';
      if (input.excludeCurrentProvider) {
        booking.preferredProviderId = null;
      }
      booking.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: 'requested',
        reason: input.reason ?? 'Customer requested a different service partner',
        createdAt: now,
      });

      return {
        booking: await this.buildBookingDetailWithProvider(booking),
        previousProviderId,
      };
    });
  }

  private async buildBookingDetailWithProvider(
    b: BookingEntity,
    otps?: { startOtp?: string | null; endOtp?: string | null },
  ): Promise<BookingDetail> {
    const base = this.mapBookingDetail(b, otps);
    if (!b.providerId) {
      return { ...base, providerInfo: null };
    }
    const [user, profile] = await Promise.all([
      this.authStore.findUserById(b.providerId),
      this.authStore.getProviderProfile(b.providerId),
    ]);
    const stats = this.providerStats.get(b.providerId);
    const completedJobs = stats?.completedJobs ?? 0;
    const reliabilityPercent = this.computeProviderReliability(b.providerId, completedJobs);
    const firstAreaId = (this.providerAreas.get(b.providerId) ?? [])[0];
    const originAreaName = firstAreaId ? (this.areas.get(firstAreaId)?.name ?? null) : null;
    const providerLoc = this.providerLastLocations.get(b.providerId);
    const addrCoords = extractSnapshotCoords(b.addressSnapshot);
    const distanceKm =
      providerLoc && addrCoords
        ? haversineKm(providerLoc.lat, providerLoc.lng, addrCoords.lat, addrCoords.lng)
        : null;

    return {
      ...base,
      providerInfo: profile
        ? {
            id: b.providerId,
            fullName: profile.fullName,
            phone: user?.phone ?? null,
            avgRating: stats?.avgRating ?? 0,
            tier: stats?.tier ?? 'bronze',
            completedJobs,
            reliabilityPercent,
            originAreaName,
            distanceKm,
          }
        : null,
    };
  }

  private async ensureActiveProvider(providerId: string): Promise<void> {
    const profile = await this.authStore.getProviderProfile(providerId);
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
    }
    if (profile.onboardingStatus !== 'active') {
      throw new HttpError(
        403,
        'PROVIDER_NOT_ACTIVE',
        `Provider account is ${profile.onboardingStatus} and must be active`,
      );
    }
  }

  private hasProviderSlotClash(providerId: string, target: BookingEntity): boolean {
    const targetStart = parseTimeToMinutes(target.slotStart);
    const targetEnd = parseTimeToMinutes(target.slotEnd);
    for (const b of this.bookings.values()) {
      if (
        b.id !== target.id &&
        b.providerId === providerId &&
        b.slotDate === target.slotDate &&
        b.status !== 'cancelled' &&
        b.status !== 'completed'
      ) {
        if (
          doTimeSlotsOverlap(
            targetStart,
            targetEnd,
            parseTimeToMinutes(b.slotStart),
            parseTimeToMinutes(b.slotEnd),
          )
        ) {
          return true;
        }
      }
    }
    return false;
  }

  private toProviderJobSummary(
    b: BookingEntity,
    offerId?: string | null,
    providerLoc?: { lat: number; lng: number } | null,
  ): ProviderJobSummary {
    const areaName = this.areas.get(b.areaId)?.name ?? 'Service Area';
    const categoryName = this.categories.get(b.categoryId)?.nameEn ?? 'Service';
    const providerEarningPaise = Math.max(0, b.totalPaise - b.gstPaise - b.commissionPaise);
    const addrCoords = extractSnapshotCoords(b.addressSnapshot);
    const distanceKm =
      providerLoc && addrCoords
        ? haversineKm(providerLoc.lat, providerLoc.lng, addrCoords.lat, addrCoords.lng)
        : null;
    return {
      ...(offerId !== undefined ? { offerId } : {}),
      bookingId: b.id,
      bookingCode: b.bookingCode,
      status: b.status,
      categoryName,
      areaName,
      slotDate: b.slotDate,
      slotStart: b.slotStart,
      slotEnd: b.slotEnd,
      addressText: formatAddressSnapshot(b.addressSnapshot),
      localityLabel: buildLocalityLabel(b.addressSnapshot, areaName),
      distanceKm,
      subtotalPaise: b.subtotalPaise,
      visitingChargePaise: b.visitingChargePaise,
      commissionPaise: b.commissionPaise,
      gstPaise: b.gstPaise,
      providerEarningPaise,
      totalPaise: b.totalPaise,
    };
  }

  // Step 5 — Dispatch & Matching

  async setProviderOnline(providerId: string, isOnline: boolean): Promise<{ isOnline: boolean }> {
    await this.ensureActiveProvider(providerId);
    if (!isOnline) {
      const activeStatuses = new Set<BookingStatus>([
        'assigned',
        'on_the_way',
        'arrived',
        'in_progress',
      ]);
      const hasActiveJob = Array.from(this.bookings.values()).some(
        (b) => b.providerId === providerId && activeStatuses.has(b.status),
      );
      if (hasActiveJob) {
        throw new HttpError(
          409,
          'ACTIVE_JOB_IN_PROGRESS',
          'Complete your active job before going offline',
        );
      }
    }
    this.providerOnline.set(providerId, isOnline);
    return { isOnline };
  }

  async dispatchBooking(
    bookingId: string,
    options?: { excludeProviderIds?: string[] },
  ): Promise<{ offeredProviderIds: string[] }> {
    const booking = this.bookings.get(bookingId);
    if (
      !booking ||
      booking.providerId !== null ||
      !['requested', 'confirmed'].includes(booking.status)
    ) {
      return { offeredProviderIds: [] };
    }

    const excludedSet = new Set(options?.excludeProviderIds ?? []);
    const providers = await this.authStore.listProviders('active');
    const eligibleProviderIds: string[] = [];

    for (const { user } of providers) {
      if (user.status !== 'active') continue;
      if (excludedSet.has(user.id)) continue;
      if (!this.providerOnline.get(user.id)) continue;

      const areaIds = this.providerAreas.get(user.id) ?? [];
      const catIds = this.providerCategories.get(user.id) ?? [];
      if (!areaIds.includes(booking.areaId) || !catIds.includes(booking.categoryId)) {
        continue;
      }

      if (this.hasProviderSlotClash(user.id, booking)) {
        continue;
      }

      eligibleProviderIds.push(user.id);
    }

    if (eligibleProviderIds.length === 0) {
      return { offeredProviderIds: [] };
    }

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const offeredProviderIds: string[] = [];

    const createOrReuseOffer = (providerId: string): boolean => {
      const existingOffer = Array.from(this.jobOffers.values()).find(
        (o) => o.bookingId === bookingId && o.providerId === providerId,
      );
      if (existingOffer) {
        if (existingOffer.status === 'pending') {
          offeredProviderIds.push(providerId);
          return true;
        }
        return false;
      }

      const offerId = randomUUID();
      this.jobOffers.set(offerId, {
        id: offerId,
        bookingId,
        providerId,
        status: 'pending',
        expiresAt,
        createdAt: new Date(),
      });
      offeredProviderIds.push(providerId);
      return true;
    };

    if (booking.preferredProviderId && eligibleProviderIds.includes(booking.preferredProviderId)) {
      const offeredPreferred = createOrReuseOffer(booking.preferredProviderId);
      if (offeredPreferred) {
        return { offeredProviderIds };
      }
    }

    for (const providerId of eligibleProviderIds) {
      createOrReuseOffer(providerId);
    }

    return { offeredProviderIds };
  }

  async listProviderJobs(providerId: string): Promise<ProviderJobSummary[]> {
    await this.ensureActiveProvider(providerId);
    const providerAreas = this.providerAreas.get(providerId) ?? [];
    const providerCats = this.providerCategories.get(providerId) ?? [];
    const providerLoc = this.providerLastLocations.get(providerId) ?? null;
    const results: ProviderJobSummary[] = [];
    const seenBookingIds = new Set<string>();

    for (const offer of this.jobOffers.values()) {
      if (offer.providerId !== providerId || offer.status !== 'pending') continue;
      const booking = this.bookings.get(offer.bookingId);
      if (
        !booking ||
        booking.providerId !== null ||
        !['requested', 'confirmed'].includes(booking.status)
      ) {
        continue;
      }
      seenBookingIds.add(booking.id);
      results.push(this.toProviderJobSummary(booking, offer.id, providerLoc));
    }

    // If provider just went online after booking creation, surface open matching un-declined bookings
    if (this.providerOnline.get(providerId)) {
      for (const booking of this.bookings.values()) {
        if (seenBookingIds.has(booking.id)) continue;
        if (booking.providerId !== null || !['requested', 'confirmed'].includes(booking.status)) {
          continue;
        }
        if (
          !providerAreas.includes(booking.areaId) ||
          !providerCats.includes(booking.categoryId) ||
          this.hasProviderSlotClash(providerId, booking)
        ) {
          continue;
        }
        const declined = Array.from(this.jobOffers.values()).some(
          (o) =>
            o.bookingId === booking.id && o.providerId === providerId && o.status === 'declined',
        );
        if (declined) continue;
        results.push(this.toProviderJobSummary(booking, null, providerLoc));
      }
    }

    return results.sort(
      (a, b) => a.slotDate.localeCompare(b.slotDate) || a.slotStart.localeCompare(b.slotStart),
    );
  }

  async getProviderJobDetail(providerId: string, bookingId: string): Promise<BookingDetail> {
    await this.ensureActiveProvider(providerId);
    const booking = this.bookings.get(bookingId);
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }

    const hasOffer = Array.from(this.jobOffers.values()).some(
      (o) => o.bookingId === bookingId && o.providerId === providerId && o.status !== 'declined',
    );
    const isMatchingOpen =
      booking.providerId === null &&
      ['requested', 'confirmed'].includes(booking.status) &&
      (this.providerAreas.get(providerId) ?? []).includes(booking.areaId) &&
      (this.providerCategories.get(providerId) ?? []).includes(booking.categoryId);

    if (booking.providerId !== providerId && !hasOffer && !isMatchingOpen) {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this job');
    }

    return this.buildBookingDetailWithProvider(booking);
  }

  async acceptProviderJob(providerId: string, bookingId: string): Promise<BookingDetail> {
    await this.ensureActiveProvider(providerId);

    return this.withBookingLock(bookingId, async () => {
      const booking = this.bookings.get(bookingId);
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.providerId !== null || !['requested', 'confirmed'].includes(booking.status)) {
        throw new HttpError(
          409,
          'BOOKING_ALREADY_ASSIGNED',
          'Booking has already been assigned or is no longer open',
        );
      }
      if (this.hasProviderSlotClash(providerId, booking)) {
        throw new HttpError(
          409,
          'PROVIDER_SLOT_CLASH',
          'You already have a conflicting job in this slot',
        );
      }

      const prevStatus = booking.status;
      booking.providerId = providerId;
      booking.status = 'assigned';
      booking.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: 'assigned',
        reason: 'Accepted by service partner',
        createdAt: new Date(),
      });

      this.assignments.set(booking.id, {
        id: randomUUID(),
        bookingId: booking.id,
        providerId,
        assignedBy: 'auto',
        assignedAt: new Date(),
        releasedAt: null,
      });

      for (const offer of this.jobOffers.values()) {
        if (offer.bookingId === bookingId && offer.status === 'pending') {
          offer.status = offer.providerId === providerId ? 'accepted' : 'expired';
        }
      }

      return this.buildBookingDetailWithProvider(booking);
    });
  }

  async declineProviderJob(providerId: string, bookingId: string): Promise<{ success: boolean }> {
    await this.ensureActiveProvider(providerId);
    const booking = this.bookings.get(bookingId);
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }

    const existing = Array.from(this.jobOffers.values()).find(
      (o) => o.bookingId === bookingId && o.providerId === providerId,
    );
    if (existing) {
      existing.status = 'declined';
    } else {
      const id = randomUUID();
      this.jobOffers.set(id, {
        id,
        bookingId,
        providerId,
        status: 'declined',
        expiresAt: new Date(),
        createdAt: new Date(),
      });
    }
    return { success: true };
  }

  async listProviderSchedule(providerId: string): Promise<ProviderJobSummary[]> {
    await this.ensureActiveProvider(providerId);
    const providerLoc = this.providerLastLocations.get(providerId) ?? null;
    return Array.from(this.bookings.values())
      .filter((b) => b.providerId === providerId && b.status !== 'cancelled')
      .sort(
        (a, b) => a.slotDate.localeCompare(b.slotDate) || a.slotStart.localeCompare(b.slotStart),
      )
      .map((b) => this.toProviderJobSummary(b, undefined, providerLoc));
  }

  async listUnassignedBookings(): Promise<BookingSummary[]> {
    return Array.from(this.bookings.values())
      .filter((b) => b.providerId === null && ['requested', 'confirmed'].includes(b.status))
      .sort(
        (a, b) => a.slotDate.localeCompare(b.slotDate) || a.slotStart.localeCompare(b.slotStart),
      )
      .map((b) => this.mapBookingSummary(b));
  }

  async adminAssignBooking(input: {
    bookingId: string;
    providerId: string;
    actorUserId: string;
    reason?: string;
  }): Promise<{ booking: BookingDetail; previousProviderId: string | null }> {
    await this.ensureActiveProvider(input.providerId);

    return this.withBookingLock(input.bookingId, async () => {
      const booking = this.bookings.get(input.bookingId);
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
      if (this.hasProviderSlotClash(input.providerId, booking)) {
        throw new HttpError(
          409,
          'PROVIDER_SLOT_CLASH',
          'Target provider has a conflicting booking in this time slot',
        );
      }

      const previousProviderId = booking.providerId;
      const prevStatus = booking.status;
      const nextStatus: BookingStatus = ['requested', 'confirmed'].includes(booking.status)
        ? 'assigned'
        : booking.status;

      booking.providerId = input.providerId;
      booking.status = nextStatus;
      booking.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: nextStatus,
        reason: input.reason ?? 'Assigned by operations admin',
        createdAt: new Date(),
      });

      this.assignments.set(booking.id, {
        id: randomUUID(),
        bookingId: booking.id,
        providerId: input.providerId,
        assignedBy: 'admin',
        assignedAt: new Date(),
        releasedAt: null,
      });

      for (const offer of this.jobOffers.values()) {
        if (offer.bookingId === booking.id && offer.status === 'pending') {
          offer.status = 'expired';
        }
      }

      return {
        booking: await this.buildBookingDetailWithProvider(booking),
        previousProviderId,
      };
    });
  }

  // Step 6 — Execution, Tracking & Safety

  async updateJobStatus(input: {
    bookingId: string;
    providerId: string;
    body: JobStatusUpdateBody;
  }): Promise<BookingDetail> {
    const { bookingId, providerId, body } = input;

    return this.withBookingLock(bookingId, async () => {
      const booking = this.bookings.get(bookingId);
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.providerId !== providerId) {
        throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to this booking');
      }

      if (body.clientEventId) {
        const existingEvent = this.jobEvents.get(body.clientEventId);
        if (existingEvent) {
          if (existingEvent.bookingId === bookingId && existingEvent.providerId === providerId) {
            return this.buildBookingDetailWithProvider(booking);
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

      if (body.beforePhotoFileIds) {
        for (const fileId of body.beforePhotoFileIds) {
          if (!this.files.has(fileId)) {
            throw new HttpError(400, 'INVALID_PHOTO_FILE', 'Invalid before photo file reference');
          }
          this.bookingPhotos.push({
            id: randomUUID(),
            bookingId,
            stage: 'before',
            fileId,
            capturedAt: new Date(),
          });
        }
      }

      if (body.afterPhotoFileIds) {
        for (const fileId of body.afterPhotoFileIds) {
          if (!this.files.has(fileId)) {
            throw new HttpError(400, 'INVALID_PHOTO_FILE', 'Invalid after photo file reference');
          }
          this.bookingPhotos.push({
            id: randomUUID(),
            bookingId,
            stage: 'after',
            fileId,
            capturedAt: new Date(),
          });
        }
      }

      if (body.checklistResponses) {
        this.checklistResponses.push({
          id: randomUUID(),
          bookingId,
          responses: body.checklistResponses,
          completedAt: new Date(),
        });
      }

      const prevStatus = booking.status;
      booking.status = body.status;
      booking.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: body.status,
        reason: `Partner updated status to ${body.status}`,
        createdAt: new Date(),
      });

      const clientEventId = body.clientEventId ?? randomUUID();
      this.jobEvents.set(clientEventId, {
        id: randomUUID(),
        bookingId,
        providerId,
        clientEventId,
        eventType: `status:${body.status}`,
        payload: body,
        occurredAt: body.occurredAt ? new Date(body.occurredAt) : new Date(),
        syncedAt: new Date(),
      });

      if (body.status === 'completed') {
        await this.refreshProviderStatsInMemory(providerId);
      }

      return this.buildBookingDetailWithProvider(booking);
    });
  }

  async recordLocationPing(input: {
    providerId: string;
    bookingId: string;
    lat: number;
    lng: number;
    recordedAt?: Date;
  }): Promise<{ success: boolean }> {
    const booking = this.bookings.get(input.bookingId);
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    if (booking.providerId !== input.providerId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to this booking');
    }

    const recordedAt = input.recordedAt ?? new Date();
    this.providerLastLocations.set(input.providerId, {
      providerId: input.providerId,
      lat: input.lat,
      lng: input.lng,
      recordedAt,
    });
    this.locationPings.push({
      id: randomUUID(),
      bookingId: input.bookingId,
      providerId: input.providerId,
      lat: input.lat,
      lng: input.lng,
      recordedAt,
    });
    return { success: true };
  }

  async listBookingExtras(bookingId: string): Promise<BookingExtra[]> {
    const booking = this.bookings.get(bookingId);
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    return booking.extras.map((e) => ({ ...e }));
  }

  async addBookingExtra(input: {
    bookingId: string;
    providerId: string;
    body: CreateBookingExtraBody;
  }): Promise<BookingExtra> {
    const booking = this.bookings.get(input.bookingId);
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
    if (input.body.rateCardItemId && !this.rateCardItems.has(input.body.rateCardItemId)) {
      throw new HttpError(404, 'RATE_CARD_ITEM_NOT_FOUND', 'Rate card item not found');
    }

    const extra: BookingExtra = {
      id: randomUUID(),
      bookingId: booking.id,
      rateCardItemId: input.body.rateCardItemId ?? null,
      title: input.body.title,
      quantity: input.body.quantity,
      unitPricePaise: input.body.unitPricePaise,
      status: 'pending',
      respondedAt: null,
    };
    booking.extras.push(extra);
    return { ...extra };
  }

  async respondBookingExtra(input: {
    bookingId: string;
    extraId: string;
    customerId: string;
    decision: 'approved' | 'rejected';
  }): Promise<BookingExtra> {
    return this.withBookingLock(input.bookingId, async () => {
      const booking = this.bookings.get(input.bookingId);
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.customerId !== input.customerId) {
        throw new HttpError(403, 'FORBIDDEN', 'Only the booking customer can respond to extras');
      }
      const extra = booking.extras.find((e) => e.id === input.extraId);
      if (!extra) {
        throw new HttpError(404, 'BOOKING_EXTRA_NOT_FOUND', 'Booking extra not found');
      }
      if (extra.status !== 'pending') {
        throw new HttpError(409, 'EXTRA_ALREADY_RESPONDED', 'Extra has already been responded to');
      }

      extra.status = input.decision;
      extra.respondedAt = new Date().toISOString();

      if (input.decision === 'approved') {
        const addedAmount = extra.quantity * extra.unitPricePaise;
        const firstService = booking.items[0]
          ? this.services.get(booking.items[0].serviceId)
          : undefined;
        const gstRateBps = firstService?.gstRateBps ?? 1800;
        const category = this.categories.get(booking.categoryId);
        const commissionBps = category?.commissionBps ?? 1500;

        const addedGst = Math.round((addedAmount * gstRateBps) / 10000);
        const addedCommission = Math.round((addedAmount * commissionBps) / 10000);

        booking.extrasPaise += addedAmount;
        booking.gstPaise += addedGst;
        booking.totalPaise += addedAmount + addedGst;
        booking.commissionPaise += addedCommission;
      }

      return { ...extra };
    });
  }

  async createSosAlert(input: {
    bookingId: string;
    userId: string;
    lat: number;
    lng: number;
    note?: string;
  }): Promise<SosAlert> {
    const booking = this.bookings.get(input.bookingId);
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

    const alert: SosAlert & { resolvedBy: string | null } = {
      id: randomUUID(),
      bookingId: booking.id,
      userId: input.userId,
      lat: input.lat,
      lng: input.lng,
      status: 'open',
      createdAt: new Date().toISOString(),
      resolvedBy: null,
    };
    this.sosAlerts.set(alert.id, alert);
    return {
      id: alert.id,
      bookingId: alert.bookingId,
      userId: alert.userId,
      lat: alert.lat,
      lng: alert.lng,
      status: alert.status,
      createdAt: alert.createdAt,
    };
  }

  async listSosAlerts(): Promise<SosAlert[]> {
    return Array.from(this.sosAlerts.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ resolvedBy: _resolvedBy, ...rest }) => ({ ...rest }));
  }

  async resolveSosAlert(input: {
    sosId: string;
    resolverUserId: string;
    status?: 'acknowledged' | 'resolved';
  }): Promise<SosAlert> {
    const existing = this.sosAlerts.get(input.sosId);
    if (!existing) {
      throw new HttpError(404, 'SOS_NOT_FOUND', 'SOS alert not found');
    }
    existing.status = input.status ?? 'resolved';
    existing.resolvedBy = input.resolverUserId;
    return {
      id: existing.id,
      bookingId: existing.bookingId,
      userId: existing.userId,
      lat: existing.lat,
      lng: existing.lng,
      status: existing.status,
      createdAt: existing.createdAt,
    };
  }

  async listChecklists(serviceId?: string): Promise<Checklist[]> {
    return Array.from(this.checklists.values())
      .filter((c) => (!serviceId ? true : c.serviceId === serviceId))
      .map((c) => ({ ...c, items: [...c.items] }));
  }

  async upsertChecklist(input: CreateChecklistBody): Promise<Checklist> {
    if (!this.services.has(input.serviceId)) {
      throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found');
    }
    const existing = Array.from(this.checklists.values()).find(
      (c) => c.serviceId === input.serviceId,
    );
    const saved: Checklist = {
      id: existing?.id ?? randomUUID(),
      serviceId: input.serviceId,
      items: [...input.items],
    };
    this.checklists.set(saved.id, saved);
    return { ...saved, items: [...saved.items] };
  }

  async listLiveMapProviders(): Promise<LiveMapProvider[]> {
    const providers = await this.authStore.listProviders('active');
    const results: LiveMapProvider[] = [];
    for (const { user, profile } of providers) {
      const isOnline = this.providerOnline.get(user.id) ?? false;
      const loc = this.providerLastLocations.get(user.id);
      if (!isOnline && !loc) continue;

      const activeBooking = Array.from(this.bookings.values()).find(
        (b) =>
          b.providerId === user.id &&
          ['assigned', 'on_the_way', 'arrived', 'in_progress'].includes(b.status),
      );
      results.push({
        providerId: user.id,
        fullName: profile.fullName,
        isOnline,
        lat: loc?.lat ?? null,
        lng: loc?.lng ?? null,
        recordedAt: loc ? loc.recordedAt.toISOString() : null,
        activeBookingId: activeBooking?.id ?? null,
      });
    }
    return results;
  }

  async purgeOldLocationPings(retentionDays = 30): Promise<{ deletedCount: number }> {
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    const before = this.locationPings.length;
    for (let i = this.locationPings.length - 1; i >= 0; i -= 1) {
      if (this.locationPings[i]!.recordedAt.getTime() < cutoff) {
        this.locationPings.splice(i, 1);
      }
    }
    return { deletedCount: before - this.locationPings.length };
  }

  // Step 7 — Payments, Ledger, Invoices & Payouts

  async recordProviderPayment(input: {
    bookingId: string;
    providerId: string;
    method: 'cash' | 'upi';
    amountPaise: number;
  }): Promise<PaymentRecord> {
    const booking = this.bookings.get(input.bookingId);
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

    const existing = Array.from(this.payments.values()).find(
      (p) => p.bookingId === booking.id && p.status !== 'collected_by_provider',
    );
    if (existing) {
      throw new HttpError(409, 'PAYMENT_ALREADY_CONFIRMED', 'Payment is already confirmed');
    }

    await this.paymentProvider.collectPayment({
      bookingId: booking.id,
      amountPaise: input.amountPaise,
      method: input.method,
    });

    const record: PaymentRecord = {
      id: randomUUID(),
      bookingId: booking.id,
      providerId: input.providerId,
      method: input.method,
      amountPaise: input.amountPaise,
      status: 'collected_by_provider',
      collectedAt: new Date().toISOString(),
      confirmedAt: null,
    };
    this.payments.set(record.id, record);
    return { ...record };
  }

  async confirmCustomerPayment(input: {
    bookingId: string;
    customerId: string;
  }): Promise<PaymentRecord> {
    return this.withBookingLock(input.bookingId, async () => {
      const booking = this.bookings.get(input.bookingId);
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.customerId !== input.customerId) {
        throw new HttpError(403, 'FORBIDDEN', 'Only the booking customer can confirm payment');
      }

      const bookingPayments = Array.from(this.payments.values())
        .filter((p) => p.bookingId === booking.id)
        .sort((a, b) => b.collectedAt.localeCompare(a.collectedAt));
      const payment = bookingPayments[0];
      if (!payment) {
        throw new HttpError(400, 'PAYMENT_NOT_RECORDED', 'Provider has not recorded payment yet');
      }
      if (payment.status !== 'collected_by_provider') {
        return { ...payment };
      }

      payment.status = 'confirmed_by_customer';
      payment.confirmedAt = new Date().toISOString();

      const lines = buildBalancedBookingLedger({
        totalPaise: booking.totalPaise,
        commissionPaise: booking.commissionPaise,
        gstPaise: booking.gstPaise,
        method: payment.method,
      });
      const nowIso = new Date().toISOString();
      for (const line of lines) {
        this.ledgerEntries.push({
          id: randomUUID(),
          bookingId: booking.id,
          payoutId: null,
          account: line.account,
          direction: line.direction,
          amountPaise: line.amountPaise,
          entryType: line.entryType,
          createdAt: nowIso,
        });
      }

      if (!this.invoices.has(booking.id)) {
        const invoiceNumber = `INV-${booking.bookingCode.replace(/^PSV-/, '')}`;
        const gstBreakup = buildGstBreakup(booking.totalPaise, booking.gstPaise);
        this.invoices.set(booking.id, {
          id: randomUUID(),
          bookingId: booking.id,
          invoiceNumber,
          totalPaise: booking.totalPaise,
          gstBreakup,
          issuedAt: nowIso,
        });
      }

      return { ...payment };
    });
  }

  async getProviderEarnings(providerId: string): Promise<ProviderEarningsResponse> {
    const completedBookings = Array.from(this.bookings.values()).filter(
      (b) => b.providerId === providerId && b.status === 'completed',
    );

    let totalEarnedPaise = 0;
    let commissionDeductedPaise = 0;
    for (const b of completedBookings) {
      totalEarnedPaise += Math.max(0, b.totalPaise - b.gstPaise);
      commissionDeductedPaise += b.commissionPaise;
    }

    let cashCollectedPaise = 0;
    for (const p of this.payments.values()) {
      if (p.providerId === providerId && p.method === 'cash') {
        cashCollectedPaise += p.amountPaise;
      }
    }

    let cashSettledPaise = 0;
    for (const s of this.cashSettlements.values()) {
      if (s.providerId === providerId) {
        cashSettledPaise += s.amountPaise;
      }
    }

    let penaltiesPaise = 0;
    for (const pen of this.providerPenalties) {
      if (pen.providerId === providerId) {
        penaltiesPaise += pen.amountPaise;
      }
    }

    let paidOutGrossMinusComm = 0;
    let paidCashDeducted = 0;
    for (const payout of this.payouts.values()) {
      if (payout.status !== 'paid') continue;
      for (const item of payout.items ?? []) {
        if (item.providerId === providerId) {
          paidOutGrossMinusComm += item.grossPaise - item.commissionPaise - item.penaltiesPaise;
          paidCashDeducted += item.cashDeductedPaise;
        }
      }
    }

    const cashHeldByProviderPaise = Math.max(
      0,
      cashCollectedPaise - cashSettledPaise - paidCashDeducted,
    );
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
    const booking = this.bookings.get(bookingId);
    if (!booking) return null;

    const existing = this.invoices.get(bookingId);
    if (existing) return { ...existing };

    if (booking.status !== 'completed') {
      return null;
    }

    const invoice: Invoice = {
      id: randomUUID(),
      bookingId: booking.id,
      invoiceNumber: `INV-${booking.bookingCode.replace(/^PSV-/, '')}`,
      totalPaise: booking.totalPaise,
      gstBreakup: buildGstBreakup(booking.totalPaise, booking.gstPaise),
      issuedAt: new Date().toISOString(),
    };
    this.invoices.set(booking.id, invoice);
    return { ...invoice };
  }

  async getBookingInvoicePdfData(bookingId: string): Promise<InvoicePdfData | null> {
    const booking = this.bookings.get(bookingId);
    const invoice = await this.getBookingInvoice(bookingId);
    if (!booking || !invoice) return null;

    const customerProfile = await this.authStore.getCustomerProfile(booking.customerId);
    const gstBreakup = buildGstBreakup(booking.totalPaise, booking.gstPaise);

    return {
      invoiceNumber: invoice.invoiceNumber,
      issuedAt: invoice.issuedAt,
      bookingCode: booking.bookingCode,
      customerName: customerProfile?.fullName || undefined,
      addressText: formatAddressSnapshot(booking.addressSnapshot),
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
      gstBreakup,
    };
  }

  async listBookingLedgerEntries(bookingId: string): Promise<LedgerEntry[]> {
    return this.ledgerEntries.filter((e) => e.bookingId === bookingId).map((e) => ({ ...e }));
  }

  async runPayout(input: { periodStart: Date; periodEnd: Date }): Promise<PayoutSummary> {
    const payoutId = randomUUID();
    const byProvider = new Map<
      string,
      {
        grossPaise: number;
        commissionPaise: number;
        cashCollectedPaise: number;
        penaltiesPaise: number;
      }
    >();

    for (const b of this.bookings.values()) {
      if (
        !b.providerId ||
        b.status !== 'completed' ||
        this.paidBookingIds.has(b.id) ||
        b.createdAt < input.periodStart ||
        b.createdAt > input.periodEnd
      ) {
        continue;
      }
      const cur = byProvider.get(b.providerId) ?? {
        grossPaise: 0,
        commissionPaise: 0,
        cashCollectedPaise: 0,
        penaltiesPaise: 0,
      };
      cur.grossPaise += Math.max(0, b.totalPaise - b.gstPaise);
      cur.commissionPaise += b.commissionPaise;

      for (const p of this.payments.values()) {
        if (p.bookingId === b.id && p.method === 'cash') {
          cur.cashCollectedPaise += p.amountPaise;
        }
      }
      byProvider.set(b.providerId, cur);
    }

    for (const pen of this.providerPenalties) {
      if (pen.createdAt >= input.periodStart && pen.createdAt <= input.periodEnd) {
        const cur = byProvider.get(pen.providerId);
        if (cur) {
          cur.penaltiesPaise += pen.amountPaise;
        }
      }
    }

    const items: PayoutItem[] = [];
    let totalPaise = 0;

    for (const [providerId, agg] of byProvider.entries()) {
      let cashSettled = 0;
      for (const s of this.cashSettlements.values()) {
        if (s.providerId === providerId) {
          cashSettled += s.amountPaise;
        }
      }
      const cashDeductedPaise = Math.max(0, agg.cashCollectedPaise - cashSettled);
      const netPaise =
        agg.grossPaise - agg.commissionPaise - cashDeductedPaise - agg.penaltiesPaise;
      items.push({
        id: randomUUID(),
        payoutId,
        providerId,
        grossPaise: agg.grossPaise,
        commissionPaise: agg.commissionPaise,
        cashDeductedPaise,
        penaltiesPaise: agg.penaltiesPaise,
        netPaise,
      });
      if (netPaise > 0) {
        totalPaise += netPaise;
      }
    }

    const payout: PayoutSummary = {
      id: payoutId,
      periodStart: input.periodStart.toISOString(),
      periodEnd: input.periodEnd.toISOString(),
      status: 'draft',
      totalPaise,
      bankReference: null,
      paidAt: null,
      items,
    };
    this.payouts.set(payoutId, payout);
    return { ...payout, items: items.map((i) => ({ ...i })) };
  }

  async listPayouts(): Promise<PayoutSummary[]> {
    return Array.from(this.payouts.values())
      .sort((a, b) => b.periodStart.localeCompare(a.periodStart))
      .map((p) => ({ ...p, items: p.items?.map((i) => ({ ...i })) }));
  }

  async getPayoutById(payoutId: string): Promise<PayoutSummary | null> {
    const payout = this.payouts.get(payoutId);
    if (!payout) return null;
    return { ...payout, items: payout.items?.map((i) => ({ ...i })) };
  }

  async markPayoutPaid(input: {
    payoutId: string;
    bankReference: string;
    actorUserId: string;
  }): Promise<PayoutSummary> {
    const payout = this.payouts.get(input.payoutId);
    if (!payout) {
      throw new HttpError(404, 'PAYOUT_NOT_FOUND', 'Payout not found');
    }
    if (payout.status === 'paid') {
      throw new HttpError(409, 'PAYOUT_ALREADY_PAID', 'Payout has already been marked paid');
    }

    const paidAt = new Date();
    payout.status = 'paid';
    payout.bankReference = input.bankReference;
    payout.paidAt = paidAt.toISOString();

    const start = new Date(payout.periodStart);
    const end = new Date(payout.periodEnd);
    const providerIds = new Set((payout.items ?? []).map((i) => i.providerId));
    for (const b of this.bookings.values()) {
      if (
        b.providerId &&
        providerIds.has(b.providerId) &&
        b.status === 'completed' &&
        b.createdAt >= start &&
        b.createdAt <= end
      ) {
        this.paidBookingIds.add(b.id);
        for (const p of this.payments.values()) {
          if (p.bookingId === b.id) {
            p.status = 'settled';
          }
        }
      }
    }

    const nowIso = paidAt.toISOString();
    for (const item of payout.items ?? []) {
      const grossShare = Math.max(0, item.grossPaise - item.commissionPaise);
      if (item.cashDeductedPaise > 0) {
        this.ledgerEntries.push({
          id: randomUUID(),
          bookingId: null,
          payoutId: payout.id,
          account: 'cash_held_by_provider',
          direction: 'credit',
          amountPaise: item.cashDeductedPaise,
          entryType: 'payout_settled',
          createdAt: nowIso,
        });
      }
      if (item.netPaise > 0) {
        this.ledgerEntries.push({
          id: randomUUID(),
          bookingId: null,
          payoutId: payout.id,
          account: 'customer_receivable',
          direction: 'credit',
          amountPaise: item.netPaise,
          entryType: 'payout_settled',
          createdAt: nowIso,
        });
      }
      if (grossShare > 0 && item.cashDeductedPaise + Math.max(0, item.netPaise) > 0) {
        this.ledgerEntries.push({
          id: randomUUID(),
          bookingId: null,
          payoutId: payout.id,
          account: 'provider_payable',
          direction: 'debit',
          amountPaise: item.cashDeductedPaise + Math.max(0, item.netPaise),
          entryType: 'payout_settled',
          createdAt: nowIso,
        });
      }
    }

    return { ...payout, items: payout.items?.map((i) => ({ ...i })) };
  }

  async createCashSettlement(input: {
    providerId: string;
    amountPaise: number;
    reference: string;
    recordedBy: string;
  }): Promise<CashSettlement> {
    const profile = await this.authStore.getProviderProfile(input.providerId);
    if (!profile) {
      throw new HttpError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
    }

    const nowIso = new Date().toISOString();
    const settlement: CashSettlement & { recordedBy: string } = {
      id: randomUUID(),
      providerId: input.providerId,
      amountPaise: input.amountPaise,
      reference: input.reference,
      recordedBy: input.recordedBy,
      settledAt: nowIso,
    };
    this.cashSettlements.set(settlement.id, settlement);

    this.ledgerEntries.push(
      {
        id: randomUUID(),
        bookingId: null,
        payoutId: null,
        account: 'customer_receivable',
        direction: 'debit',
        amountPaise: input.amountPaise,
        entryType: 'cash_settlement',
        createdAt: nowIso,
      },
      {
        id: randomUUID(),
        bookingId: null,
        payoutId: null,
        account: 'cash_held_by_provider',
        direction: 'credit',
        amountPaise: input.amountPaise,
        entryType: 'cash_settlement',
        createdAt: nowIso,
      },
    );

    return {
      id: settlement.id,
      providerId: settlement.providerId,
      amountPaise: settlement.amountPaise,
      reference: settlement.reference,
      settledAt: settlement.settledAt,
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
    const booking = this.bookings.get(input.bookingId);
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

    const providerResult = await this.paymentProvider.refundPayment({
      bookingId: booking.id,
      amountPaise: input.amountPaise,
      reason: input.reason,
    });

    const nowIso = new Date().toISOString();
    const refund: Refund & { processedBy: string; reference: string | null } = {
      id: randomUUID(),
      bookingId: booking.id,
      amountPaise: input.amountPaise,
      reason: input.reason,
      method: input.method ?? 'manual',
      status: providerResult.status,
      processedBy: input.processedBy,
      reference: input.reference ?? providerResult.reference,
      createdAt: nowIso,
    };
    this.refunds.set(refund.id, refund);

    this.ledgerEntries.push(
      {
        id: randomUUID(),
        bookingId: booking.id,
        payoutId: null,
        account: 'refunds_payable',
        direction: 'debit',
        amountPaise: input.amountPaise,
        entryType: 'booking_refund',
        createdAt: nowIso,
      },
      {
        id: randomUUID(),
        bookingId: booking.id,
        payoutId: null,
        account: 'customer_receivable',
        direction: 'credit',
        amountPaise: input.amountPaise,
        entryType: 'booking_refund',
        createdAt: nowIso,
      },
    );

    return {
      id: refund.id,
      bookingId: refund.bookingId,
      amountPaise: refund.amountPaise,
      reason: refund.reason,
      method: refund.method,
      status: refund.status,
      createdAt: refund.createdAt,
    };
  }

  // Step 8 — Ratings, Tiers & Support

  private async refreshProviderStatsInMemory(providerId: string): Promise<void> {
    const settings = await this.getSettings();
    const completedJobs = Array.from(this.bookings.values()).filter(
      (b) => b.providerId === providerId && b.status === 'completed',
    ).length;

    const visibleRatings = Array.from(this.ratings.values()).filter(
      (r) => r.providerId === providerId && !r.isHidden,
    );
    const avgRating =
      visibleRatings.length > 0
        ? Number(
            (
              visibleRatings.reduce((sum, r) => sum + r.providerStars, 0) / visibleRatings.length
            ).toFixed(2),
          )
        : 0;

    const tier = computeProviderTier(avgRating, completedJobs, settings);
    this.providerStats.set(providerId, {
      providerId,
      avgRating,
      completedJobs,
      tier,
      updatedAt: new Date(),
    });
  }

  async createRating(input: {
    bookingId: string;
    customerId: string;
    body: CreateRatingBody;
  }): Promise<Rating> {
    const booking = this.bookings.get(input.bookingId);
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    if (booking.customerId !== input.customerId) {
      throw new HttpError(403, 'FORBIDDEN', 'Only the booking customer can submit a rating');
    }
    if (booking.status !== 'completed' || !booking.providerId) {
      throw new HttpError(409, 'BOOKING_NOT_COMPLETED', 'Booking must be completed before rating');
    }
    if (Array.from(this.ratings.values()).some((r) => r.bookingId === booking.id)) {
      throw new HttpError(409, 'ALREADY_RATED', 'This booking has already been rated');
    }

    const rating: Rating = {
      id: randomUUID(),
      bookingId: booking.id,
      customerId: input.customerId,
      providerId: booking.providerId,
      serviceStars: input.body.serviceStars,
      providerStars: input.body.providerStars,
      comment: input.body.comment,
      isHidden: false,
      createdAt: new Date().toISOString(),
    };
    this.ratings.set(rating.id, rating);
    await this.refreshProviderStatsInMemory(booking.providerId);
    return { ...rating };
  }

  async listRatings(providerId?: string): Promise<Rating[]> {
    return Array.from(this.ratings.values())
      .filter((r) => (!providerId ? true : r.providerId === providerId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({ ...r }));
  }

  async moderateRating(input: { ratingId: string; isHidden: boolean }): Promise<Rating> {
    const existing = this.ratings.get(input.ratingId);
    if (!existing) {
      throw new HttpError(404, 'RATING_NOT_FOUND', 'Rating not found');
    }
    existing.isHidden = input.isHidden;
    await this.refreshProviderStatsInMemory(existing.providerId);
    return { ...existing };
  }

  async recalculateProviderTiers(): Promise<{ updatedCount: number }> {
    const providers = await this.authStore.listProviders();
    for (const { user } of providers) {
      await this.refreshProviderStatsInMemory(user.id);
    }
    return { updatedCount: providers.length };
  }

  async listTickets(params?: { userId?: string; status?: TicketStatus }): Promise<Ticket[]> {
    return Array.from(this.tickets.values())
      .filter((t) => (!params?.userId ? true : t.createdByUserId === params.userId))
      .filter((t) => (!params?.status ? true : t.status === params.status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ allMessages: _msgs, ...rest }) => ({ ...rest }));
  }

  async createTicket(input: { userId: string; body: CreateTicketBody }): Promise<Ticket> {
    if (input.body.bookingId) {
      const booking = this.bookings.get(input.body.bookingId);
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.customerId !== input.userId && booking.providerId !== input.userId) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this booking');
      }
    }

    const nowIso = new Date().toISOString();
    const ticketId = randomUUID();
    const initialMsg: TicketMessage = {
      id: randomUUID(),
      ticketId,
      senderUserId: input.userId,
      isInternalNote: false,
      body: input.body.message,
      createdAt: nowIso,
    };

    const ticket: Ticket & { allMessages: TicketMessage[] } = {
      id: ticketId,
      bookingId: input.body.bookingId ?? null,
      createdByUserId: input.userId,
      assignedAdminId: null,
      subject: input.body.subject,
      status: 'open',
      priority: input.body.priority,
      createdAt: nowIso,
      allMessages: [initialMsg],
    };
    this.tickets.set(ticket.id, ticket);

    const { allMessages, ...summary } = ticket;
    return { ...summary, messages: allMessages.map((m) => ({ ...m })) };
  }

  async getTicketDetail(input: {
    ticketId: string;
    includeInternalNotes: boolean;
  }): Promise<Ticket | null> {
    const ticket = this.tickets.get(input.ticketId);
    if (!ticket) return null;
    const { allMessages, ...summary } = ticket;
    const messages = allMessages
      .filter((m) => input.includeInternalNotes || !m.isInternalNote)
      .map((m) => ({ ...m }));
    return { ...summary, messages };
  }

  async addTicketMessage(input: {
    ticketId: string;
    senderUserId: string;
    body: string;
    isInternalNote: boolean;
  }): Promise<TicketMessage> {
    const ticket = this.tickets.get(input.ticketId);
    if (!ticket) {
      throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
    }
    const msg: TicketMessage = {
      id: randomUUID(),
      ticketId: ticket.id,
      senderUserId: input.senderUserId,
      isInternalNote: input.isInternalNote,
      body: input.body,
      createdAt: new Date().toISOString(),
    };
    ticket.allMessages.push(msg);
    return { ...msg };
  }

  async assignTicket(input: { ticketId: string; adminUserId: string }): Promise<Ticket> {
    const ticket = this.tickets.get(input.ticketId);
    if (!ticket) {
      throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
    }
    ticket.assignedAdminId = input.adminUserId;
    if (ticket.status === 'open') {
      ticket.status = 'in_progress';
    }
    const { allMessages: _msgs, ...summary } = ticket;
    return { ...summary };
  }

  async updateTicketStatus(input: { ticketId: string; status: TicketStatus }): Promise<Ticket> {
    const ticket = this.tickets.get(input.ticketId);
    if (!ticket) {
      throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
    }
    ticket.status = input.status;
    const { allMessages: _msgs, ...summary } = ticket;
    return { ...summary };
  }

  async executeTicketAction(input: {
    ticketId: string;
    actorAdminId: string;
    body: CreateTicketActionBody;
  }): Promise<{ success: boolean; referenceId: string | null }> {
    const ticket = this.tickets.get(input.ticketId);
    if (!ticket) {
      throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
    }

    let referenceId: string | null = null;
    const booking = ticket.bookingId ? this.bookings.get(ticket.bookingId) : undefined;

    switch (input.body.actionType) {
      case 'manual_refund': {
        if (!booking) {
          throw new HttpError(
            400,
            'BOOKING_REQUIRED',
            'Ticket must be linked to a booking for refund',
          );
        }
        const amountPaise = input.body.amountPaise ?? booking.totalPaise;
        const refund = await this.createRefund({
          bookingId: booking.id,
          amountPaise,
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

    this.ticketActions.push({
      id: randomUUID(),
      ticketId: ticket.id,
      actionType: input.body.actionType,
      referenceId,
      actorAdminId: input.actorAdminId,
      createdAt: new Date(),
    });
    return { success: true, referenceId };
  }

  // Step 9–10 — Offers, Reports, Settings, Campaigns & DPDP

  async getDashboardSummary(): Promise<DashboardSummary> {
    const today = new Date().toISOString().slice(0, 10);
    const todayBookingsByStatus: Record<string, number> = {};
    let unassignedJobs = 0;

    for (const b of this.bookings.values()) {
      if (b.slotDate === today || b.createdAt.toISOString().slice(0, 10) === today) {
        todayBookingsByStatus[b.status] = (todayBookingsByStatus[b.status] ?? 0) + 1;
      }
      if (b.providerId === null && ['requested', 'confirmed'].includes(b.status)) {
        unassignedJobs += 1;
      }
    }

    const activeProviders = (await this.authStore.listProviders('active')).length;
    const openTickets = Array.from(this.tickets.values()).filter((t) =>
      ['open', 'in_progress'].includes(t.status),
    ).length;
    const openSosAlerts = Array.from(this.sosAlerts.values()).filter((s) =>
      ['open', 'acknowledged'].includes(s.status),
    ).length;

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
    const cashByBooking = new Map<string, number>();
    for (const p of this.payments.values()) {
      if (p.method === 'cash') {
        cashByBooking.set(p.bookingId, (cashByBooking.get(p.bookingId) ?? 0) + p.amountPaise);
      }
    }

    const groups = new Map<string, ReportSummaryRow>();
    for (const b of this.bookings.values()) {
      if (params?.fromDate && b.slotDate < params.fromDate) continue;
      if (params?.toDate && b.slotDate > params.toDate) continue;

      const areaName = this.areas.get(b.areaId)?.name ?? 'Unknown Area';
      const categoryName = this.categories.get(b.categoryId)?.nameEn ?? 'Unknown Category';
      const key = `${b.slotDate}::${b.areaId}::${b.categoryId}`;
      const row = groups.get(key) ?? {
        summaryDate: b.slotDate,
        areaName,
        categoryName,
        totalBookings: 0,
        completedBookings: 0,
        cancelledBookings: 0,
        totalValuePaise: 0,
        commissionPaise: 0,
        cashCollectedPaise: 0,
      };

      row.totalBookings += 1;
      if (b.status === 'completed') {
        row.completedBookings += 1;
        row.commissionPaise += b.commissionPaise;
      }
      if (b.status === 'cancelled') {
        row.cancelledBookings += 1;
      } else {
        row.totalValuePaise += b.totalPaise;
      }
      row.cashCollectedPaise += cashByBooking.get(b.id) ?? 0;
      groups.set(key, row);
    }

    return Array.from(groups.values()).sort(
      (a, b) =>
        b.summaryDate.localeCompare(a.summaryDate) ||
        a.areaName.localeCompare(b.areaName) ||
        a.categoryName.localeCompare(b.categoryName),
    );
  }

  async listOffers(): Promise<Coupon[]> {
    const now = new Date();
    return Array.from(this.coupons.values())
      .filter((c) => c.isActive && c.startsAt <= now && c.expiresAt >= now)
      .map((c) => ({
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
    if (this.coupons.has(code)) {
      throw new HttpError(409, 'COUPON_CODE_EXISTS', `Coupon code ${code} already exists`);
    }
    const startsAt = new Date(input.startsAt);
    const expiresAt = new Date(input.expiresAt);
    if (expiresAt <= startsAt) {
      throw new HttpError(400, 'INVALID_COUPON_DATES', 'expiresAt must be after startsAt');
    }

    const saved: CouponCandidate & { id: string; code: string } = {
      id: randomUUID(),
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
    };
    this.coupons.set(code, saved);
    return {
      id: saved.id,
      code: saved.code,
      discountType: saved.discountType,
      value: saved.value,
      maxDiscountPaise: saved.maxDiscountPaise,
      minOrderPaise: saved.minOrderPaise,
      perUserLimit: saved.perUserLimit,
      totalLimit: saved.totalLimit,
      startsAt: saved.startsAt.toISOString(),
      expiresAt: saved.expiresAt.toISOString(),
      isActive: saved.isActive,
    };
  }

  async listCoupons(): Promise<Coupon[]> {
    return Array.from(this.coupons.values()).map((c) => ({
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
    const rows = Array.from(this.systemSettings.entries()).map(([key, value]) => ({ key, value }));
    return parsePlatformSettings(rows);
  }

  async updateSettings(input: Partial<PlatformSettings>): Promise<PlatformSettings> {
    if (input.cancellationFreeWindowMinutes !== undefined) {
      this.systemSettings.set(
        SETTINGS_KEYS.cancellationFreeWindowMinutes,
        String(input.cancellationFreeWindowMinutes),
      );
    }
    if (input.defaultCommissionBps !== undefined) {
      this.systemSettings.set(
        SETTINGS_KEYS.defaultCommissionBps,
        String(input.defaultCommissionBps),
      );
    }
    if (input.silverMinJobs !== undefined) {
      this.systemSettings.set(SETTINGS_KEYS.silverMinJobs, String(input.silverMinJobs));
    }
    if (input.silverMinRating !== undefined) {
      this.systemSettings.set(SETTINGS_KEYS.silverMinRating, String(input.silverMinRating));
    }
    if (input.goldMinJobs !== undefined) {
      this.systemSettings.set(SETTINGS_KEYS.goldMinJobs, String(input.goldMinJobs));
    }
    if (input.goldMinRating !== undefined) {
      this.systemSettings.set(SETTINGS_KEYS.goldMinRating, String(input.goldMinRating));
    }
    return this.getSettings();
  }

  async createConsentRecord(input: {
    userId: string;
    policyType: 'terms' | 'privacy' | 'marketing';
    policyVersion: string;
    ip?: string | null;
  }): Promise<ConsentRecordDto> {
    const record: ConsentRecordDto = {
      id: randomUUID(),
      userId: input.userId,
      policyType: input.policyType,
      policyVersion: input.policyVersion,
      acceptedAt: new Date().toISOString(),
      ip: input.ip ?? null,
    };
    this.consentRecords.push(record);
    return { ...record };
  }

  async createDataRequest(input: {
    userId: string;
    requestType: 'export' | 'delete';
  }): Promise<DataRequest> {
    const record: DataRequest = {
      id: randomUUID(),
      userId: input.userId,
      requestType: input.requestType,
      status: input.requestType === 'export' ? 'completed' : 'requested',
      createdAt: new Date().toISOString(),
    };
    this.dataRequests.set(record.id, record);
    return { ...record };
  }

  async listCampaignRecipientUserIds(params: {
    targetRole?: 'customer' | 'provider';
    areaId?: string;
  }): Promise<string[]> {
    const ids = new Set<string>();
    if (!params.targetRole || params.targetRole === 'provider') {
      const providers = await this.authStore.listProviders('active');
      for (const { user } of providers) {
        if (params.areaId && !(this.providerAreas.get(user.id) ?? []).includes(params.areaId)) {
          continue;
        }
        ids.add(user.id);
      }
    }
    if (!params.targetRole || params.targetRole === 'customer') {
      for (const addr of this.addresses.values()) {
        if (!params.areaId || addr.areaId === params.areaId) {
          ids.add(addr.customerId);
        }
      }
      for (const b of this.bookings.values()) {
        if (!params.areaId || b.areaId === params.areaId) {
          ids.add(b.customerId);
        }
      }
    }
    return Array.from(ids);
  }
}
