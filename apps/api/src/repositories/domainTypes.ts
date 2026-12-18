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
import type { InvoicePdfData } from '../services/invoice.js';

export interface StoredFileRecord {
  id: string;
  ownerUserId: string;
  visibility: FileVisibility;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}

export interface ProviderBankAccountInputEncrypted {
  accountHolder: string;
  accountNumberEncrypted: string;
  accountLast4: string;
  ifsc: string;
  upiIdEncrypted: string | null;
}

export interface LiveMapProvider {
  providerId: string;
  fullName: string;
  isOnline: boolean;
  lat: number | null;
  lng: number | null;
  recordedAt: string | null;
  activeBookingId: string | null;
}

export interface ConsentRecordDto {
  id: string;
  userId: string;
  policyType: 'terms' | 'privacy' | 'marketing';
  policyVersion: string;
  acceptedAt: string;
  ip: string | null;
}

export interface DomainStore {
  // Step 2 — Areas, Catalog, Rate Cards, Banners & Files
  checkAreaByPincode(pincode: string): Promise<AreaCheckResponse>;
  checkAreaByCity(city: string): Promise<AreaCheckResponse>;
  listServiceAreas(): Promise<ServiceArea[]>;
  getServiceAreaById(id: string): Promise<ServiceArea | null>;
  createServiceArea(input: CreateServiceAreaBody): Promise<ServiceArea>;
  updateServiceArea(id: string, input: UpdateServiceAreaBody): Promise<ServiceArea | null>;
  addAreaPincode(
    input: CreateAreaPincodeBody,
  ): Promise<{ id: string; areaId: string; pincode: string; isActive: boolean }>;
  removeAreaPincode(areaId: string, pincode: string): Promise<boolean>;

  listCategories(activeOnly?: boolean): Promise<Category[]>;
  getCategoryById(id: string): Promise<Category | null>;
  createCategory(input: CreateCategoryBody): Promise<Category>;
  updateCategory(id: string, input: Partial<CreateCategoryBody>): Promise<Category | null>;

  listServices(params: {
    categoryId?: string;
    areaId?: string;
    activeOnly?: boolean;
  }): Promise<ServiceSummary[]>;
  getServiceDetail(id: string, areaId?: string): Promise<ServiceDetail | null>;
  searchServices(q: string, areaId?: string): Promise<ServiceSummary[]>;
  createService(input: CreateServiceBody): Promise<ServiceDetail>;
  updateService(id: string, input: UpdateServiceBody): Promise<ServiceDetail | null>;
  createServiceOption(serviceId: string, input: CreateServiceOptionBody): Promise<ServiceOption>;
  upsertServicePrice(input: UpsertServicePriceBody): Promise<ServicePrice>;

  listRateCardItems(categoryId?: string, activeOnly?: boolean): Promise<RateCardItem[]>;
  createRateCardItem(input: CreateRateCardItemBody): Promise<RateCardItem>;
  listAvailableProviders(params: {
    areaId: string;
    categoryId: string;
    serviceIds?: string[];
    slotDate?: string;
    slotStart?: string;
    lat?: number;
    lng?: number;
  }): Promise<AvailableProviderSummary[]>;

  listBanners(areaId?: string, activeOnly?: boolean): Promise<Banner[]>;
  createBanner(input: CreateBannerBody): Promise<Banner>;

