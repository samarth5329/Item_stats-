import assert from 'node:assert/strict';
import {
  clearBarcodeLookupCache,
  lookupProductByBarcode,
} from '../services/barcodeLookupService';
import {
  extractProductBrand,
  extractProductName,
  isValidBarcodeInput,
  mapExternalCategoryToFoodWise,
  mergeAutoFillWithDraft,
  parseOpenFoodFactsResponse,
  parsePackageSizeAndUnit,
  sanitizeBarcodeField,
} from './barcodeLookup';

const DEFAULT_CATEGORIES = [
  'Dairy & Eggs',
  'Bakery',
  'Beverages',
  'Snacks & Biscuits',
  'Grains & Staples',
  'Fruits & Vegetables',
  'Packaged Food',
  'Personal Care',
];

const DEFAULT_UNITS = ['pcs', 'kg', 'g', 'L', 'ml', 'pack', 'box', 'bottle'];

async function runTests() {
  // 1. Barcode input validation
  assert.equal(isValidBarcodeInput('3017620422003'), true);
  assert.equal(isValidBarcodeInput(' 8901063010017 '), true);
  assert.equal(isValidBarcodeInput('DEMO-001'), true);
  assert.equal(isValidBarcodeInput('12'), false);
  assert.equal(isValidBarcodeInput('   '), false);
  assert.equal(isValidBarcodeInput('invalid code with spaces'), false);

  // 2. Meaningless field filtering
  assert.equal(sanitizeBarcodeField('Unknown', 120), '');
  assert.equal(sanitizeBarcodeField('  N/A  ', 120), '');
  assert.equal(sanitizeBarcodeField('null', 120), '');
  assert.equal(sanitizeBarcodeField('undefined', 120), '');
  assert.equal(sanitizeBarcodeField('Sans nom', 120), '');
  assert.equal(sanitizeBarcodeField('---', 120), '');
  assert.equal(sanitizeBarcodeField('  Amul   Taaza  ', 120), 'Amul Taaza');

  // 3. Name & brand extraction
  assert.equal(
    extractProductName({
      product_name: 'N/A',
      product_name_en: 'Nutella Hazelnut Spread',
      generic_name_en: 'Spread',
    }),
    'Nutella Hazelnut Spread'
  );
  assert.equal(
    extractProductName({
      product_name: 'Unknown',
      generic_name: 'Whole Milk',
    }),
    'Whole Milk'
  );
  assert.equal(
    extractProductBrand({
      brands: 'Ferrero, unknown, Nutella, ferrero',
    }),
    'Ferrero, Nutella'
  );

  // 4. Category mapping
  assert.equal(
    mapExternalCategoryToFoodWise(['en:dairies', 'en:milks'], 'Milk', DEFAULT_CATEGORIES),
    'Dairy & Eggs'
  );
  assert.equal(
    mapExternalCategoryToFoodWise(['en:snacks', 'en:biscuits-and-cakes'], '', DEFAULT_CATEGORIES),
    'Snacks & Biscuits'
  );
  assert.equal(
    mapExternalCategoryToFoodWise(['en:beverages', 'en:soft-drinks'], '', DEFAULT_CATEGORIES),
    'Beverages'
  );
  assert.equal(
    mapExternalCategoryToFoodWise(['en:rice', 'en:grains'], '', DEFAULT_CATEGORIES),
    'Grains & Staples'
  );
  assert.equal(
    mapExternalCategoryToFoodWise(['en:breads'], '', DEFAULT_CATEGORIES),
    'Bakery'
  );
  assert.equal(
    mapExternalCategoryToFoodWise(['en:fresh-fruits'], '', DEFAULT_CATEGORIES),
    'Fruits & Vegetables'
  );
  assert.equal(
    mapExternalCategoryToFoodWise(['en:instant-noodles'], '', DEFAULT_CATEGORIES),
    'Packaged Food'
  );
  assert.equal(
    mapExternalCategoryToFoodWise(['en:shampoos', 'en:hygiene'], '', DEFAULT_CATEGORIES),
    'Personal Care'
  );
  // Custom shop category synonym fallback
  assert.equal(
    mapExternalCategoryToFoodWise(['en:chocolates'], '', ['Snacks', 'Staples']),
    'Snacks'
  );
  // Unmapped category returns undefined so form leaves current selection untouched
  assert.equal(
    mapExternalCategoryToFoodWise(['en:automotive-accessories'], 'Car parts', DEFAULT_CATEGORIES),
    undefined
  );

  // 5. Package size & unit normalization (never treat "500 ml" as 500 inventory units)
  assert.deepEqual(parsePackageSizeAndUnit('500ml', DEFAULT_UNITS), {
    packageSize: '500 ml',
    unit: 'pcs',
  });
  assert.deepEqual(parsePackageSizeAndUnit('1 litre', DEFAULT_UNITS), {
    packageSize: '1 L',
    unit: 'pcs',
  });
  assert.deepEqual(parsePackageSizeAndUnit('400 g e', DEFAULT_UNITS), {
    packageSize: '400 g',
    unit: 'pcs',
  });
  assert.deepEqual(parsePackageSizeAndUnit('6 x 200 ml', DEFAULT_UNITS), {
    packageSize: '6 x 200 ml',
    unit: 'pack',
  });
  assert.deepEqual(parsePackageSizeAndUnit('Family Pouch', DEFAULT_UNITS), {
    packageSize: 'Family Pouch',
  });

  // 6. Full Open Food Facts payload parsing + XSS image rejection
  const parsedNutella = parseOpenFoodFactsResponse(
    '3017620422003',
    {
      code: '3017620422003',
      status: 1,
      product: {
        product_name_en: 'Nutella',
        brands: 'Ferrero, Nutella',
        categories_tags: ['en:spreads', 'en:chocolate-spreads'],
        quantity: '400 g e',
        image_front_url: 'https://images.openfoodfacts.org/images/products/301/762/042/2003/front.jpg',
      },
    },
    DEFAULT_CATEGORIES,
    DEFAULT_UNITS
  );
  assert.equal(parsedNutella.status, 'found');
  if (parsedNutella.status === 'found') {
    assert.deepEqual(parsedNutella.data, {
      barcode: '3017620422003',
      name: 'Nutella',
      brand: 'Ferrero, Nutella',
      category: 'Snacks & Biscuits',
      packageSize: '400 g',
      unit: 'pcs',
      imageUrl: 'https://images.openfoodfacts.org/images/products/301/762/042/2003/front.jpg',
    });
  }

  // Unsafe URL must be stripped while safe text fields still populate
  const parsedUnsafeImg = parseOpenFoodFactsResponse(
    '8901063010017',
    {
      status: 1,
      product: {
        product_name: 'Parle-G Gold Biscuits',
        brands: 'Parle',
        categories_tags: ['en:biscuits'],
        quantity: '250g',
        image_front_url: 'javascript:alert(1)',
      },
    },
    DEFAULT_CATEGORIES,
    DEFAULT_UNITS
  );
  assert.equal(parsedUnsafeImg.status, 'found');
  if (parsedUnsafeImg.status === 'found') {
    assert.equal(parsedUnsafeImg.data.imageUrl, undefined);
    assert.equal(parsedUnsafeImg.data.packageSize, '250 g');
  }

  // Product not found / empty stub
  assert.deepEqual(
    parseOpenFoodFactsResponse('0000000000000', { status: 0 }, DEFAULT_CATEGORIES, DEFAULT_UNITS),
    { status: 'not_found' }
  );
  assert.deepEqual(
    parseOpenFoodFactsResponse(
      '0000000000000',
      { status: 1, product: { product_name: 'Unknown', brands: 'N/A' } },
      DEFAULT_CATEGORIES,
      DEFAULT_UNITS
    ),
    { status: 'not_found' }
  );

  // 7. User-modification preservation (dirty fields & edit fillEmptyOnly)
  const mergedAdd = mergeAutoFillWithDraft(
    {
      name: 'My Custom Milk Name',
      brand: '',
      category: 'Dairy & Eggs',
      packageSize: '',
      unit: 'pcs',
      imageUrl: '',
    },
    {
      barcode: '8901262041007',
      name: 'Amul Taaza Toned Milk',
      brand: 'Amul',
      category: 'Beverages',
      packageSize: '500 ml',
      unit: 'pcs',
      imageUrl: 'https://example.com/milk.jpg',
    },
    new Set(['name'])
  );
  assert.equal(mergedAdd.nextValues.name, 'My Custom Milk Name');
  assert.equal(mergedAdd.nextValues.brand, 'Amul');
  assert.equal(mergedAdd.nextValues.packageSize, '500 ml');
  assert.equal(mergedAdd.nextValues.imageUrl, 'https://example.com/milk.jpg');
  assert.equal(mergedAdd.appliedFields.includes('name'), false);

  const mergedEdit = mergeAutoFillWithDraft(
    {
      name: 'Existing Shop Name',
      brand: '',
      category: 'Dairy & Eggs',
      packageSize: '1 L',
      unit: 'L',
      imageUrl: '',
    },
    {
      barcode: '8901262041007',
      name: 'New API Name',
      brand: 'Amul',
      category: 'Beverages',
      packageSize: '500 ml',
      unit: 'pcs',
      imageUrl: 'https://example.com/milk.jpg',
    },
    new Set(),
    { fillEmptyOnly: true }
  );
  assert.equal(mergedEdit.nextValues.name, 'Existing Shop Name');
  assert.equal(mergedEdit.nextValues.packageSize, '1 L');
  assert.equal(mergedEdit.nextValues.unit, 'L');
  assert.equal(mergedEdit.nextValues.brand, 'Amul');
  assert.equal(mergedEdit.nextValues.imageUrl, 'https://example.com/milk.jpg');

  // 8. Service behavior: fetch + caching + concurrent deduplication + errors
  clearBarcodeLookupCache();
  let fetchCount = 0;
  let observedUserAgentHeader: string | undefined;

  const mockFetchSuccess: typeof fetch = async (_input, init) => {
    fetchCount += 1;
    const headers = init?.headers as Record<string, string> | undefined;
    observedUserAgentHeader = headers?.['X-User-Agent'];
    return new Response(
      JSON.stringify({
        code: '3017620422003',
        status: 1,
        product: {
          product_name_en: 'Nutella',
          brands: 'Ferrero',
          categories_tags: ['en:chocolate-spreads'],
          quantity: '400 g',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  // Concurrent deduplication
  const [r1, r2] = await Promise.all([
    lookupProductByBarcode('3017620422003', DEFAULT_CATEGORIES, DEFAULT_UNITS, {
      fetchImpl: mockFetchSuccess,
    }),
    lookupProductByBarcode('3017620422003', DEFAULT_CATEGORIES, DEFAULT_UNITS, {
      fetchImpl: mockFetchSuccess,
    }),
  ]);
  assert.equal(fetchCount, 1);
  assert.equal(observedUserAgentHeader, 'FoodWise/1.0 (https://foodwise.app)');
  assert.equal(r1.status, 'found');
  assert.equal(r2.status, 'found');

  // Cached hit
  const r3 = await lookupProductByBarcode('3017620422003', DEFAULT_CATEGORIES, DEFAULT_UNITS, {
    fetchImpl: mockFetchSuccess,
  });
  assert.equal(fetchCount, 1);
  assert.equal(r3.status, 'found');
  if (r3.status === 'found') {
    assert.equal(r3.fromCache, true);
  }

  // Invalid barcode makes zero network calls
  const invalidRes = await lookupProductByBarcode('12', DEFAULT_CATEGORIES, DEFAULT_UNITS, {
    fetchImpl: async () => {
      throw new Error('Should not fetch for invalid barcode');
    },
  });
  assert.equal(invalidRes.status, 'invalid_barcode');

  // 404 returns not_found
  clearBarcodeLookupCache();
  const notFoundRes = await lookupProductByBarcode('9999999999999', DEFAULT_CATEGORIES, DEFAULT_UNITS, {
    fetchImpl: async () => new Response('', { status: 404 }),
  });
  assert.equal(notFoundRes.status, 'not_found');

  // 429 rate limit returns error and is NOT cached
  let rateLimitCalls = 0;
  const rateLimitRes = await lookupProductByBarcode('8888888888888', DEFAULT_CATEGORIES, DEFAULT_UNITS, {
    fetchImpl: async () => {
      rateLimitCalls += 1;
      return new Response('', { status: 429 });
    },
  });
  assert.equal(rateLimitRes.status, 'error');
  if (rateLimitRes.status === 'error') {
    assert.equal(rateLimitRes.reason, 'rate_limited');
  }

  // Subsequent retry actually re-fetches because errors are never cached
  const retryRes = await lookupProductByBarcode('8888888888888', DEFAULT_CATEGORIES, DEFAULT_UNITS, {
    fetchImpl: async () => {
      rateLimitCalls += 1;
      return new Response(
        JSON.stringify({ status: 1, product: { product_name: 'Retry Item' } }),
        { status: 200 }
      );
    },
  });
  assert.equal(rateLimitCalls, 2);
  assert.equal(retryRes.status, 'found');

  // Network error handled safely
  clearBarcodeLookupCache();
  const netErrRes = await lookupProductByBarcode('7777777777777', DEFAULT_CATEGORIES, DEFAULT_UNITS, {
    fetchImpl: async () => {
      throw new TypeError('Failed to fetch');
    },
  });
  assert.equal(netErrRes.status, 'error');
  if (netErrRes.status === 'error') {
    assert.equal(netErrRes.reason, 'network_error');
  }

  console.log('All barcode lookup unit tests passed!');
}

void runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
