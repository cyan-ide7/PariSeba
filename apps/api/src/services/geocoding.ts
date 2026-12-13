import {
  GeoPlace,
  GeoPlaceSchema,
  GeoReverseResponse,
  GeoReverseResponseSchema,
  GeoValidateCityResponse,
  GeoValidateCityResponseSchema,
  GeoValidatePincodeResponse,
  GeoValidatePincodeResponseSchema,
} from '@pariseva/shared';
import { HttpError } from '../middleware/errorHandler.js';

const CACHE_TTL_MS = 5 * 60 * 1000;
const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const NOMINATIM_HEADERS = {
  'User-Agent': 'Pariseva/1.0 (contact@pariseva.local)',
  Accept: 'application/json',
};

const CITY_ALIASES: Record<string, string> = {
  bangalore: 'bengaluru',
  calcutta: 'kolkata',
  bombay: 'mumbai',
  madras: 'chennai',
  poona: 'pune',
  gurgaon: 'gurugram',
  allahabad: 'prayagraj',
  cochin: 'kochi',
  benares: 'varanasi',
};

const CANONICAL_DISPLAY_NAMES: Record<string, string> = {
  bengaluru: 'Bengaluru',
  kolkata: 'Kolkata',
  mumbai: 'Mumbai',
  chennai: 'Chennai',
  pune: 'Pune',
  gurugram: 'Gurugram',
  prayagraj: 'Prayagraj',
  kochi: 'Kochi',
  varanasi: 'Varanasi',
};

const SETTLEMENT_ADDRESS_TYPES = new Set([
  'city',
  'town',
  'village',
  'municipality',
  'suburb',
  'city_district',
  'state_district',
  'county',
  'hamlet',
  'locality',
]);

const SETTLEMENT_PLACE_TYPES = new Set([
  'city',
  'town',
  'village',
  'municipality',
  'suburb',
  'hamlet',
  'locality',
  'quarter',
  'neighbourhood',
]);

interface NominatimAddress {
  road?: string;
  suburb?: string;
  neighbourhood?: string;
  city?: string;
  town?: string;
  village?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
  country_code?: string;
}

interface NominatimItem {
  place_id?: number | string;
  display_name?: string;
  name?: string;
  class?: string;
  type?: string;
  addresstype?: string;
  lat?: string;
  lon?: string;
  address?: NominatimAddress;
}

interface CachedPincodeBase {
  valid: boolean;
  pincode: string;
  cities: string[];
  displayName: string | null;
}

export interface VerifyTypedAddressInput {
  street: string;
  pincode: string;
  city?: string;
}

export interface VerifyTypedAddressResult {
  valid: boolean;
  lat: number | null;
  lng: number | null;
  city: string | null;
  pincode: string | null;
}

export interface GeocodingService {
  searchPlaces(q: string): Promise<GeoPlace[]>;
  reverseGeocode(lat: number, lng: number): Promise<GeoReverseResponse>;
  validateCity(cityQuery: string): Promise<GeoValidateCityResponse>;
  validatePincodeForCity(
    pincode: string,
    expectedCityName?: string,
  ): Promise<GeoValidatePincodeResponse>;
  verifyTypedAddress(input: VerifyTypedAddressInput): Promise<VerifyTypedAddressResult>;
}

export function normalizeCityName(name: string): string {
  const cleaned = name.trim().toLowerCase().replace(/\s+/g, ' ');
  if (CITY_ALIASES[cleaned]) {
    return CITY_ALIASES[cleaned];
  }
  return cleaned
    .split(' ')
    .map((token) => CITY_ALIASES[token] ?? token)
    .join(' ');
}

export function canonicalizeCityDisplayName(name: string): string {
  const normalized = normalizeCityName(name);
  return CANONICAL_DISPLAY_NAMES[normalized] ?? name.trim();
}

export function citiesMatch(a: string, b: string): boolean {
  const normA = normalizeCityName(a);
  const normB = normalizeCityName(b);
  if (normA.length === 0 || normB.length === 0) {
    return false;
  }
  if (normA === normB) {
    return true;
  }
  const tokensA = normA.split(' ');
  const tokensB = normB.split(' ');
  return tokensA.includes(normB) || tokensB.includes(normA);
}

function extractStreet(address?: NominatimAddress): string | null {
  if (!address) return null;
  const parts = [address.road, address.neighbourhood, address.suburb].filter(
    (part): part is string => typeof part === 'string' && part.trim().length > 0,
  );
  return parts.length > 0 ? parts.join(', ') : null;
}

