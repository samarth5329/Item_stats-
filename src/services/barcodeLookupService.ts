import {
  BarcodeAutoFillData,
  isValidBarcodeInput,
  normalizeBarcodeInput,
  OpenFoodFactsApiResponse,
  parseOpenFoodFactsResponse,
} from '@/src/utils/barcodeLookup';

const OPEN_FOOD_FACTS_BASE_URL = 'https://world.openfoodfacts.org/api/v2/product';
const REQUEST_FIELDS = [
  'code',
  'product_name',
  'product_name_en',
  'generic_name',
  'generic_name_en',
  'brands',
  'categories',
  'categories_tags',
  'quantity',
  'packaging',
  'image_front_url',
  'image_url',
].join(',');

const DEFAULT_TIMEOUT_MS = 8000;
const CACHE_STORAGE_KEY = 'foodwise_barcode_lookup_cache_v1';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

export type BarcodeLookupResult =
  | {
      status: 'found';
      barcode: string;
      data: BarcodeAutoFillData;
      fromCache: boolean;
    }
  | {
      status: 'not_found';
      barcode: string;
      fromCache: boolean;
    }
  | {
      status: 'invalid_barcode';
      barcode: string;
    }
  | {
      status: 'error';
      barcode: string;
      reason: 'timeout' | 'rate_limited' | 'network_error' | 'invalid_response';
    };

interface CachedLookupEntry {
  payload: OpenFoodFactsApiResponse;
  cachedAt: number;
}

type FetchFn = typeof fetch;

const memoryCache = new Map<string, CachedLookupEntry>();
const inFlightPayloads = new Map<string, Promise<{ payload?: OpenFoodFactsApiResponse; error?: 'timeout' | 'rate_limited' | 'network_error' | 'invalid_response' }>>();

let storageHydrated = false;

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restriction errors
  }
  return null;
}

function hydrateMemoryCacheFromStorage(now = Date.now()) {
  if (storageHydrated) return;
  storageHydrated = true;

  const storage = getSafeStorage();
  if (!storage) return;

  try {
    const raw = storage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CachedLookupEntry>;
    if (!parsed || typeof parsed !== 'object') return;

    for (const [key, entry] of Object.entries(parsed)) {
      if (
        entry &&
        typeof entry.cachedAt === 'number' &&
        now - entry.cachedAt < CACHE_TTL_MS &&
        entry.payload &&
        typeof entry.payload === 'object'
      ) {
        memoryCache.set(key, entry);
      }
    }
  } catch {
    // Ignore corrupted cache entries cleanly
  }
}

function persistMemoryCacheToStorage(now = Date.now()) {
  const storage = getSafeStorage();
  if (!storage) return;

  try {
    const entries = Array.from(memoryCache.entries())
      .filter(([, entry]) => now - entry.cachedAt < CACHE_TTL_MS)
      .sort((a, b) => b[1].cachedAt - a[1].cachedAt)
      .slice(0, MAX_CACHE_ENTRIES);

    const record: Record<string, CachedLookupEntry> = {};
    for (const [key, entry] of entries) {
      record[key] = entry;
    }
    storage.setItem(CACHE_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore quota or serialization issues
  }
}

function getCachedEntry(barcode: string, now = Date.now()): CachedLookupEntry | null {
  hydrateMemoryCacheFromStorage(now);
  const entry = memoryCache.get(barcode);
  if (!entry) return null;
  if (now - entry.cachedAt >= CACHE_TTL_MS) {
    memoryCache.delete(barcode);
    return null;
  }
  return entry;
}

function setCachedEntry(barcode: string, payload: OpenFoodFactsApiResponse, now = Date.now()) {
  hydrateMemoryCacheFromStorage(now);
  if (memoryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) {
      memoryCache.delete(oldestKey);
    }
  }
  memoryCache.set(barcode, { payload, cachedAt: now });
  persistMemoryCacheToStorage(now);
}

export function clearBarcodeLookupCache() {
  memoryCache.clear();
  inFlightPayloads.clear();
  storageHydrated = true;
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.removeItem(CACHE_STORAGE_KEY);
    } catch {
      // Ignore storage failures
    }
  }
}

export interface LookupBarcodeOptions {
  timeoutMs?: number;
  fetchImpl?: FetchFn;
  bypassCache?: boolean;
}

async function fetchOpenFoodFactsPayload(
  cleanBarcode: string,
  timeoutMs: number,
  fetchImpl: FetchFn
): Promise<{
  payload?: OpenFoodFactsApiResponse;
  error?: 'timeout' | 'rate_limited' | 'network_error' | 'invalid_response';
}> {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  const url = `${OPEN_FOOD_FACTS_BASE_URL}/${encodeURIComponent(cleanBarcode)}.json?fields=${encodeURIComponent(REQUEST_FIELDS)}`;

  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-User-Agent': 'FoodWise/1.0 (https://foodwise.app)',
      },
      signal: controller.signal,
    });

    if (response.status === 404) {
      return { payload: { code: cleanBarcode, status: 0, status_verbose: 'product not found' } };
    }

    if (response.status === 429) {
      return { error: 'rate_limited' };
    }

    if (!response.ok) {
      return { error: 'network_error' };
    }

    const json = (await response.json()) as unknown;
    if (!json || typeof json !== 'object') {
      return { error: 'invalid_response' };
    }

    return { payload: json as OpenFoodFactsApiResponse };
  } catch (err) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'name' in err &&
      (err as { name?: string }).name === 'AbortError'
    ) {
      return { error: 'timeout' };
    }
    return { error: 'network_error' };
  } finally {
    clearTimeout(timeoutHandle);
  }
}

export async function lookupProductByBarcode(
  rawBarcode: string,
  availableCategories: string[],
  availableUnits: string[],
  options?: LookupBarcodeOptions
): Promise<BarcodeLookupResult> {
  const cleanBarcode = normalizeBarcodeInput(rawBarcode);
  if (!isValidBarcodeInput(cleanBarcode)) {
    return {
      status: 'invalid_barcode',
      barcode: cleanBarcode,
    };
  }

  if (!options?.bypassCache) {
    const cached = getCachedEntry(cleanBarcode);
    if (cached) {
      const parsed = parseOpenFoodFactsResponse(
        cleanBarcode,
        cached.payload,
        availableCategories,
        availableUnits
      );
      return parsed.status === 'found'
        ? { status: 'found', barcode: cleanBarcode, data: parsed.data, fromCache: true }
        : { status: 'not_found', barcode: cleanBarcode, fromCache: true };
    }
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options?.fetchImpl ?? fetch;

  let pending = inFlightPayloads.get(cleanBarcode);
  if (!pending) {
    pending = fetchOpenFoodFactsPayload(cleanBarcode, timeoutMs, fetchImpl).finally(() => {
      inFlightPayloads.delete(cleanBarcode);
    });
    inFlightPayloads.set(cleanBarcode, pending);
  }

  const outcome = await pending;
  if (outcome.error || !outcome.payload) {
    return {
      status: 'error',
      barcode: cleanBarcode,
      reason: outcome.error ?? 'network_error',
    };
  }

  setCachedEntry(cleanBarcode, outcome.payload);

  const parsed = parseOpenFoodFactsResponse(
    cleanBarcode,
    outcome.payload,
    availableCategories,
    availableUnits
  );

  return parsed.status === 'found'
    ? { status: 'found', barcode: cleanBarcode, data: parsed.data, fromCache: false }
    : { status: 'not_found', barcode: cleanBarcode, fromCache: false };
}
