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
}

export function createApiClient(baseUrl: string, options?: ApiClientOptions): ParisevaApiClient {
  return new ParisevaApiClient(baseUrl, options);
}
