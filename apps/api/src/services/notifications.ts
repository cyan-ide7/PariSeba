import type { NotificationItem } from '@pariseva/shared';
import type { AppConfig } from '../config.js';
import type { AppLogger } from '../logger.js';

export interface PushPayload {
  userId: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  tokens: string[];
}

export interface PushSender {
  sendPush(payload: PushPayload): Promise<void>;
}

const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH_SIZE = 100;
const EXPO_TIMEOUT_MS = 8_000;

export function isExpoPushToken(token: string): boolean {
  return /^Expo(?:nent)?PushToken\[[^\]]+\]$/.test(token);
}

/**
 * Development push sender that logs outbound FCM notifications via Pino.
 */
export class DevLogPushSender implements PushSender {
  private readonly logger: AppLogger;

  constructor(logger: AppLogger) {
    this.logger = logger;
  }

  async sendPush(payload: PushPayload): Promise<void> {
    this.logger.info(
      {
        userId: payload.userId,
        title: payload.title,
        body: payload.body,
        data: payload.data ?? {},
        tokenCount: payload.tokens.length,
      },
      'Push notification dispatched (dev log)',
    );
  }
}

/**
 * Free production push sender powered by Expo Push Notification Service (`exp.host`).
 * Dispatches real Android/iOS notifications for registered `ExponentPushToken[...]` tokens.
 */
export class ExpoPushSender implements PushSender {
  constructor(
    private readonly logger: AppLogger,
    private readonly accessToken?: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async sendPush(payload: PushPayload): Promise<void> {
    const expoTokens = payload.tokens.filter(isExpoPushToken);
    const skippedCount = payload.tokens.length - expoTokens.length;

    if (skippedCount > 0) {
      this.logger.debug(
        { userId: payload.userId, skippedCount },
        'Skipped non-Expo device tokens when sending Expo push',
      );
    }

    if (expoTokens.length === 0) {
      return;
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Accept-encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
    };
    if (this.accessToken) {
      headers.Authorization = `Bearer ${this.accessToken}`;
    }

    for (let i = 0; i < expoTokens.length; i += EXPO_BATCH_SIZE) {
      const batch = expoTokens.slice(i, i + EXPO_BATCH_SIZE).map((to) => ({
        to,
        sound: 'default',
        title: payload.title,
        body: payload.body,
        data: payload.data ?? {},
        priority: 'high',
        channelId: 'default',
      }));

      try {
        const response = await this.fetchImpl(EXPO_PUSH_ENDPOINT, {
          method: 'POST',
          headers,
          body: JSON.stringify(batch),
          signal: AbortSignal.timeout(EXPO_TIMEOUT_MS),
        });

        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          this.logger.warn(
            { userId: payload.userId, status: response.status, detail },
            'Expo Push API returned HTTP error',
          );
          continue;
        }

        const result = (await response.json().catch(() => null)) as {
          data?: Array<{ status?: string; message?: string; details?: unknown }>;
        } | null;

        const ticketErrors = (result?.data ?? []).filter((item) => item.status === 'error');
        if (ticketErrors.length > 0) {
          this.logger.warn(
            { userId: payload.userId, ticketErrors },
            'Expo Push API reported per-token delivery errors',
          );
        }
      } catch (err) {
        // Never crash booking/dispatch flows because of a transient push network outage
        this.logger.warn({ err, userId: payload.userId }, 'Failed calling Expo Push API');
      }
    }
  }
}

export function createPushSender(
  config: Pick<AppConfig, 'PUSH_PROVIDER' | 'EXPO_ACCESS_TOKEN'>,
  logger: AppLogger,
  fetchImpl: typeof fetch = fetch,
): PushSender {
  if (config.PUSH_PROVIDER === 'expo') {
    return new ExpoPushSender(logger, config.EXPO_ACCESS_TOKEN, fetchImpl);
  }
  return new DevLogPushSender(logger);
}

export interface NotificationPersistence {
  createNotification(input: {
    userId: string;
    channel: 'push' | 'in_app';
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }): Promise<NotificationItem>;
  listUserDeviceTokens(userId: string): Promise<string[]>;
}

/**
 * Persists a notification record in the store and dispatches an outbound push notification.
 */
export async function sendAndPersistNotification(deps: {
  store: NotificationPersistence;
  pushSender: PushSender;
  userId: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  channel?: 'push' | 'in_app';
}): Promise<NotificationItem> {
  const channel = deps.channel ?? 'push';
  const notification = await deps.store.createNotification({
    userId: deps.userId,
    channel,
    title: deps.title,
    body: deps.body,
    data: deps.data ?? {},
  });

  if (channel === 'push') {
    const tokens = await deps.store.listUserDeviceTokens(deps.userId);
    await deps.pushSender.sendPush({
      userId: deps.userId,
      title: deps.title,
      body: deps.body,
      data: deps.data,
      tokens,
    });
  }

  return notification;
}