function extractCity(address?: NominatimAddress): string | null {
  if (!address) return null;
  return address.city ?? address.town ?? address.village ?? address.state_district ?? null;
}

function extractPincode(address?: NominatimAddress): string | null {
  if (!address?.postcode) return null;
  const match = address.postcode.replace(/\s+/g, '').match(/\d{6}/);
  return match ? match[0] : null;
}

function isIndianItem(item: NominatimItem): boolean {
  if (item.address?.country_code && item.address.country_code.toLowerCase() !== 'in') {
    return false;
  }
  return true;
}

function isSettlementResult(item: NominatimItem): boolean {
  if (!isIndianItem(item)) {
    return false;
  }
  if (item.addresstype && SETTLEMENT_ADDRESS_TYPES.has(item.addresstype)) {
    return true;
  }
  if (item.class === 'place' && item.type && SETTLEMENT_PLACE_TYPES.has(item.type)) {
    return true;
  }
  if (item.class === 'boundary' && item.type === 'administrative') {
    return true;
  }
  if (!item.class && !item.type && !item.addresstype) {
    return Boolean(
      item.address?.city ??
      item.address?.town ??
      item.address?.village ??
      item.address?.state_district ??
      item.name,
    );
  }
  return false;
}

function hasValidCoordinates(item: NominatimItem): item is NominatimItem & {
  lat: string;
  lon: string;
  display_name: string;
} {
  const lat = Number(item.lat);
  const lng = Number(item.lon);
  return Number.isFinite(lat) && Number.isFinite(lng) && Boolean(item.display_name);
}

