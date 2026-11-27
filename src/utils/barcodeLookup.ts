import { isValidHttpUrl } from './validation';

export interface OpenFoodFactsProductPayload {
  code?: unknown;
  product_name?: unknown;
  product_name_en?: unknown;
  generic_name?: unknown;
  generic_name_en?: unknown;
  brands?: unknown;
  categories?: unknown;
  categories_tags?: unknown;
  quantity?: unknown;
  packaging?: unknown;
  image_front_url?: unknown;
  image_url?: unknown;
}

export interface OpenFoodFactsApiResponse {
  code?: unknown;
  status?: unknown;
  status_verbose?: unknown;
  product?: OpenFoodFactsProductPayload | null;
}

export type AutoFillFieldKey =
  | 'name'
  | 'brand'
  | 'category'
  | 'packageSize'
  | 'unit'
  | 'imageUrl';

export interface BarcodeAutoFillData {
  barcode: string;
  name?: string;
  brand?: string;
  category?: string;
  packageSize?: string;
  unit?: string;
  imageUrl?: string;
}

export interface ProductAutoFillDraft {
  name: string;
  brand: string;
  category: string;
  packageSize: string;
  unit: string;
  imageUrl: string;
}

export type ParsedBarcodeLookup =
  | {
      status: 'found';
      data: BarcodeAutoFillData;
    }
  | {
      status: 'not_found';
    };

const MAX_BARCODE_LENGTH = 64;
const MIN_BARCODE_LENGTH = 4;
const MAX_NAME_LENGTH = 120;
const MAX_BRAND_LENGTH = 80;
const MAX_PACKAGE_SIZE_LENGTH = 40;
const MAX_IMAGE_URL_LENGTH = 500;

const MEANINGLESS_VALUES = new Set([
  'unknown',
  'unknown product',
  'unknown brand',
  'n/a',
  'na',
  'null',
  'undefined',
  'none',
  'not specified',
  'not available',
  'no name',
  'sans nom',
  'inconnu',
  'generic',
  'other',
  'tbd',
]);

export function normalizeBarcodeInput(raw: string): string {
  return raw.trim();
}

export function isValidBarcodeInput(raw: string): boolean {
  const clean = normalizeBarcodeInput(raw);
  if (clean.length < MIN_BARCODE_LENGTH || clean.length > MAX_BARCODE_LENGTH) {
    return false;
  }
  return /^[A-Za-z0-9\-_.]{4,64}$/.test(clean);
}

export function sanitizeBarcodeField(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  const collapsed = value.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';

  const lowered = collapsed.toLowerCase();
  if (MEANINGLESS_VALUES.has(lowered)) {
    return '';
  }

  // Reject values consisting only of punctuation, symbols, or digits?
  // Note: allow pure digits only if length > 0? Wait - product name/brand of "---" or "???" is meaningless.
  if (/^[-_./\\?#*•·~+=|]+$/.test(collapsed)) {
    return '';
  }

  return collapsed.slice(0, maxLength).trim();
}

export function extractProductName(product: OpenFoodFactsProductPayload): string | undefined {
  const candidates = [
    product.product_name_en,
    product.product_name,
    product.generic_name_en,
    product.generic_name,
  ];

  for (const candidate of candidates) {
    const clean = sanitizeBarcodeField(candidate, MAX_NAME_LENGTH);
    if (clean) {
      return clean;
    }
  }
  return undefined;
}

export function extractProductBrand(product: OpenFoodFactsProductPayload): string | undefined {
  if (typeof product.brands !== 'string') return undefined;

  const rawParts = product.brands
    .split(',')
    .map((part) => sanitizeBarcodeField(part, MAX_BRAND_LENGTH))
    .filter(Boolean);

  if (rawParts.length === 0) return undefined;

  const seen = new Set<string>();
  const uniqueParts: string[] = [];
  for (const part of rawParts) {
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueParts.push(part);
    }
  }

  const joined = uniqueParts.join(', ');
  if (joined.length <= MAX_BRAND_LENGTH) {
    return joined;
  }

  // Keep as many complete brand tokens as fit cleanly within MAX_BRAND_LENGTH
  let result = uniqueParts[0].slice(0, MAX_BRAND_LENGTH).trim();
  for (let i = 1; i < uniqueParts.length; i += 1) {
    const next = `${result}, ${uniqueParts[i]}`;
    if (next.length > MAX_BRAND_LENGTH) break;
    result = next;
  }
  return result || undefined;
}

type CanonicalCategoryKey =
  | 'snacks'
  | 'beverages'
  | 'dairy'
  | 'bakery'
  | 'produce'
  | 'staples'
  | 'packaged'
  | 'personal_care';

