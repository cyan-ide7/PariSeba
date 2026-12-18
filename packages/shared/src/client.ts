import {
  AdminLoginBody,
  AdminLoginResponse,
  AdminLoginResponseSchema,
  AdminUserListResponse,
  AdminUserListResponseSchema,
  AdminUserResponse,
  AdminUserResponseSchema,
  AuditLogListResponse,
  AuditLogListResponseSchema,
  CreateAdminUserBody,
  UpdateAdminUserBody,
} from './admin.js';
import {
  AuthConfigResponse,
  AuthConfigResponseSchema,
  AuthTokensResponse,
  AuthTokensResponseSchema,
  FirebaseAuthVerifyBody,
  LogoutBody,
  LogoutResponse,
  LogoutResponseSchema,
  MeResponse,
  MeResponseSchema,
  OtpRequestBody,
  OtpRequestResponse,
  OtpRequestResponseSchema,
  OtpVerifyBody,
  OtpVerifyResponse,
  OtpVerifyResponseSchema,
  RefreshTokenBody,
  UpdateMeBody,
} from './auth.js';
import {
  Address,
  AddressSchema,
  AdminAssignBookingBody,
  AvailableSlot,
  AvailableSlotSchema,
  BookingDetail,
  BookingDetailSchema,
  BookingExtra,
  BookingExtraSchema,
  BookingSummary,
  BookingSummarySchema,
  CancelBookingBody,
  Checklist,
  ChecklistSchema,
  CreateAddressBody,
  CreateBookingBody,
  CreateBookingExtraBody,
  CreateChecklistBody,
  CreateSlotRuleBody,
  CreateSosBody,
  JobStatusUpdateBody,
  LocationPingBody,
  ReassignRequestBody,
  RescheduleBookingBody,
  RespondBookingExtraBody,
  SlotRule,
  SlotRuleSchema,
  SosAlert,
  SosAlertSchema,
} from './bookings.js';
import {
  AreaCheckResponse,
  AreaCheckResponseSchema,
  Banner,
  BannerSchema,
  Category,
  CategorySchema,
  CreateAreaPincodeBody,
  CreateBannerBody,
  CreateCategoryBody,
  CreateRateCardItemBody,
  CreateServiceAreaBody,
  CreateServiceBody,
  CreateServiceOptionBody,
  FileRecord,
  FileRecordSchema,
  GeoPlace,
  GeoPlaceSchema,
  GeoReverseResponse,
  GeoReverseResponseSchema,
  GeoValidateCityResponse,
  GeoValidateCityResponseSchema,
  GeoValidatePincodeResponse,
  GeoValidatePincodeResponseSchema,
  ProviderServiceCatalogItem,
  ProviderServiceCatalogItemSchema,
  RateCardItem,
  RateCardItemSchema,
  ServiceArea,
  ServiceAreaSchema,
  ServiceDetail,
  ServiceDetailSchema,
  ServiceOption,
  ServiceOptionSchema,
  ServicePrice,
  ServicePriceSchema,
  ServiceSummary,
  ServiceSummarySchema,
  UpdateServiceAreaBody,
  UploadFileBody,
  UpsertProviderServicesBody,
  UpsertServicePriceBody,
} from './catalog.js';
import {
  Coupon,
  CouponSchema,
  CreateCouponBody,
  CreateRatingBody,
  CreateTicketActionBody,
  CreateTicketBody,
  CreateTicketMessageBody,
  DashboardSummary,
  DashboardSummarySchema,
  DataRequest,
  DataRequestSchema,
  ModerateRatingBody,
  PlatformSettings,
  PlatformSettingsSchema,
  Rating,
  RatingSchema,
  ReportSummaryRow,
  ReportSummaryRowSchema,
  Ticket,
  TicketMessage,
  TicketMessageSchema,
  TicketSchema,
  TicketStatus,
} from './engagement.js';
import { ApiClientError, ApiErrorSchema } from './errors.js';
import {
  CashSettlement,
  CashSettlementSchema,
  CreateCashSettlementBody,
  CreateRefundBody,
  Invoice,
  InvoiceSchema,
  MarkPayoutPaidBody,
  PaymentRecord,
  PaymentRecordSchema,
  PayoutSummary,
  PayoutSummarySchema,
  RecordPaymentBody,
  Refund,
  RefundSchema,
  RunPayoutBody,
} from './finance.js';
import { HealthResponse, HealthResponseSchema } from './health.js';
import {
  AdminProviderSummary,
  AdminProviderSummarySchema,
  AvailableProviderSummary,
  AvailableProviderSummarySchema,
  NotificationItem,
  NotificationSchema,
  ProviderAdminActionBody,
  ProviderDocument,
  ProviderDocumentSchema,
  ProviderEarningsResponse,
  ProviderEarningsResponseSchema,
  ProviderJobSummary,
  ProviderJobSummarySchema,
  ProviderOnlineBody,
  ProviderPreferencesBody,
  ProviderStatusResponse,
  ProviderStatusResponseSchema,
  RegisterDeviceTokenBody,
  ReviewProviderDocumentBody,
  SubmitProviderKycBody,
  UploadProviderDocumentBody,
} from './provider.js';
import { z } from 'zod';

