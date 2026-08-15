import type { Category, CatalogItem } from './types';

/*
 * The fixture menu, as plain data (data-model.md, FR-037 - FR-042).
 *
 * Real Sudanese restaurant content at plausible Sudanese Pound prices, in
 * integer minor units. Placeholder or lorem-ipsum text is a defect (FR-037),
 * and not a pedantic one: Arabic layout bugs — joining, wrapping, truncation,
 * bidi runs around a figure — surface only with real Arabic.
 *
 * This module is deliberately free of any bundler feature, so the Playwright
 * specs can import it directly to derive what they expect on screen. Image
 * URLs are resolved in ./menu.ts, which is the module the application uses.
 *
 * The shape of this set is load-bearing and is asserted by
 * tests/unit/fixtures.test.ts rather than trusted:
 *
 *   - desserts holds exactly 3 items, grills holds 28  (FR-038)
 *   - 28 > 27 is what makes the grid actually scroll at 1920x1080  (FR-042)
 *   - ~1/3 of items have no image, spread across all eight categories,
 *     so the designed no-image plate is exercised in every ramp colour (FR-039)
 *   - `كباب حلة سوداني بالبصل والطماطم` (31 chars) truncates and
 *     `سمك مشوي بالتتبيلة السودانية` (28) wraps to two lines  (FR-040)
 *   - the dearest items reach a five-digit total  (FR-041)
 *   - no Arabic-Indic digit appears in any string  (FR-005a)
 *
 * Prices are integer minor units, and **one minor unit is one whole Sudanese
 * Pound** (FR-093a): `3_800` is 3,800 SDG.
 *
 * T015 — every price here was divided by 100 in feature 002 Story 1. Feature
 * 001 wrote them as piastres (`380_000` for the same 3,800 SDG), which
 * contradicted FR-093a. The correction landed before any price reached SQLite;
 * see plan.md *Deviation 1* and src/lib/money.ts for why it could not wait.
 */

export const categories: Category[] = [
  { id: 'grills', name: 'مشويات', order: 1 },
  { id: 'sandwiches', name: 'ساندويتشات', order: 2 },
  { id: 'rice', name: 'أرز', order: 3 },
  { id: 'stews', name: 'ملاح', order: 4 },
  { id: 'salads', name: 'سلطات', order: 5 },
  { id: 'hot-drinks', name: 'مشروبات ساخنة', order: 6 },
  { id: 'cold-drinks', name: 'مشروبات باردة', order: 7 },
  { id: 'desserts', name: 'حلويات', order: 8 },
];

