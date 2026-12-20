import type { DevicePlatform, ParisevaApiClient } from '@pariseva/shared';
import type * as ExpoNotifications from 'expo-notifications';

export type PushNotificationsModule = Pick<
  typeof ExpoNotifications,
  | 'setNotificationHandler'
  | 'setNotificationChannelAsync'
  | 'getPermissionsAsync'
  | 'requestPermissionsAsync'
  | 'getExpoPushTokenAsync'
  | 'AndroidImportance'
> &
  Partial<Pick<typeof ExpoNotifications, 'scheduleNotificationAsync'>>;

export interface SyncPushTokenOptions {
  platformOs?: string;
  projectId?: string;
  notificationsModule?: PushNotificationsModule;
}

function toDevicePlatform(os: string): DevicePlatform | null {
  if (os === 'android' || os === 'ios' || os === 'web') {
    return os;
  }
  return null;
}

/**
 * Configures foreground notification behavior, requests native notification permission
 * on Android/iOS, fetches the Expo push token, and registers it with the Pariseva API.
 */
export async function syncPushDeviceToken(
  client: Pick<ParisevaApiClient, 'registerDeviceToken'>,
  options: SyncPushTokenOptions = {},
): Promise<string | null> {
  const os = options.platformOs ?? 'web';
  const devicePlatform = toDevicePlatform(os);
  if (!devicePlatform || devicePlatform === 'web') {
    return null;
  }

  try {
    const notifications = options.notificationsModule ?? (await import('expo-notifications'));

    notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });

    if (devicePlatform === 'android') {
      await notifications.setNotificationChannelAsync('default', {
        name: 'Pariseva Partner Alerts',
        importance: notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
      });
    }

    const existing = await notifications.getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== 'granted') {
      const requested = await notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    let projectId = options.projectId;
    if (!projectId) {
      try {
        const constants = await import('expo-constants');
        const extraEas = (
          constants.default?.expoConfig?.extra as { eas?: { projectId?: string } } | undefined
        )?.eas;
        projectId = constants.default?.easConfig?.projectId ?? extraEas?.projectId;
      } catch {
        // Ignore if expo-constants metadata is unavailable
      }
    }

    const tokenResult = await notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    const token = tokenResult?.data?.trim();
    if (!token) {
      return null;
    }

    await client.registerDeviceToken({
      platform: devicePlatform,
      fcmToken: token,
    });
    return token;
  } catch {
    // Push registration must never block app sign-in or bootstrap.
    return null;
  }
}

/**
 * Triggers a local heads-up notification popup for testing/in-app OTP mode.
 */
export async function showLocalOtpNotification(
  phone: string,
  otp: string,
  options: SyncPushTokenOptions = {},
): Promise<boolean> {
  const os = options.platformOs ?? 'web';
  const devicePlatform = toDevicePlatform(os);
  if (!devicePlatform || devicePlatform === 'web') {
    return false;
  }

  try {
    const notifications = options.notificationsModule ?? (await import('expo-notifications'));
    notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });

    if (devicePlatform === 'android') {
      await notifications.setNotificationChannelAsync('default', {
        name: 'Pariseva Partner Alerts',
        importance: notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
      });
    }

    const existing = await notifications.getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== 'granted') {
      const requested = await notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (
      finalStatus !== 'granted' ||
      typeof notifications.scheduleNotificationAsync !== 'function'
    ) {
      return false;
    }

    await notifications.scheduleNotificationAsync({
      content: {
        title: 'Pariseva Partner Test OTP',
        body: `Your OTP for ${phone} is ${otp}`,
        data: { type: 'test_otp', phone, otp },
        sound: 'default',
      },
      trigger: null,
    });
    return true;
  } catch {
    return false;
  }
}
