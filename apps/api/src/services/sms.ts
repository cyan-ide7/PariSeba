import type { AppLogger } from '../logger.js';

export interface SmsSender {
  sendOtp(phone: string, otp: string): Promise<void>;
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
