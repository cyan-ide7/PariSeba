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
  AuthTokensResponse,
  AuthTokensResponseSchema,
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
import { ApiClientError, ApiErrorSchema } from './errors.js';
import { HealthResponse, HealthResponseSchema } from './health.js';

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

  async getHealth(): Promise<HealthResponse> {
    const data = await this.request<unknown>('/v1/health', { method: 'GET' });
    return HealthResponseSchema.parse(data);
  }

  async requestOtp(body: OtpRequestBody): Promise<OtpRequestResponse> {
    const data = await this.request<unknown>('/v1/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return OtpRequestResponseSchema.parse(data);
  }

  async verifyOtp(body: OtpVerifyBody): Promise<OtpVerifyResponse> {
    const data = await this.request<unknown>('/v1/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return OtpVerifyResponseSchema.parse(data);
  }

  async refreshTokens(body: RefreshTokenBody): Promise<AuthTokensResponse> {
    const data = await this.request<unknown>('/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return AuthTokensResponseSchema.parse(data);
  }

  async logout(body: LogoutBody): Promise<LogoutResponse> {
    const data = await this.request<unknown>('/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return LogoutResponseSchema.parse(data);
  }

  async getMe(): Promise<MeResponse> {
    const data = await this.request<unknown>('/v1/me', { method: 'GET' });
    return MeResponseSchema.parse(data);
  }

  async updateMe(body: UpdateMeBody): Promise<MeResponse> {
    const data = await this.request<unknown>('/v1/me', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return MeResponseSchema.parse(data);
  }

  async adminLogin(body: AdminLoginBody): Promise<AdminLoginResponse> {
    const data = await this.request<unknown>('/v1/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return AdminLoginResponseSchema.parse(data);
  }

  async listAdminUsers(page = 1, limit = 20): Promise<AdminUserListResponse> {
    const data = await this.request<unknown>(`/v1/admin/users?page=${page}&limit=${limit}`, {
      method: 'GET',
    });
    return AdminUserListResponseSchema.parse(data);
  }

  async createAdminUser(body: CreateAdminUserBody): Promise<AdminUserResponse> {
    const data = await this.request<unknown>('/v1/admin/users', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return AdminUserResponseSchema.parse(data);
  }

  async updateAdminUser(id: string, body: UpdateAdminUserBody): Promise<AdminUserResponse> {
    const data = await this.request<unknown>(`/v1/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return AdminUserResponseSchema.parse(data);
  }

  async listAuditLogs(page = 1, limit = 20): Promise<AuditLogListResponse> {
    const data = await this.request<unknown>(`/v1/admin/audit-logs?page=${page}&limit=${limit}`, {
      method: 'GET',
    });
    return AuditLogListResponseSchema.parse(data);
  }
}

export function createApiClient(baseUrl: string, options?: ApiClientOptions): ParisevaApiClient {
  return new ParisevaApiClient(baseUrl, options);
}