export function createGeocodingService(
  fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis),
): GeocodingService {
  const searchCache = new Map<string, { expiresAt: number; data: GeoPlace[] }>();
  const reverseCache = new Map<string, { expiresAt: number; data: GeoReverseResponse }>();
  const cityCache = new Map<string, { expiresAt: number; data: GeoValidateCityResponse }>();
  const pincodeCache = new Map<string, { expiresAt: number; data: CachedPincodeBase }>();
  const addressCache = new Map<string, { expiresAt: number; data: VerifyTypedAddressResult }>();

  async function fetchJson<T>(url: string, errorMessage: string): Promise<T> {
    const response = await fetchImpl(url, { headers: NOMINATIM_HEADERS });
    if (!response.ok) {
      throw new HttpError(502, 'GEOCODER_UNAVAILABLE', errorMessage);
    }
    return (await response.json()) as T;
  }

  async function searchNominatim(q: string, limit: number): Promise<NominatimItem[]> {
    const url = `${NOMINATIM_BASE_URL}/search?format=jsonv2&addressdetails=1&countrycodes=in&limit=${limit}&q=${encodeURIComponent(
      q,
    )}`;
    const rawList = await fetchJson<NominatimItem[]>(
      url,
      'Location search temporarily unavailable',
    );
    return Array.isArray(rawList) ? rawList : [];
  }

  async function searchPlaces(q: string): Promise<GeoPlace[]> {
    const cacheKey = q.trim().toLowerCase();
    const cached = searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const rawList = await searchNominatim(q.trim(), 6);
    const places: GeoPlace[] = rawList
      .map((item) => {
        if (!hasValidCoordinates(item)) {
          return null;
        }
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        return GeoPlaceSchema.parse({
          placeId: String(item.place_id ?? `${lat},${lng}`),
          displayName: item.display_name,
          street: extractStreet(item.address),
          city: extractCity(item.address),
          pincode: extractPincode(item.address),
          lat,
          lng,
        });
      })
      .filter((item): item is GeoPlace => item !== null);

    searchCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: places });
    return places;
  }

  async function reverseGeocode(lat: number, lng: number): Promise<GeoReverseResponse> {
    const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    const cached = reverseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const url = `${NOMINATIM_BASE_URL}/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`;
    const raw = await fetchJson<NominatimItem>(url, 'Address lookup temporarily unavailable');
    const result = GeoReverseResponseSchema.parse({
      displayName: raw.display_name ?? 'Pinned location',
      street: extractStreet(raw.address),
      city: extractCity(raw.address),
      pincode: extractPincode(raw.address),
      lat,
      lng,
    });

    reverseCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: result });
    return result;
  }

  async function validateCity(cityQuery: string): Promise<GeoValidateCityResponse> {
    const trimmed = cityQuery.trim();
    const cacheKey = trimmed.toLowerCase();
    const cached = cityCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const rawList = await searchNominatim(trimmed, 5);
    const match = rawList.find((item) => hasValidCoordinates(item) && isSettlementResult(item));

    if (!match || !hasValidCoordinates(match)) {
      const invalid = GeoValidateCityResponseSchema.parse({
        valid: false,
        normalizedName: null,
        displayName: null,
        state: null,
        lat: null,
        lng: null,
      });
      cityCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: invalid });
      return invalid;
    }

    const rawName = extractCity(match.address) ?? match.name ?? trimmed;
    const result = GeoValidateCityResponseSchema.parse({
      valid: true,
      normalizedName: canonicalizeCityDisplayName(rawName),
      displayName: match.display_name,
      state: match.address?.state ?? null,
      lat: Number(match.lat),
      lng: Number(match.lon),
    });

    cityCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: result });
    return result;
  }

  async function validatePincodeForCity(
    pincode: string,
    expectedCityName?: string,
  ): Promise<GeoValidatePincodeResponse> {
    const trimmedPincode = pincode.trim();
    let base: CachedPincodeBase | undefined;
    const cached = pincodeCache.get(trimmedPincode);
    if (cached && cached.expiresAt > Date.now()) {
      base = cached.data;
    } else {
      const url = `${NOMINATIM_BASE_URL}/search?postalcode=${encodeURIComponent(
        trimmedPincode,
      )}&countrycodes=in&format=jsonv2&addressdetails=1&limit=5`;
      const rawList = await fetchJson<NominatimItem[]>(
        url,
        'Pincode lookup temporarily unavailable',
      );
      const validItems = (Array.isArray(rawList) ? rawList : []).filter(
        (item) => isIndianItem(item) && (Boolean(item.display_name) || Boolean(item.address)),
      );

      const seen = new Set<string>();
      const cities: string[] = [];
      for (const item of validItems) {
        const candidates = [
          item.address?.city,
          item.address?.town,
          item.address?.village,
          item.address?.state_district,
        ];
        for (const candidate of candidates) {
          if (typeof candidate === 'string') {
            const trimmed = candidate.trim();
            const key = trimmed.toLowerCase();
            if (trimmed.length > 0 && !seen.has(key)) {
              seen.add(key);
              cities.push(trimmed);
            }
          }
        }
      }

      base = {
        valid: validItems.length > 0,
        pincode: trimmedPincode,
        cities,
        displayName: validItems[0]?.display_name ?? null,
      };
      pincodeCache.set(trimmedPincode, { expiresAt: Date.now() + CACHE_TTL_MS, data: base });
    }

    const trimmedExpected = expectedCityName?.trim();
    const matchesCity = trimmedExpected
      ? base.valid
        ? base.cities.some((city) => citiesMatch(city, trimmedExpected))
        : false
      : null;

    return GeoValidatePincodeResponseSchema.parse({
      ...base,
      matchesCity,
    });
  }

  async function verifyTypedAddress(
    input: VerifyTypedAddressInput,
  ): Promise<VerifyTypedAddressResult> {
    const street = input.street.trim();
    const pincode = input.pincode.trim();
    const city = input.city?.trim() || undefined;
    const cacheKey = `${street.toLowerCase()}|${(city ?? '').toLowerCase()}|${pincode}`;

    const cached = addressCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const qWithPincode = [street, city, pincode].filter(Boolean).join(', ');
    const primaryResults = await searchNominatim(qWithPincode, 3);
    let match = primaryResults.find((item) => isIndianItem(item) && hasValidCoordinates(item));

    if (!match) {
      const qWithoutPincode = [street, city].filter(Boolean).join(', ');
      if (qWithoutPincode && qWithoutPincode !== qWithPincode) {
        const fallbackResults = await searchNominatim(qWithoutPincode, 3);
        match = fallbackResults.find((item) => isIndianItem(item) && hasValidCoordinates(item));
      }
    }

    const result: VerifyTypedAddressResult =
      match && hasValidCoordinates(match)
        ? {
            valid: true,
            lat: Number(match.lat),
            lng: Number(match.lon),
            city: extractCity(match.address) ?? city ?? null,
            pincode: extractPincode(match.address) ?? pincode,
          }
        : {
            valid: false,
            lat: null,
            lng: null,
            city: null,
            pincode: null,
          };

    addressCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: result });
    return result;
  }

  return {
    searchPlaces,
    reverseGeocode,
    validateCity,
    validatePincodeForCity,
    verifyTypedAddress,
  };
}