export const catalogItems: CatalogItem[] = [
  // ---- مشويات — 28 items. The category that overflows the grid at 1920. ----
  { id: 'shawaya-dani', name: 'شواية لحم ضاني', categoryId: 'grills', priceMinor: 3_800, imageSlug: 'shawaya-dani' },
  // 31 characters — the truncation case (FR-040).
  { id: 'kabab-hella', name: 'كباب حلة سوداني بالبصل والطماطم', categoryId: 'grills', priceMinor: 4_500, imageSlug: 'kabab-hella' },
  { id: 'tikka-lahm', name: 'تكة لحم', categoryId: 'grills', priceMinor: 3_200, imageSlug: 'tikka-lahm' },
  { id: 'shish-tawook', name: 'شيش طاووق', categoryId: 'grills', priceMinor: 3_000, imageSlug: 'shish-tawook' },
  { id: 'rish-dani', name: 'ريش ضاني مشوية', categoryId: 'grills', priceMinor: 4_200, imageSlug: 'rish-dani' },
  { id: 'kofta-mashwiya', name: 'كفتة مشوية', categoryId: 'grills', priceMinor: 2_800, imageSlug: 'kofta-mashwiya' },
  { id: 'dajaj-nisf', name: 'دجاج مشوي نصف', categoryId: 'grills', priceMinor: 3_500, imageSlug: 'dajaj-nisf' },
  { id: 'dajaj-kamil', name: 'دجاج مشوي كامل', categoryId: 'grills', priceMinor: 6_200, imageSlug: 'dajaj-kamil' },
  { id: 'samak-bulti', name: 'سمك بلطي مشوي', categoryId: 'grills', priceMinor: 4_000, imageSlug: 'samak-bulti' },
  { id: 'kibda-mashwiya', name: 'كبدة مشوية', categoryId: 'grills', priceMinor: 2_600, imageSlug: 'kibda-mashwiya' },
  { id: 'tihal-mashwi', name: 'طحال مشوي', categoryId: 'grills', priceMinor: 2_400 },
  { id: 'lahm-mafroom', name: 'لحم مفروم مشوي', categoryId: 'grills', priceMinor: 2_900 },
  { id: 'ajniha-thoom', name: 'أجنحة دجاج مشوية بالثوم', categoryId: 'grills', priceMinor: 2_500, imageSlug: 'ajniha-thoom' },
  { id: 'shawaya-mushakkala', name: 'شواية مشكلة للشخصين', categoryId: 'grills', priceMinor: 8_900, imageSlug: 'shawaya-mushakkala' },
  { id: 'sujuk-sudani', name: 'سجق سوداني مشوي', categoryId: 'grills', priceMinor: 2_700 },
  { id: 'dani-fahm', name: 'لحم ضاني بالفحم', categoryId: 'grills', priceMinor: 4_000, imageSlug: 'dani-fahm' },
  { id: 'sudoor-dajaj', name: 'صدور دجاج مشوية', categoryId: 'grills', priceMinor: 3_100, imageSlug: 'sudoor-dajaj' },
  { id: 'kabab-filfil', name: 'كباب لحم بالفلفل', categoryId: 'grills', priceMinor: 3_300 },
  // 28 characters — the two-line wrap case (FR-040).
  { id: 'samak-tatbila', name: 'سمك مشوي بالتتبيلة السودانية', categoryId: 'grills', priceMinor: 4_700, imageSlug: 'samak-tatbila' },
  { id: 'mashawi-kabira', name: 'مشاوي مشكلة كبيرة', categoryId: 'grills', priceMinor: 9_500, imageSlug: 'mashawi-kabira' },
  { id: 'tikka-dajaj', name: 'تكة دجاج', categoryId: 'grills', priceMinor: 2_800, imageSlug: 'tikka-dajaj' },
  { id: 'rish-baqari', name: 'ريش بقري', categoryId: 'grills', priceMinor: 4_400, imageSlug: 'rish-baqari' },
  { id: 'lahm-ras', name: 'لحم راس', categoryId: 'grills', priceMinor: 2_600 },
  { id: 'marara', name: 'مرارة', categoryId: 'grills', priceMinor: 2_300 },
  { id: 'umm-fatfat', name: 'أم فتفت', categoryId: 'grills', priceMinor: 2_500 },
  { id: 'shayya-basal', name: 'شية لحم بالبصل', categoryId: 'grills', priceMinor: 3_400, imageSlug: 'shayya-basal' },
  { id: 'kabab-biryani', name: 'كباب برياني', categoryId: 'grills', priceMinor: 3_200 },
  { id: 'kibda-iskandarani', name: 'كبدة اسكندراني بالفلفل الأخضر', categoryId: 'grills', priceMinor: 3_000 },

  // ---- ساندويتشات — 8 items ----
  { id: 'sand-shawarma-lahm', name: 'ساندويتش شاورما لحم', categoryId: 'sandwiches', priceMinor: 1_800, imageSlug: 'sand-shawarma-lahm' },
  { id: 'sand-shawarma-dajaj', name: 'ساندويتش شاورما دجاج', categoryId: 'sandwiches', priceMinor: 1_700, imageSlug: 'sand-shawarma-dajaj' },
  { id: 'sand-falafel', name: 'ساندويتش فلافل', categoryId: 'sandwiches', priceMinor: 900, imageSlug: 'sand-falafel' },
  { id: 'sand-kibda', name: 'ساندويتش كبدة', categoryId: 'sandwiches', priceMinor: 1_500, imageSlug: 'sand-kibda' },
  { id: 'sand-taamiya', name: 'ساندويتش طعمية بالسلطة', categoryId: 'sandwiches', priceMinor: 1_000 },
  { id: 'sand-burger', name: 'ساندويتش برجر لحم', categoryId: 'sandwiches', priceMinor: 2_000, imageSlug: 'sand-burger' },
  { id: 'sand-sujuk', name: 'ساندويتش سجق', categoryId: 'sandwiches', priceMinor: 1_600 },
  { id: 'sand-bayd-jibna', name: 'ساندويتش بيض بالجبنة', categoryId: 'sandwiches', priceMinor: 1_200 },

  // ---- أرز — 6 items ----
  { id: 'ruz-khalta', name: 'رز بالخلطة', categoryId: 'rice', priceMinor: 2_000, imageSlug: 'ruz-khalta' },
  { id: 'biryani-dajaj', name: 'برياني دجاج', categoryId: 'rice', priceMinor: 3_200, imageSlug: 'biryani-dajaj' },
  { id: 'biryani-lahm', name: 'برياني لحم', categoryId: 'rice', priceMinor: 3_800, imageSlug: 'biryani-lahm' },
  { id: 'ruz-abyad', name: 'رز أبيض', categoryId: 'rice', priceMinor: 1_200 },
  { id: 'kabsa-dani', name: 'كبسة لحم ضاني', categoryId: 'rice', priceMinor: 4_000, imageSlug: 'kabsa-dani' },
  { id: 'ruz-khudar', name: 'رز بالخضار', categoryId: 'rice', priceMinor: 1_800 },

  // ---- ملاح — 6 items. The Sudanese word for stew, not the pan-Arab يخنة. ----
  { id: 'mulah-rob', name: 'ملاح روب', categoryId: 'stews', priceMinor: 2_200, imageSlug: 'mulah-rob' },
  { id: 'mulah-taglia', name: 'ملاح تقلية', categoryId: 'stews', priceMinor: 2_400, imageSlug: 'mulah-taglia' },
  { id: 'mulah-weka', name: 'ملاح ويكة', categoryId: 'stews', priceMinor: 2_100, imageSlug: 'mulah-weka' },
  { id: 'mulah-bamia', name: 'ملاح بامية', categoryId: 'stews', priceMinor: 2_300, imageSlug: 'mulah-bamia' },
  { id: 'mulah-sharmoot', name: 'ملاح شرموط', categoryId: 'stews', priceMinor: 2_600 },
  { id: 'mulah-naimiya', name: 'ملاح نعيمية', categoryId: 'stews', priceMinor: 2_500 },

  // ---- سلطات — 5 items ----
  { id: 'salata-khadra', name: 'سلطة خضراء', categoryId: 'salads', priceMinor: 900, imageSlug: 'salata-khadra' },
  { id: 'salata-zabadi', name: 'سلطة زبادي بالخيار', categoryId: 'salads', priceMinor: 1_000, imageSlug: 'salata-zabadi' },
  { id: 'salata-aswad', name: 'سلطة أسود بالطحينة', categoryId: 'salads', priceMinor: 1_100, imageSlug: 'salata-aswad' },
  { id: 'salata-tamatim', name: 'سلطة طماطم بالبصل', categoryId: 'salads', priceMinor: 850 },
  { id: 'dagga-sudaniya', name: 'دقة سودانية', categoryId: 'salads', priceMinor: 800 },

  // ---- مشروبات ساخنة — 7 items ----
  { id: 'shai-naanaa', name: 'شاي بالنعناع', categoryId: 'hot-drinks', priceMinor: 400, imageSlug: 'shai-naanaa' },
  { id: 'shai-halib', name: 'شاي بالحليب', categoryId: 'hot-drinks', priceMinor: 500, imageSlug: 'shai-halib' },
  { id: 'gahwa-jabana', name: 'قهوة سودانية بالجبنة', categoryId: 'hot-drinks', priceMinor: 700, imageSlug: 'gahwa-jabana' },
  { id: 'gahwa-turki', name: 'قهوة تركي', categoryId: 'hot-drinks', priceMinor: 600, imageSlug: 'gahwa-turki' },
  { id: 'karkade-sakhin', name: 'كركديه ساخن', categoryId: 'hot-drinks', priceMinor: 500 },
  { id: 'helba', name: 'حلبة', categoryId: 'hot-drinks', priceMinor: 450 },
  { id: 'nescafe-halib', name: 'نسكافيه بالحليب', categoryId: 'hot-drinks', priceMinor: 650 },

  // ---- مشروبات باردة — 8 items ----
  { id: 'asir-manga', name: 'عصير مانجو طازج', categoryId: 'cold-drinks', priceMinor: 900, imageSlug: 'asir-manga' },
  { id: 'asir-guava', name: 'عصير جوافة', categoryId: 'cold-drinks', priceMinor: 850, imageSlug: 'asir-guava' },
  { id: 'asir-laymoon', name: 'عصير ليمون بالنعناع', categoryId: 'cold-drinks', priceMinor: 800, imageSlug: 'asir-laymoon' },
  { id: 'karkade-barid', name: 'كركديه بارد', categoryId: 'cold-drinks', priceMinor: 700, imageSlug: 'karkade-barid' },
  { id: 'tabaldi', name: 'تبلدي', categoryId: 'cold-drinks', priceMinor: 750, imageSlug: 'tabaldi' },
  { id: 'aradeib', name: 'عرديب', categoryId: 'cold-drinks', priceMinor: 750, imageSlug: 'aradeib' },
  { id: 'maya-maadaniya', name: 'مياه معدنية', categoryId: 'cold-drinks', priceMinor: 300 },
  { id: 'mashroob-ghazi', name: 'مشروب غازي', categoryId: 'cold-drinks', priceMinor: 500 },

  // ---- حلويات — exactly 3 items. The sparse-category case (FR-038). ----
  { id: 'creme-caramel', name: 'كريم كراميل', categoryId: 'desserts', priceMinor: 1_200, imageSlug: 'creme-caramel' },
  { id: 'basbousa-gishta', name: 'بسبوسة بالقشطة', categoryId: 'desserts', priceMinor: 1_100, imageSlug: 'basbousa-gishta' },
  { id: 'mahalabiya-fustuq', name: 'مهلبية بالفستق', categoryId: 'desserts', priceMinor: 1_300 },
];
