import type { AppConfig } from '../config.js';
import type { AppLogger } from '../logger.js';
import { HttpError } from '../middleware/errorHandler.js';

export interface SmsSender {
  sendOtp(phone: string, otp: string): Promise<void>;
}

const PROVIDER_TIMEOUT_MS = 8_000;

function formatOtpMessage(phone: string, otp: string): string {
  return `Pariseva login OTP for ${phone}: ${otp}. Valid for 5 minutes. Do not share this code.`;
}

/**
 * Development/test SMS sender that logs the generated OTP via pino instead of
 * dispatching a real SMS. Never expose the OTP in HTTP responses.
 */
export class DevLogSmsSender implements SmsSender {
  private readonly logger: AppLogger;

  constructor(logger: AppLogger) {
    this.logger = logger;
  }

  async sendOtp(phone: string, otp: string): Promise<void> {
    this.logger.info({ phone, otp }, 'DevLogSmsSender: dispatched OTP');
  }
}

/**
 * Free closed-beta / testing OTP sender via Telegram Bot API.
 * Delivers OTP codes instantly to a configured Telegram chat/channel with zero SMS cost.
 */
export class TelegramSmsSender implements SmsSender {
  constructor(
    private readonly botToken: string,
    private readonly chatId: string,
    private readonly logger: AppLogger,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async sendOtp(phone: string, otp: string): Promise<void> {
    const url = `https://api.telegram.org/bot${this.botToken}/sendMessage`;
    const response = await this.fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: this.chatId,
        text: formatOtpMessage(phone, otp),
      }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      this.logger.error({ status: response.status, detail }, 'Telegram OTP dispatch failed');
      throw new HttpError(502, 'OTP_DELIVERY_FAILED', 'Unable to deliver OTP via Telegram');
    }
  }
}

/**
 * 2Factor.in SMS OTP sender (supports Indian mobile numbers; offers free trial credits).
 */
export class TwoFactorSmsSender implements SmsSender {
  constructor(
    private readonly apiKey: string,
    private readonly logger: AppLogger,
    private readonly templateName?: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async sendOtp(phone: string, otp: string): Promise<void> {
    const encodedPhone = encodeURIComponent(phone);
    const encodedOtp = encodeURIComponent(otp);
    const templateSegment = this.templateName ? `/${encodeURIComponent(this.templateName)}` : '';
    const url = `https://2factor.in/API/V1/${encodeURIComponent(this.apiKey)}/SMS/${encodedPhone}/${encodedOtp}${templateSegment}`;

    const response = await this.fetchImpl(url, {
      method: 'GET',
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      this.logger.error({ status: response.status, detail }, '2Factor OTP dispatch failed');
      throw new HttpError(502, 'OTP_DELIVERY_FAILED', 'Unable to deliver SMS OTP via 2Factor');
    }

    const payload = (await response.json().catch(() => null)) as { Status?: string } | null;
    if (payload?.Status && payload.Status !== 'Success') {
      this.logger.error({ payload }, '2Factor OTP returned non-success status');
      throw new HttpError(502, 'OTP_DELIVERY_FAILED', 'SMS provider rejected OTP request');
    }
  }
}

/**
 * Textbelt SMS sender (supports the free `textbelt` 1 SMS/day test key or self-hosted Textbelt).
 */
export class TextbeltSmsSender implements SmsSender {
  constructor(
    private readonly apiKey: string,
    private readonly endpointUrl: string,
    private readonly logger: AppLogger,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async sendOtp(phone: string, otp: string): Promise<void> {
    const response = await this.fetchImpl(this.endpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone,
        message: formatOtpMessage(phone, otp),
        key: this.apiKey,
      }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });

    const payload = (await response.json().catch(() => null)) as {
      success?: boolean;
      error?: string;
    } | null;

    if (!response.ok || payload?.success === false) {
      this.logger.error(
        { status: response.status, error: payload?.error },
        'Textbelt OTP dispatch failed',
      );
      throw new HttpError(502, 'OTP_DELIVERY_FAILED', 'Unable to deliver SMS OTP via Textbelt');
    }
  }
}

/**
 * Generic HTTP webhook OTP sender. Works with free Android SMS gateway apps
 * (e.g. SMS-Gate.app / Traccar SMS Gateway on an Android phone with SIM), ntfy.sh, or custom relays.
 */
export class WebhookSmsSender implements SmsSender {
  constructor(
    private readonly webhookUrl: string,
    private readonly logger: AppLogger,
    private readonly secret?: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async sendOtp(phone: string, otp: string): Promise<void> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.secret) {
      headers.Authorization = `Bearer ${this.secret}`;
    }

    const response = await this.fetchImpl(this.webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        phone,
        otp,
        message: formatOtpMessage(phone, otp),
      }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      this.logger.error({ status: response.status, detail }, 'Webhook OTP dispatch failed');
      throw new HttpError(502, 'OTP_DELIVERY_FAILED', 'Unable to deliver OTP via webhook');
    }
  }
}

export function createSmsSender(
  config: Pick<
    AppConfig,
    | 'OTP_PROVIDER'
    | 'TELEGRAM_BOT_TOKEN'
    | 'TELEGRAM_CHAT_ID'
    | 'TWOFACTOR_API_KEY'
    | 'TWOFACTOR_TEMPLATE'
    | 'TEXTBELT_API_KEY'
    | 'TEXTBELT_URL'
    | 'OTP_WEBHOOK_URL'
    | 'OTP_WEBHOOK_SECRET'
  >,
  logger: AppLogger,
  fetchImpl: typeof fetch = fetch,
): SmsSender {
  switch (config.OTP_PROVIDER) {
    case 'telegram':
      return new TelegramSmsSender(
        config.TELEGRAM_BOT_TOKEN!,
        config.TELEGRAM_CHAT_ID!,
        logger,
        fetchImpl,
      );
    case '2factor':
      return new TwoFactorSmsSender(
        config.TWOFACTOR_API_KEY!,
        logger,
        config.TWOFACTOR_TEMPLATE,
        fetchImpl,
      );
    case 'textbelt':
      return new TextbeltSmsSender(
        config.TEXTBELT_API_KEY!,
        config.TEXTBELT_URL,
        logger,
        fetchImpl,
      );
    case 'webhook':
      return new WebhookSmsSender(
        config.OTP_WEBHOOK_URL!,
        logger,
        config.OTP_WEBHOOK_SECRET,
        fetchImpl,
      );
    case 'log':
    default:
      return new DevLogSmsSender(logger);
  }
}