interface CategoryMatcherRule {
  bucket: CanonicalCategoryKey;
  keywords: string[];
  shopSynonyms: string[];
}

const CATEGORY_MATCHERS: CategoryMatcherRule[] = [
  {
    bucket: 'snacks',
    keywords: [
      'chocolate',
      'chocolates',
      'cocoa spread',
      'hazelnut spread',
      'confectionary',
      'confectionery',
      'biscuit',
      'biscuits',
      'cookie',
      'cookies',
      'cracker',
      'crackers',
      'chips',
      'crisps',
      'snack',
      'snacks',
      'namkeen',
      'wafer',
      'wafers',
      'candy',
      'candies',
      'sweet',
      'sweets',
      'popcorn',
      'pretzel',
      'granola bar',
      'chocolate bar',
      'energy bar',
    ],
    shopSynonyms: ['snacks & biscuits', 'snacks', 'biscuits', 'confectionery', 'sweets'],
  },
  {
    bucket: 'beverages',
    keywords: [
      'beverage',
      'beverages',
      'soft drink',
      'soft drinks',
      'soda',
      'sodas',
      'carbonated drink',
      'cola',
      'juice',
      'juices',
      'fruit juice',
      'nectar',
      'tea',
      'teas',
      'coffee',
      'coffees',
      'water',
      'mineral water',
      'spring water',
      'energy drink',
      'sports drink',
      'lemonade',
      'iced tea',
      'squash',
      'drink',
      'drinks',
    ],
    shopSynonyms: ['beverages', 'drinks', 'soft drinks', 'juices'],
  },
  {
    bucket: 'dairy',
    keywords: [
      'dairy',
      'milk',
      'milks',
      'yogurt',
      'yoghurt',
      'curd',
      'paneer',
      'cheese',
      'cheeses',
      'butter',
      'ghee',
      'cream',
      'egg',
      'eggs',
      'buttermilk',
      'lassi',
      'ice cream',
      'kefir',
    ],
    shopSynonyms: ['dairy & eggs', 'dairy', 'milk', 'eggs'],
  },
  {
    bucket: 'bakery',
    keywords: [
      'bakery',
      'bread',
      'breads',
      'cake',
      'cakes',
      'pastry',
      'pastries',
      'muffin',
      'muffins',
      'bun',
      'buns',
      'croissant',
      'rusk',
      'toast',
      'bagel',
      'donut',
      'doughnut',
      'baked',
    ],
    shopSynonyms: ['bakery', 'bread', 'baked goods'],
  },
  {
    bucket: 'produce',
    keywords: [
      'fruit',
      'fruits',
      'vegetable',
      'vegetables',
      'fresh produce',
      'produce',
      'apple',
      'apples',
      'banana',
      'bananas',
      'tomato',
      'tomatoes',
      'potato',
      'potatoes',
      'onion',
      'onions',
      'salad',
      'berries',
      'citrus',
      'leafy green',
    ],
    shopSynonyms: ['fruits & vegetables', 'fruits', 'vegetables', 'produce'],
  },
  {
    bucket: 'staples',
    keywords: [
      'rice',
      'flour',
      'flours',
      'atta',
      'maida',
      'wheat',
      'grain',
      'grains',
      'cereal',
      'cereals',
      'oats',
      'oatmeal',
      'pasta',
      'lentil',
      'lentils',
      'dal',
      'pulse',
      'pulses',
      'legume',
      'legumes',
      'bean',
      'beans',
      'sugar',
      'salt',
      'spice',
      'spices',
      'masala',
      'cooking oil',
      'vegetable oil',
      'olive oil',
      'sunflower oil',
      'mustard oil',
      'oil',
      'staple',
      'staples',
    ],
    shopSynonyms: ['grains & staples', 'staples', 'grains', 'groceries', 'pantry'],
  },
  {
    bucket: 'packaged',
    keywords: [
      'noodle',
      'noodles',
      'instant noodle',
      'instant noodles',
      'ramen',
      'vermicelli',
      'ketchup',
      'sauce',
      'sauces',
      'condiment',
      'condiments',
      'soup',
      'soups',
      'canned',
      'ready meal',
      'ready meals',
      'pickle',
      'pickles',
      'jam',
      'jams',
      'spread',
      'spreads',
      'peanut butter',
      'honey',
      'vinegar',
      'breakfast cereal',
    ],
    shopSynonyms: ['packaged food', 'packaged', 'instant food', 'condiments'],
  },
  {
    bucket: 'personal_care',
    keywords: [
      'personal care',
      'hygiene',
      'soap',
      'soaps',
      'shampoo',
      'conditioner',
      'toothpaste',
      'toothbrush',
      'oral care',
      'deodorant',
      'lotion',
      'moisturizer',
      'skincare',
      'skin care',
      'body wash',
      'sanitizer',
      'handwash',
      'cosmetic',
      'cosmetics',
    ],
    shopSynonyms: ['personal care', 'hygiene', 'toiletries', 'bath & body'],
  },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholeKeyword(haystack: string, keyword: string): boolean {
  const regex = new RegExp(`(^|[^a-z0-9])${escapeRegExp(keyword)}([^a-z0-9]|$)`, 'i');
  return regex.test(haystack);
}

function matchBucketToShopCategory(
  rule: CategoryMatcherRule,
  availableCategories: string[]
): string | undefined {
  const cleanCategories = availableCategories.map((c) => c.trim()).filter(Boolean);
  if (cleanCategories.length === 0) return undefined;

  for (const synonym of rule.shopSynonyms) {
    const exact = cleanCategories.find((c) => c.toLowerCase() === synonym);
    if (exact) return exact;
  }

  for (const synonym of rule.shopSynonyms) {
    const partial = cleanCategories.find(
      (c) => c.toLowerCase().includes(synonym) || synonym.includes(c.toLowerCase())
    );
    if (partial) return partial;
  }

  return undefined;
}

export function mapExternalCategoryToFoodWise(
  categoriesTags: unknown,
  categoriesText: unknown,
  availableCategories: string[]
): string | undefined {
  const tokens: string[] = [];

  if (Array.isArray(categoriesTags)) {
    for (const tag of categoriesTags) {
      if (typeof tag === 'string') {
        const cleanedTag = tag
          .replace(/^[a-z]{2,3}:/i, '')
          .replace(/[-_]+/g, ' ')
          .trim()
          .toLowerCase();
        if (cleanedTag) tokens.push(cleanedTag);
      }
    }
  }

  if (typeof categoriesText === 'string') {
    const cleanedText = sanitizeBarcodeField(categoriesText, 400).toLowerCase();
    if (cleanedText) tokens.push(cleanedText);
  }

  if (tokens.length === 0) return undefined;
  const combined = tokens.join(' | ');

  for (const rule of CATEGORY_MATCHERS) {
    const matched = rule.keywords.some((kw) => containsWholeKeyword(combined, kw));
    if (matched) {
      const shopCategory = matchBucketToShopCategory(rule, availableCategories);
      if (shopCategory) {
        return shopCategory;
      }
    }
  }

  return undefined;
}

function normalizeMeasurementUnit(rawUnit: string): string {
  const lowered = rawUnit.trim().toLowerCase();
  switch (lowered) {
    case 'ml':
    case 'milliliter':
    case 'milliliters':
    case 'millilitre':
    case 'millilitres':
      return 'ml';
    case 'l':
    case 'lt':
    case 'ltr':
    case 'liter':
    case 'liters':
    case 'litre':
    case 'litres':
      return 'L';
    case 'g':
    case 'gm':
    case 'gms':
    case 'gram':
    case 'grams':
      return 'g';
    case 'kg':
    case 'kgs':
    case 'kilogram':
    case 'kilograms':
      return 'kg';
    case 'cl':
      return 'cl';
    case 'dl':
      return 'dl';
    case 'oz':
      return 'oz';
    case 'fl oz':
      return 'fl oz';
    case 'lb':
    case 'lbs':
      return 'lb';
    case 'pcs':
    case 'pc':
    case 'piece':
    case 'pieces':
      return 'pcs';
    case 'pack':
    case 'packs':
    case 'pkt':
    case 'pkts':
      return 'pack';
    default:
      return lowered;
  }
}

export function parsePackageSizeAndUnit(
  quantityRaw: unknown,
  availableUnits: string[]
): { packageSize?: string; unit?: string } {
  const sanitized = sanitizeBarcodeField(quantityRaw, 60);
  if (!sanitized) return {};

  // Remove European estimated weight symbol ("400 g e" or "500 ml ℮")
  const cleaned = sanitized.replace(/\s+[e℮]$/i, '').trim();
  if (!cleaned) return {};

  // Match multi-pack patterns like "6 x 200 ml" or "4x50g"
  const multiPackMatch = cleaned.match(
    /^(\d+)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(ml|millilitres?|milliliters?|l|lt|ltr|litres?|liters?|g|gm|gms|grams?|kg|kgs|kilograms?|cl|dl|oz|lb|lbs|pcs?|pieces?)\b/i
  );
  if (multiPackMatch) {
    const count = multiPackMatch[1];
    const amount = multiPackMatch[2].replace(',', '.');
    const unitNorm = normalizeMeasurementUnit(multiPackMatch[3]);
    const formatted = `${count} x ${amount} ${unitNorm}`.slice(0, MAX_PACKAGE_SIZE_LENGTH).trim();

    const packUnit = availableUnits.find((u) => u.toLowerCase() === 'pack');
    const pcsUnit = availableUnits.find((u) => u.toLowerCase() === 'pcs');
    return {
      packageSize: formatted,
      unit: packUnit ?? pcsUnit,
    };
  }

  // Match single measurement like "500 ml", "1 litre", "400g", "1.5 kg", "12 pcs"
  const singleMatch = cleaned.match(
    /(\d+(?:[.,]\d+)?)\s*(ml|millilitres?|milliliters?|l|lt|ltr|litres?|liters?|g|gm|gms|grams?|kg|kgs|kilograms?|cl|dl|fl\s*oz|oz|lb|lbs|pcs?|pieces?|packs?|pkts?)\b/i
  );

  if (singleMatch) {
    const amount = singleMatch[1].replace(',', '.');
    const unitNorm = normalizeMeasurementUnit(singleMatch[2]);
    const formatted = `${amount} ${unitNorm}`.slice(0, MAX_PACKAGE_SIZE_LENGTH).trim();

    // Packaged retail products (500 ml bottle, 1 kg pack, 400 g jar) should track inventory
    // per item/unit ('pcs' / 'pack') rather than converting "500 ml" into 500 inventory units.
    const pcsUnit = availableUnits.find((u) => u.toLowerCase() === 'pcs');
    const packUnit = availableUnits.find((u) => u.toLowerCase() === 'pack');
    const preferredInventoryUnit =
      unitNorm === 'pack' ? (packUnit ?? pcsUnit) : pcsUnit;

    return {
      packageSize: formatted,
      unit: preferredInventoryUnit,
    };
  }

  // Non-numeric / non-standard quantity string still works safely as packageSize if short & clean,
  // while leaving the inventory unit unchanged.
  const fallbackSize = cleaned.slice(0, MAX_PACKAGE_SIZE_LENGTH).trim();
  return fallbackSize ? { packageSize: fallbackSize } : {};
}

export function extractProductImageUrl(product: OpenFoodFactsProductPayload): string | undefined {
  const candidates = [product.image_front_url, product.image_url];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const trimmed = candidate.trim();
    if (!trimmed || trimmed.length > MAX_IMAGE_URL_LENGTH) continue;
    if (isValidHttpUrl(trimmed)) {
      return trimmed;
    }
  }
  return undefined;
}

