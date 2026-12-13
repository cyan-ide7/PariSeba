import { LanguageCode, LanguageCodeSchema } from '@pariseva/shared';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const ACCESS_TOKEN_KEY = 'pariseva_partner_access_token';
const REFRESH_TOKEN_KEY = 'pariseva_partner_refresh_token';
const LANGUAGE_KEY = 'pariseva_partner_language';
const OFFLINE_QUEUE_KEY = 'pariseva_partner_offline_queue';

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getWebStorage(): WebStorageLike | null {
  try {
    const globalObj = globalThis as { localStorage?: WebStorageLike };
    return globalObj.localStorage ?? null;
  } catch {
    return null;
  }
}

async function readItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS !== 'web') {
      return await SecureStore.getItemAsync(key);
    }
    return getWebStorage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

async function writeItem(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS !== 'web') {
      await SecureStore.setItemAsync(key, value);
      return;
    }
    getWebStorage()?.setItem(key, value);
  } catch {
    // Ignore storage write errors in restricted environments (e.g. private browsing)
  }
}

async function deleteItem(key: string): Promise<void> {
  try {
    if (Platform.OS !== 'web') {
      await SecureStore.deleteItemAsync(key);
      return;
    }
    getWebStorage()?.removeItem(key);
  } catch {
    // Ignore storage delete errors
  }
}

export async function getStoredTokens(): Promise<StoredTokens | null> {
  const [accessToken, refreshToken] = await Promise.all([
    readItem(ACCESS_TOKEN_KEY),
    readItem(REFRESH_TOKEN_KEY),
  ]);

  if (!accessToken || !refreshToken) {
    return null;
  }

  return { accessToken, refreshToken };
}

export async function saveStoredTokens(tokens: StoredTokens): Promise<void> {
  await Promise.all([
    writeItem(ACCESS_TOKEN_KEY, tokens.accessToken),
    writeItem(REFRESH_TOKEN_KEY, tokens.refreshToken),
  ]);
}

export async function clearStoredTokens(): Promise<void> {
  await Promise.all([deleteItem(ACCESS_TOKEN_KEY), deleteItem(REFRESH_TOKEN_KEY)]);
}

export async function getStoredLanguage(): Promise<LanguageCode | null> {
  const raw = await readItem(LANGUAGE_KEY);
  if (!raw) {
    return null;
  }

  const parsed = LanguageCodeSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function saveStoredLanguage(language: LanguageCode): Promise<void> {
  await writeItem(LANGUAGE_KEY, language);
}

export async function readOfflineQueueRaw(): Promise<string | null> {
  return readItem(OFFLINE_QUEUE_KEY);
}

export async function writeOfflineQueueRaw(raw: string): Promise<void> {
  await writeItem(OFFLINE_QUEUE_KEY, raw);
}

export const partnerOfflineQueueStorage = {
  readQueueRaw: readOfflineQueueRaw,
  writeQueueRaw: writeOfflineQueueRaw,
};