  createFileRecord(input: {
    id: string;
    ownerUserId: string;
    visibility: FileVisibility;
    storageKey: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<StoredFileRecord>;
  findFileById(id: string): Promise<StoredFileRecord | null>;

  // Step 3 — Provider KYC, Device Tokens & Notifications
  getProviderStatus(providerId: string): Promise<ProviderStatusResponse | null>;
  updateProviderPreferences(
    providerId: string,
    input: {
      areaIds: string[];
      categoryIds: string[];
      bankAccount?: ProviderBankAccountInputEncrypted;
    },
  ): Promise<ProviderStatusResponse>;
  upsertProviderDocument(input: {
    providerId: string;
    docType: ProviderDocType;
    fileId: string;
    maskedNumberEncrypted: string | null;
  }): Promise<ProviderDocument>;
  submitProviderKyc(providerId: string): Promise<ProviderStatusResponse>;
  listProviderServiceOfferings(providerId: string): Promise<ProviderServiceCatalogItem[]>;
  upsertProviderServiceOfferings(
    providerId: string,
    offerings: UpsertProviderServiceItem[],
  ): Promise<ProviderServiceCatalogItem[]>;

  listAdminProviders(status?: ProviderOnboardingStatus): Promise<AdminProviderSummary[]>;
  reviewProviderDocument(input: {
    providerId: string;
    docId: string;
    decision: 'approved' | 'rejected';
    rejectionReason?: string | null;
    reviewerUserId: string;
  }): Promise<ProviderDocument>;
  activateProvider(input: {
    providerId: string;
    actorUserId: string;
    reason?: string;
  }): Promise<ProviderStatusResponse>;
  suspendProvider(input: {
    providerId: string;
    actorUserId: string;
    reason?: string;
  }): Promise<ProviderStatusResponse>;

  registerDeviceToken(input: {
    userId: string;
    platform: DevicePlatform;
    fcmToken: string;
  }): Promise<void>;
  listUserDeviceTokens(userId: string): Promise<string[]>;
  createNotification(input: {
    userId: string;
    channel: 'push' | 'in_app';
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }): Promise<NotificationItem>;
  listNotifications(userId: string): Promise<NotificationItem[]>;
  markNotificationRead(userId: string, notificationId: string): Promise<NotificationItem | null>;

  // Step 4 — Addresses, Slots & Bookings
  listAddresses(customerId: string): Promise<Address[]>;
  getAddressById(id: string): Promise<Address | null>;
  createAddress(customerId: string, input: CreateAddressBody): Promise<Address>;
  updateAddress(
    customerId: string,
    id: string,
    input: Partial<CreateAddressBody>,
  ): Promise<Address | null>;
  deleteAddress(customerId: string, id: string): Promise<boolean>;

  listSlotRules(): Promise<SlotRule[]>;
  createSlotRule(input: CreateSlotRuleBody): Promise<SlotRule>;
  listAvailableSlots(areaId: string, categoryId: string, date: string): Promise<AvailableSlot[]>;

  createBooking(input: {
    customerId: string;
    createdByAdminId?: string | null;
    body: CreateBookingBody;
  }): Promise<BookingDetail>;
  listCustomerBookings(customerId: string): Promise<BookingSummary[]>;
  listAdminBookings(status?: BookingStatus): Promise<BookingSummary[]>;
  getBookingDetail(bookingId: string, viewerRole?: PrimaryRole): Promise<BookingDetail | null>;
  cancelBooking(input: {
    bookingId: string;
    actorUserId: string;
    reason: string;
    allowAnyCustomer?: boolean;
  }): Promise<BookingDetail>;
  rescheduleBooking(input: {
    bookingId: string;
    actorUserId: string;
    slotDate: string;
    slotStart: string;
    slotEnd: string;
  }): Promise<BookingDetail>;
  requestBookingReassign(input: {
    bookingId: string;
    actorUserId: string;
    reason?: string;
    excludeCurrentProvider: boolean;
  }): Promise<{ booking: BookingDetail; previousProviderId: string | null }>;

  // Step 5 — Dispatch & Matching
  setProviderOnline(providerId: string, isOnline: boolean): Promise<{ isOnline: boolean }>;
  dispatchBooking(
    bookingId: string,
    options?: { excludeProviderIds?: string[] },
  ): Promise<{ offeredProviderIds: string[] }>;
  listProviderJobs(providerId: string): Promise<ProviderJobSummary[]>;
  getProviderJobDetail(providerId: string, bookingId: string): Promise<BookingDetail>;
  acceptProviderJob(providerId: string, bookingId: string): Promise<BookingDetail>;
  declineProviderJob(providerId: string, bookingId: string): Promise<{ success: boolean }>;
  listProviderSchedule(providerId: string): Promise<ProviderJobSummary[]>;
  listUnassignedBookings(): Promise<BookingSummary[]>;
  adminAssignBooking(input: {
    bookingId: string;
    providerId: string;
    actorUserId: string;
    reason?: string;
  }): Promise<{ booking: BookingDetail; previousProviderId: string | null }>;

  // Step 6 — Execution, Tracking & Safety
  updateJobStatus(input: {
    bookingId: string;
    providerId: string;
    body: JobStatusUpdateBody;
  }): Promise<BookingDetail>;
  recordLocationPing(input: {
    providerId: string;
    bookingId: string;
    lat: number;
    lng: number;
    recordedAt?: Date;
  }): Promise<{ success: boolean }>;
  listBookingExtras(bookingId: string): Promise<BookingExtra[]>;
  addBookingExtra(input: {
    bookingId: string;
    providerId: string;
    body: CreateBookingExtraBody;
  }): Promise<BookingExtra>;
  respondBookingExtra(input: {
    bookingId: string;
    extraId: string;
    customerId: string;
    decision: 'approved' | 'rejected';
  }): Promise<BookingExtra>;
  createSosAlert(input: {
    bookingId: string;
    userId: string;
    lat: number;
    lng: number;
    note?: string;
  }): Promise<SosAlert>;
  listSosAlerts(): Promise<SosAlert[]>;
  resolveSosAlert(input: {
    sosId: string;
    resolverUserId: string;
    status?: 'acknowledged' | 'resolved';
  }): Promise<SosAlert>;
  listChecklists(serviceId?: string): Promise<Checklist[]>;
  upsertChecklist(input: CreateChecklistBody): Promise<Checklist>;
  listLiveMapProviders(): Promise<LiveMapProvider[]>;
  purgeOldLocationPings(retentionDays?: number): Promise<{ deletedCount: number }>;

  // Step 7 — Payments, Ledger, Invoices & Payouts
  recordProviderPayment(input: {
    bookingId: string;
    providerId: string;
    method: 'cash' | 'upi';
    amountPaise: number;
  }): Promise<PaymentRecord>;
  confirmCustomerPayment(input: { bookingId: string; customerId: string }): Promise<PaymentRecord>;
  getProviderEarnings(providerId: string): Promise<ProviderEarningsResponse>;
  getBookingInvoice(bookingId: string): Promise<Invoice | null>;
  getBookingInvoicePdfData(bookingId: string): Promise<InvoicePdfData | null>;
  listBookingLedgerEntries(bookingId: string): Promise<LedgerEntry[]>;
  runPayout(input: { periodStart: Date; periodEnd: Date }): Promise<PayoutSummary>;
  listPayouts(): Promise<PayoutSummary[]>;
  getPayoutById(payoutId: string): Promise<PayoutSummary | null>;
  markPayoutPaid(input: {
    payoutId: string;
    bankReference: string;
    actorUserId: string;
  }): Promise<PayoutSummary>;
  createCashSettlement(input: {
    providerId: string;
    amountPaise: number;
    reference: string;
    recordedBy: string;
  }): Promise<CashSettlement>;
  createRefund(input: {
    bookingId: string;
    amountPaise: number;
    reason: string;
    processedBy: string;
    method?: 'manual' | 'gateway';
    reference?: string;
  }): Promise<Refund>;

  // Step 8 — Ratings, Tiers & Support
  createRating(input: {
    bookingId: string;
    customerId: string;
    body: CreateRatingBody;
  }): Promise<Rating>;
  listRatings(providerId?: string): Promise<Rating[]>;
  moderateRating(input: { ratingId: string; isHidden: boolean }): Promise<Rating>;
  recalculateProviderTiers(): Promise<{ updatedCount: number }>;
  listTickets(params?: { userId?: string; status?: TicketStatus }): Promise<Ticket[]>;
  createTicket(input: { userId: string; body: CreateTicketBody }): Promise<Ticket>;
  getTicketDetail(input: {
    ticketId: string;
    includeInternalNotes: boolean;
  }): Promise<Ticket | null>;
  addTicketMessage(input: {
    ticketId: string;
    senderUserId: string;
    body: string;
    isInternalNote: boolean;
  }): Promise<TicketMessage>;
  assignTicket(input: { ticketId: string; adminUserId: string }): Promise<Ticket>;
  updateTicketStatus(input: { ticketId: string; status: TicketStatus }): Promise<Ticket>;
  executeTicketAction(input: {
    ticketId: string;
    actorAdminId: string;
    body: CreateTicketActionBody;
  }): Promise<{ success: boolean; referenceId: string | null }>;

  // Step 9–10 — Offers, Reports, Settings, Campaigns & DPDP
  getDashboardSummary(): Promise<DashboardSummary>;
  getBusinessReportSummary(params?: {
    fromDate?: string;
    toDate?: string;
  }): Promise<ReportSummaryRow[]>;
  listOffers(): Promise<Coupon[]>;
  createCoupon(input: CreateCouponBody): Promise<Coupon>;
  listCoupons(): Promise<Coupon[]>;
  getSettings(): Promise<PlatformSettings>;
  updateSettings(input: Partial<PlatformSettings>): Promise<PlatformSettings>;
  createConsentRecord(input: {
    userId: string;
    policyType: 'terms' | 'privacy' | 'marketing';
    policyVersion: string;
    ip?: string | null;
  }): Promise<ConsentRecordDto>;
  createDataRequest(input: {
    userId: string;
    requestType: 'export' | 'delete';
  }): Promise<DataRequest>;
  listCampaignRecipientUserIds(params: {
    targetRole?: 'customer' | 'provider';
    areaId?: string;
  }): Promise<string[]>;
}
