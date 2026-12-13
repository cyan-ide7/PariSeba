import { AuthTokensResponse, LanguageCode, LanguageCodeSchema } from '@pariseva/shared';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { CustomerCartState, parseStoredCartJson } from './cart';

const ACCESS_TOKEN_KEY = 'pariseva.customer.access_token';
const REFRESH_TOKEN_KEY = 'pariseva.customer.refresh_token';
const LANGUAGE_KEY = 'pariseva.customer.preferred_language';
const CART_KEY = 'pariseva.customer.cart_v1';

interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getWebStorage(): WebStorageLike | null {
  try {
    const candidate = (globalThis as { localStorage?: WebStorageLike }).localStorage;
    return candidate ?? null;
  } catch {
    return null;
  }
}

async function readItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return getWebStorage()?.getItem(key) ?? null;
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeItem(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      getWebStorage()?.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignore storage write failures so auth state can still continue in-memory.
  }
}

async function removeItem(key: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      getWebStorage()?.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore storage deletion failures.
  }
}

/**
 * Loads stored access and refresh tokens if both are present.
 */
export async function getStoredTokens(): Promise<AuthTokensResponse | null> {
  const [accessToken, refreshToken] = await Promise.all([
    readItem(ACCESS_TOKEN_KEY),
    readItem(REFRESH_TOKEN_KEY),
  ]);

  if (!accessToken || !refreshToken) {
    return null;
  }

  return { accessToken, refreshToken };
}

/**
 * Persists access and refresh tokens in SecureStore (native) or localStorage (web).
 */
export async function saveStoredTokens(tokens: AuthTokensResponse): Promise<void> {
  await Promise.all([
    writeItem(ACCESS_TOKEN_KEY, tokens.accessToken),
    writeItem(REFRESH_TOKEN_KEY, tokens.refreshToken),
  ]);
}

/**
 * Removes stored access and refresh tokens.
 */
export async function clearStoredTokens(): Promise<void> {
  await Promise.all([removeItem(ACCESS_TOKEN_KEY), removeItem(REFRESH_TOKEN_KEY)]);
}

/**
 * Loads the saved preferred language if valid, or returns null when unset.
 */
export async function getStoredLanguage(): Promise<LanguageCode | null> {
  const raw = await readItem(LANGUAGE_KEY);
  if (!raw) {
    return null;
  }
  const parsed = LanguageCodeSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Persists the user's preferred language locally.
 */
export async function saveStoredLanguage(language: LanguageCode): Promise<void> {
  await writeItem(LANGUAGE_KEY, language);
}

/**
 * Loads the persisted shopping cart from localStorage (web) or SecureStore (native).
 */
export async function getStoredCart(): Promise<CustomerCartState> {
  const raw = await readItem(CART_KEY);
  return parseStoredCartJson(raw);
}

/**
 * Persists the shopping cart in localStorage (web) or SecureStore (native).
 */
export async function saveStoredCart(cart: CustomerCartState): Promise<void> {
  if (cart.items.length === 0) {
    await removeItem(CART_KEY);
    return;
  }
  await writeItem(CART_KEY, JSON.stringify(cart));
}