export function parseOpenFoodFactsResponse(
  barcode: string,
  payload: OpenFoodFactsApiResponse | null | undefined,
  availableCategories: string[],
  availableUnits: string[]
): ParsedBarcodeLookup {
  const cleanBarcode = normalizeBarcodeInput(barcode);
  if (!payload || payload.status !== 1 || !payload.product || typeof payload.product !== 'object') {
    return { status: 'not_found' };
  }

  const product = payload.product;
  const name = extractProductName(product);
  const brand = extractProductBrand(product);
  const category = mapExternalCategoryToFoodWise(
    product.categories_tags,
    product.categories,
    availableCategories
  );
  const { packageSize, unit } = parsePackageSizeAndUnit(product.quantity, availableUnits);
  const imageUrl = extractProductImageUrl(product);

  const hasUsefulField = Boolean(name || brand || category || packageSize || imageUrl);
  if (!hasUsefulField) {
    return { status: 'not_found' };
  }

  return {
    status: 'found',
    data: {
      barcode: cleanBarcode,
      ...(name ? { name } : {}),
      ...(brand ? { brand } : {}),
      ...(category ? { category } : {}),
      ...(packageSize ? { packageSize } : {}),
      ...(unit ? { unit } : {}),
      ...(imageUrl ? { imageUrl } : {}),
    },
  };
}

export function mergeAutoFillWithDraft(
  current: ProductAutoFillDraft,
  autoFill: BarcodeAutoFillData,
  dirtyFields: ReadonlySet<AutoFillFieldKey>,
  options?: { fillEmptyOnly?: boolean }
): {
  nextValues: ProductAutoFillDraft;
  appliedFields: AutoFillFieldKey[];
} {
  const fillEmptyOnly = Boolean(options?.fillEmptyOnly);
  const nextValues: ProductAutoFillDraft = { ...current };
  const appliedFields: AutoFillFieldKey[] = [];

  const candidateFields: AutoFillFieldKey[] = [
    'name',
    'brand',
    'category',
    'packageSize',
    'unit',
    'imageUrl',
  ];

  for (const field of candidateFields) {
    const incoming = autoFill[field];
    if (!incoming) continue;
    if (dirtyFields.has(field)) continue;
    if (fillEmptyOnly && current[field].trim() !== '') continue;

    if (nextValues[field] !== incoming) {
      nextValues[field] = incoming;
      appliedFields.push(field);
    }
  }

  return { nextValues, appliedFields };
}