export interface ApiClientOptions {
  fetchImpl?: typeof fetch;
  getHeaders?: () => Record<string, string> | Promise<Record<string, string>>;
}

export class ParisevaApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly getHeaders?: ApiClientOptions['getHeaders'];

  constructor(baseUrl: string, options: ApiClientOptions = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.getHeaders = options.getHeaders;
  }

  async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const customHeaders = this.getHeaders ? await this.getHeaders() : {};
    const headers = new Headers(init.headers);

    for (const [key, value] of Object.entries(customHeaders)) {
      headers.set(key, value);
    }

    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers,
    });

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const body: unknown = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      const parsedError = ApiErrorSchema.safeParse(body);
      if (parsedError.success) {
        throw new ApiClientError(response.status, parsedError.data);
      }
      throw new ApiClientError(response.status, {
        code: 'HTTP_ERROR',
        message: typeof body === 'string' && body.length > 0 ? body : response.statusText,
      });
    }

    return body as T;
  }

  // Step 0: Health
  async getHealth(): Promise<HealthResponse> {
    return HealthResponseSchema.parse(await this.request('/v1/health'));
  }

  // Step 1: Auth, Me & Admin Users
  async getAuthConfig(): Promise<AuthConfigResponse> {
    return AuthConfigResponseSchema.parse(await this.request('/v1/auth/config'));
  }

  async requestOtp(body: OtpRequestBody): Promise<OtpRequestResponse> {
    return OtpRequestResponseSchema.parse(
      await this.request('/v1/auth/otp/request', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async verifyOtp(body: OtpVerifyBody): Promise<OtpVerifyResponse> {
    return OtpVerifyResponseSchema.parse(
      await this.request('/v1/auth/otp/verify', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async verifyFirebaseAuth(body: FirebaseAuthVerifyBody): Promise<OtpVerifyResponse> {
    return OtpVerifyResponseSchema.parse(
      await this.request('/v1/auth/firebase/verify', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async refreshTokens(body: RefreshTokenBody): Promise<AuthTokensResponse> {
    return AuthTokensResponseSchema.parse(
      await this.request('/v1/auth/refresh', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async logout(body: LogoutBody): Promise<LogoutResponse> {
    return LogoutResponseSchema.parse(
      await this.request('/v1/auth/logout', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async getMe(): Promise<MeResponse> {
    return MeResponseSchema.parse(await this.request('/v1/me'));
  }

  async updateMe(body: UpdateMeBody): Promise<MeResponse> {
    return MeResponseSchema.parse(
      await this.request('/v1/me', { method: 'PATCH', body: JSON.stringify(body) }),
    );
  }

  async adminLogin(body: AdminLoginBody): Promise<AdminLoginResponse> {
    return AdminLoginResponseSchema.parse(
      await this.request('/v1/admin/auth/login', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async listAdminUsers(page = 1, limit = 20): Promise<AdminUserListResponse> {
    return AdminUserListResponseSchema.parse(
      await this.request(`/v1/admin/users?page=${page}&limit=${limit}`),
    );
  }

  async createAdminUser(body: CreateAdminUserBody): Promise<AdminUserResponse> {
    return AdminUserResponseSchema.parse(
      await this.request('/v1/admin/users', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async updateAdminUser(id: string, body: UpdateAdminUserBody): Promise<AdminUserResponse> {
    return AdminUserResponseSchema.parse(
      await this.request(`/v1/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    );
  }

  async listAuditLogs(page = 1, limit = 20): Promise<AuditLogListResponse> {
    return AuditLogListResponseSchema.parse(
      await this.request(`/v1/admin/audit-logs?page=${page}&limit=${limit}`),
    );
  }

  // Step 2: Areas, Catalog, Rate Cards, Banners & Files
  async listActiveAreas(): Promise<ServiceArea[]> {
    return z.array(ServiceAreaSchema).parse(await this.request('/v1/areas'));
  }

  async checkArea(pincode: string): Promise<AreaCheckResponse> {
    return AreaCheckResponseSchema.parse(
      await this.request(`/v1/areas/check?pincode=${encodeURIComponent(pincode)}`),
    );
  }

  async checkAreaByCity(city: string): Promise<AreaCheckResponse> {
    return AreaCheckResponseSchema.parse(
      await this.request(`/v1/areas/check?city=${encodeURIComponent(city)}`),
    );
  }

  async geoSearch(q: string): Promise<GeoPlace[]> {
    return z
      .array(GeoPlaceSchema)
      .parse(await this.request(`/v1/geo/search?q=${encodeURIComponent(q)}`));
  }

  async geoReverse(lat: number, lng: number): Promise<GeoReverseResponse> {
    return GeoReverseResponseSchema.parse(
      await this.request(`/v1/geo/reverse?lat=${lat}&lng=${lng}`),
    );
  }

  async geoValidateCity(city: string): Promise<GeoValidateCityResponse> {
    return GeoValidateCityResponseSchema.parse(
      await this.request(`/v1/geo/validate-city?q=${encodeURIComponent(city)}`),
    );
  }

  async geoValidatePincode(pincode: string, city?: string): Promise<GeoValidatePincodeResponse> {
    const qs = new URLSearchParams({ pincode });
    if (city) qs.set('city', city);
    return GeoValidatePincodeResponseSchema.parse(
      await this.request(`/v1/geo/validate-pincode?${qs.toString()}`),
    );
  }

  async listCategories(): Promise<Category[]> {
    return z.array(CategorySchema).parse(await this.request('/v1/catalog/categories'));
  }

  async listServices(params?: { categoryId?: string; areaId?: string }): Promise<ServiceSummary[]> {
    const query = new URLSearchParams();
    if (params?.categoryId) query.set('categoryId', params.categoryId);
    if (params?.areaId) query.set('areaId', params.areaId);
    const qs = query.toString();
    return z
      .array(ServiceSummarySchema)
      .parse(await this.request(`/v1/catalog/services${qs ? `?${qs}` : ''}`));
  }

  async getServiceDetail(id: string, areaId?: string): Promise<ServiceDetail> {
    const qs = areaId ? `?areaId=${encodeURIComponent(areaId)}` : '';
    return ServiceDetailSchema.parse(await this.request(`/v1/catalog/services/${id}${qs}`));
  }

  async searchCatalog(q: string, areaId?: string): Promise<ServiceSummary[]> {
    const query = new URLSearchParams({ q });
    if (areaId) query.set('areaId', areaId);
    return z
      .array(ServiceSummarySchema)
      .parse(await this.request(`/v1/catalog/search?${query.toString()}`));
  }

  async listBanners(areaId?: string): Promise<Banner[]> {
    const qs = areaId ? `?areaId=${encodeURIComponent(areaId)}` : '';
    return z.array(BannerSchema).parse(await this.request(`/v1/banners${qs}`));
  }

  async listRateCardItems(categoryId?: string): Promise<RateCardItem[]> {
    const qs = categoryId ? `?categoryId=${encodeURIComponent(categoryId)}` : '';
    return z.array(RateCardItemSchema).parse(await this.request(`/v1/catalog/rate-card${qs}`));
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
    const query = new URLSearchParams({
      areaId: params.areaId,
      categoryId: params.categoryId,
    });
    if (params.serviceIds && params.serviceIds.length > 0) {
      query.set('serviceIds', params.serviceIds.join(','));
    }
    if (params.slotDate) query.set('slotDate', params.slotDate);
    if (params.slotStart) query.set('slotStart', params.slotStart);
    if (params.lat !== undefined) query.set('lat', String(params.lat));
    if (params.lng !== undefined) query.set('lng', String(params.lng));
    return z
      .array(AvailableProviderSummarySchema)
      .parse(await this.request(`/v1/catalog/providers?${query.toString()}`));
  }

  async uploadFile(body: UploadFileBody): Promise<FileRecord> {
    return FileRecordSchema.parse(
      await this.request('/v1/files', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async adminListAreas(): Promise<ServiceArea[]> {
    return z.array(ServiceAreaSchema).parse(await this.request('/v1/admin/areas'));
  }

  async adminCreateArea(body: CreateServiceAreaBody): Promise<ServiceArea> {
    return ServiceAreaSchema.parse(
      await this.request('/v1/admin/areas', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async adminUpdateArea(id: string, body: UpdateServiceAreaBody): Promise<ServiceArea> {
    return ServiceAreaSchema.parse(
      await this.request(`/v1/admin/areas/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    );
  }

  async adminAddPincode(body: CreateAreaPincodeBody): Promise<{ id: string; pincode: string }> {
    return this.request('/v1/admin/pincodes', { method: 'POST', body: JSON.stringify(body) });
  }

  async adminRemoveAreaPincode(areaId: string, pincode: string): Promise<{ success: boolean }> {
    return this.request(`/v1/admin/areas/${areaId}/pincodes/${encodeURIComponent(pincode)}`, {
      method: 'DELETE',
    });
  }

  async adminCreateCategory(body: CreateCategoryBody): Promise<Category> {
    return CategorySchema.parse(
      await this.request('/v1/admin/categories', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async adminCreateService(body: CreateServiceBody): Promise<ServiceDetail> {
    return ServiceDetailSchema.parse(
      await this.request('/v1/admin/services', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async adminCreateServiceOption(
    serviceId: string,
    body: CreateServiceOptionBody,
  ): Promise<ServiceOption> {
    return ServiceOptionSchema.parse(
      await this.request(`/v1/admin/services/${serviceId}/options`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async adminUpsertServicePrice(body: UpsertServicePriceBody): Promise<ServicePrice> {
    return ServicePriceSchema.parse(
      await this.request('/v1/admin/service-prices', {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    );
  }

  async adminCreateRateCardItem(body: CreateRateCardItemBody): Promise<RateCardItem> {
    return RateCardItemSchema.parse(
      await this.request('/v1/admin/rate-card', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async adminCreateBanner(body: CreateBannerBody): Promise<Banner> {
    return BannerSchema.parse(
      await this.request('/v1/admin/banners', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  // Step 3: Provider KYC & Notifications
  async getProviderStatus(): Promise<ProviderStatusResponse> {
    return ProviderStatusResponseSchema.parse(await this.request('/v1/provider/status'));
  }

  async updateProviderPreferences(body: ProviderPreferencesBody): Promise<ProviderStatusResponse> {
    return ProviderStatusResponseSchema.parse(
      await this.request('/v1/provider/preferences', {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    );
  }

  async uploadProviderDocument(body: UploadProviderDocumentBody): Promise<ProviderDocument> {
    return ProviderDocumentSchema.parse(
      await this.request('/v1/provider/documents', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async submitProviderKyc(body: SubmitProviderKycBody): Promise<ProviderStatusResponse> {
    return ProviderStatusResponseSchema.parse(
      await this.request('/v1/provider/submit', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async getProviderServices(): Promise<ProviderServiceCatalogItem[]> {
    return z
      .array(ProviderServiceCatalogItemSchema)
      .parse(await this.request('/v1/provider/services'));
  }

  async updateProviderServices(
    body: UpsertProviderServicesBody,
  ): Promise<ProviderServiceCatalogItem[]> {
    return z
      .array(ProviderServiceCatalogItemSchema)
      .parse(
        await this.request('/v1/provider/services', { method: 'PUT', body: JSON.stringify(body) }),
      );
  }

  async adminListProviders(status?: string): Promise<AdminProviderSummary[]> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return z
      .array(AdminProviderSummarySchema)
      .parse(await this.request(`/v1/admin/providers${qs}`));
  }

  async adminGetProvider(id: string): Promise<ProviderStatusResponse> {
    return ProviderStatusResponseSchema.parse(await this.request(`/v1/admin/providers/${id}`));
  }

  async adminReviewProviderDocument(
    providerId: string,
    docId: string,
    body: ReviewProviderDocumentBody,
  ): Promise<ProviderDocument> {
    return ProviderDocumentSchema.parse(
      await this.request(`/v1/admin/providers/${providerId}/documents/${docId}/review`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async adminActivateProvider(
    providerId: string,
    body?: ProviderAdminActionBody,
  ): Promise<ProviderStatusResponse> {
    return ProviderStatusResponseSchema.parse(
      await this.request(`/v1/admin/providers/${providerId}/activate`, {
        method: 'POST',
        body: JSON.stringify(body ?? {}),
      }),
    );
  }

  async adminSuspendProvider(
    providerId: string,
    body?: ProviderAdminActionBody,
  ): Promise<ProviderStatusResponse> {
    return ProviderStatusResponseSchema.parse(
      await this.request(`/v1/admin/providers/${providerId}/suspend`, {
        method: 'POST',
        body: JSON.stringify(body ?? {}),
      }),
    );
  }

  async registerDeviceToken(body: RegisterDeviceTokenBody): Promise<{ success: boolean }> {
    return this.request('/v1/devices/token', { method: 'POST', body: JSON.stringify(body) });
  }

  async listNotifications(): Promise<NotificationItem[]> {
    return z.array(NotificationSchema).parse(await this.request('/v1/notifications'));
  }

  async markNotificationRead(id: string): Promise<NotificationItem> {
    return NotificationSchema.parse(
      await this.request(`/v1/notifications/${id}/read`, { method: 'POST' }),
    );
  }

  // Step 4: Addresses, Slots & Bookings
  async listAddresses(): Promise<Address[]> {
    return z.array(AddressSchema).parse(await this.request('/v1/addresses'));
  }

  async createAddress(body: CreateAddressBody): Promise<Address> {
    return AddressSchema.parse(
      await this.request('/v1/addresses', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async deleteAddress(id: string): Promise<{ success: boolean }> {
    return this.request(`/v1/addresses/${id}`, { method: 'DELETE' });
  }

  async listAvailableSlots(
    areaId: string,
    categoryId: string,
    date: string,
  ): Promise<AvailableSlot[]> {
    const qs = new URLSearchParams({ areaId, categoryId, date }).toString();
    return z.array(AvailableSlotSchema).parse(await this.request(`/v1/slots?${qs}`));
  }

  async createBooking(body: CreateBookingBody): Promise<BookingDetail> {
    return BookingDetailSchema.parse(
      await this.request('/v1/bookings', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async listBookings(): Promise<BookingSummary[]> {
    return z.array(BookingSummarySchema).parse(await this.request('/v1/bookings'));
  }

  async getBookingDetail(id: string): Promise<BookingDetail> {
    return BookingDetailSchema.parse(await this.request(`/v1/bookings/${id}`));
  }

  async cancelBooking(id: string, body: CancelBookingBody): Promise<BookingDetail> {
    return BookingDetailSchema.parse(
      await this.request(`/v1/bookings/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async rescheduleBooking(id: string, body: RescheduleBookingBody): Promise<BookingDetail> {
    return BookingDetailSchema.parse(
      await this.request(`/v1/bookings/${id}/reschedule`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async requestBookingReassign(id: string, body?: ReassignRequestBody): Promise<BookingDetail> {
    return BookingDetailSchema.parse(
      await this.request(`/v1/bookings/${id}/reassign-request`, {
        method: 'POST',
        body: JSON.stringify(body ?? {}),
      }),
    );
  }

  async adminListSlotRules(): Promise<SlotRule[]> {
    return z.array(SlotRuleSchema).parse(await this.request('/v1/admin/slot-rules'));
  }

  async adminCreateSlotRule(body: CreateSlotRuleBody): Promise<SlotRule> {
    return SlotRuleSchema.parse(
      await this.request('/v1/admin/slot-rules', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async adminListBookings(status?: string): Promise<BookingSummary[]> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return z.array(BookingSummarySchema).parse(await this.request(`/v1/admin/bookings${qs}`));
  }

  async adminCreateBooking(body: CreateBookingBody): Promise<BookingDetail> {
    return BookingDetailSchema.parse(
      await this.request('/v1/admin/bookings', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  // Step 5–6: Dispatch, Execution, Tracking & SOS
  async setProviderOnline(body: ProviderOnlineBody): Promise<{ isOnline: boolean }> {
    return this.request('/v1/provider/online', { method: 'POST', body: JSON.stringify(body) });
  }

  async listProviderJobs(): Promise<ProviderJobSummary[]> {
    return z.array(ProviderJobSummarySchema).parse(await this.request('/v1/provider/jobs'));
  }

  async listProviderSchedule(): Promise<ProviderJobSummary[]> {
    return z.array(ProviderJobSummarySchema).parse(await this.request('/v1/provider/schedule'));
  }

  async acceptProviderJob(bookingId: string): Promise<BookingDetail> {
    return BookingDetailSchema.parse(
      await this.request(`/v1/provider/jobs/${bookingId}/accept`, { method: 'POST' }),
    );
  }

  async declineProviderJob(bookingId: string): Promise<{ success: boolean }> {
    return this.request(`/v1/provider/jobs/${bookingId}/decline`, { method: 'POST' });
  }

  async adminAssignBooking(
    bookingId: string,
    body: AdminAssignBookingBody,
  ): Promise<BookingDetail> {
    return BookingDetailSchema.parse(
      await this.request(`/v1/admin/bookings/${bookingId}/assign`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async updateJobStatus(bookingId: string, body: JobStatusUpdateBody): Promise<BookingDetail> {
    return BookingDetailSchema.parse(
      await this.request(`/v1/provider/jobs/${bookingId}/status`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async sendProviderLocation(body: LocationPingBody): Promise<{ success: boolean }> {
    return this.request('/v1/provider/location', { method: 'POST', body: JSON.stringify(body) });
  }

  async addBookingExtra(bookingId: string, body: CreateBookingExtraBody): Promise<BookingExtra> {
    return BookingExtraSchema.parse(
      await this.request(`/v1/bookings/${bookingId}/extras`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async respondBookingExtra(
    bookingId: string,
    extraId: string,
    body: RespondBookingExtraBody,
  ): Promise<BookingExtra> {
    return BookingExtraSchema.parse(
      await this.request(`/v1/bookings/${bookingId}/extras/${extraId}/respond`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async triggerSos(body: CreateSosBody): Promise<SosAlert> {
    return SosAlertSchema.parse(
      await this.request('/v1/sos', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async adminListSos(): Promise<SosAlert[]> {
    return z.array(SosAlertSchema).parse(await this.request('/v1/admin/sos'));
  }

  async adminCreateChecklist(body: CreateChecklistBody): Promise<Checklist> {
    return ChecklistSchema.parse(
      await this.request('/v1/admin/checklists', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  // Step 7: Payments, Invoices & Payouts
  async recordProviderPayment(bookingId: string, body: RecordPaymentBody): Promise<PaymentRecord> {
    return PaymentRecordSchema.parse(
      await this.request(`/v1/provider/jobs/${bookingId}/payment`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async confirmCustomerPayment(bookingId: string): Promise<PaymentRecord> {
    return PaymentRecordSchema.parse(
      await this.request(`/v1/bookings/${bookingId}/payment/confirm`, { method: 'POST' }),
    );
  }

  async getProviderEarnings(): Promise<ProviderEarningsResponse> {
    return ProviderEarningsResponseSchema.parse(await this.request('/v1/provider/earnings'));
  }

  async getBookingInvoice(bookingId: string): Promise<Invoice> {
    return InvoiceSchema.parse(await this.request(`/v1/bookings/${bookingId}/invoice`));
  }

  async adminRunPayout(body: RunPayoutBody): Promise<PayoutSummary> {
    return PayoutSummarySchema.parse(
      await this.request('/v1/admin/payouts/run', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async adminListPayouts(): Promise<PayoutSummary[]> {
    return z.array(PayoutSummarySchema).parse(await this.request('/v1/admin/payouts'));
  }

  async adminMarkPayoutPaid(id: string, body: MarkPayoutPaidBody): Promise<PayoutSummary> {
    return PayoutSummarySchema.parse(
      await this.request(`/v1/admin/payouts/${id}/mark-paid`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async adminRecordCashSettlement(body: CreateCashSettlementBody): Promise<CashSettlement> {
    return CashSettlementSchema.parse(
      await this.request('/v1/admin/settlements', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async adminCreateRefund(body: CreateRefundBody): Promise<Refund> {
    return RefundSchema.parse(
      await this.request('/v1/admin/refunds', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  // Step 8–10: Ratings, Tickets, Dashboard, Reports, Coupons & DPDP
  async rateBooking(bookingId: string, body: CreateRatingBody): Promise<Rating> {
    return RatingSchema.parse(
      await this.request(`/v1/bookings/${bookingId}/rating`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async adminModerateRating(id: string, body: ModerateRatingBody): Promise<Rating> {
    return RatingSchema.parse(
      await this.request(`/v1/admin/ratings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    );
  }

  async listTickets(): Promise<Ticket[]> {
    return z.array(TicketSchema).parse(await this.request('/v1/tickets'));
  }

  async createTicket(body: CreateTicketBody): Promise<Ticket> {
    return TicketSchema.parse(
      await this.request('/v1/tickets', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async addTicketMessage(ticketId: string, body: CreateTicketMessageBody): Promise<TicketMessage> {
    return TicketMessageSchema.parse(
      await this.request(`/v1/tickets/${ticketId}/messages`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  async adminListTickets(): Promise<Ticket[]> {
    return z.array(TicketSchema).parse(await this.request('/v1/admin/tickets'));
  }

  async adminUpdateTicketStatus(id: string, status: TicketStatus): Promise<Ticket> {
    return TicketSchema.parse(
      await this.request(`/v1/admin/tickets/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      }),
    );
  }

  async adminExecuteTicketAction(
    id: string,
    body: CreateTicketActionBody,
  ): Promise<{ success: boolean }> {
    return this.request(`/v1/admin/tickets/${id}/actions`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async listOffers(): Promise<Coupon[]> {
    return z.array(CouponSchema).parse(await this.request('/v1/offers'));
  }

  async adminCreateCoupon(body: CreateCouponBody): Promise<Coupon> {
    return CouponSchema.parse(
      await this.request('/v1/admin/coupons', { method: 'POST', body: JSON.stringify(body) }),
    );
  }

  async adminGetDashboard(): Promise<DashboardSummary> {
    return DashboardSummarySchema.parse(await this.request('/v1/admin/dashboard'));
  }

  async adminGetReports(): Promise<ReportSummaryRow[]> {
    return z.array(ReportSummaryRowSchema).parse(await this.request('/v1/admin/reports/summary'));
  }

  async adminGetSettings(): Promise<PlatformSettings> {
    return PlatformSettingsSchema.parse(await this.request('/v1/admin/settings'));
  }

  async adminUpdateSettings(body: Partial<PlatformSettings>): Promise<PlatformSettings> {
    return PlatformSettingsSchema.parse(
      await this.request('/v1/admin/settings', { method: 'PATCH', body: JSON.stringify(body) }),
    );
  }

  async requestDataExport(): Promise<DataRequest> {
    return DataRequestSchema.parse(await this.request('/v1/me/export', { method: 'POST' }));
  }

  async requestAccountDeletion(): Promise<DataRequest> {
    return DataRequestSchema.parse(await this.request('/v1/me/delete-request', { method: 'POST' }));
  }
}

export function createApiClient(baseUrl: string, options?: ApiClientOptions): ParisevaApiClient {
  return new ParisevaApiClient(baseUrl, options);
}
