/*
 * T039 — the category illustration resolution (FR-030, design decision D3).
 *
 * A category becomes a DRAWING here, and nowhere else.
 *
 * ---------------------------------------------------------------------------
 * Why this is resolved by NAME, when the tint beside it is resolved by hash
 *
 * `categoryTint.ts` hashes the category's primary key, deliberately: the tint
 * carries no meaning, so an arbitrary-but-stable answer is exactly right, and
 * it answers for every category anyone will ever create.
 *
 * The illustration cannot work that way, and design decision D3 is the reason:
 * **a wrong tint is cosmetic, and a coffee cup on the grills category is not.**
 * A hash would put the cold glass on ملاح about one time in nine, and that card
 * is not "differently coloured than expected" — it is visibly, obviously wrong,
 * and it undermines the one thing the image-less card has to earn, which is
 * looking deliberate rather than broken.
 *
 * So the illustration is looked up by what the category IS. That trades total
 * coverage for never being wrong, and `default.svg` is what makes the trade
 * safe — see below.
 *
 * ---------------------------------------------------------------------------
 * Why the default is a designed asset and not a fallback
 *
 * The administrator names categories; nothing constrains them to the eight
 * seeded names. So the unmatched case is not an edge case, it is the ordinary
 * case for every category this client invents, and `design-plan-003.md` §2 says
 * in as many words that the default **must look deliberate, because it will be
 * seen often**. `default.svg` is a covered plate: food-agnostic, drawn in the
 * same register as the other eight, and readable as "a dish" rather than as
 * "we had no picture".
 *
 * ---------------------------------------------------------------------------
 * Why exact match after normalisation, and not fuzzy matching
 *
 * Substring matching looks like more coverage and is a trap: `مشروبات ساخنة`
 * contains `مشروبات`, so a containment pass would put the iced glass on the hot
 * drinks category — reintroducing the exact failure this module exists to
 * prevent, and doing it more confusingly, because it would be right most of the
 * time.
 *
 * The normalisation below absorbs the differences that are genuinely spelling
 * rather than meaning — diacritics, tatweel, alef and yeh and teh-marbuta
 * variants, spacing — so `مشروبات ساخنة` and `مشروبات ساخنه` are one key. What
 * it deliberately does not do is guess.
 */

/**
 * The nine bundled drawings, resolved through Vite the same way the fixture
 * photographs are (`src/fixtures/menu.ts`): bundled and fingerprinted, never
 * fetched, so `tests/e2e/no-network.spec.ts` stays true.
 */
const ILLUSTRATION_URLS = import.meta.glob('../assets/illustrations/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

/**
 * The bundled drawing names. `default` is one of them, not a null case — see
 * the header: the unmatched category is the ordinary case, not an edge case.
 *
 * Declared as a type rather than as an array because nothing iterates it. Every
 * lookup goes through `BY_NAME` below, and a runtime list that nothing reads is
 * a second place for this set to be wrong.
 */
export type IllustrationSlug =
  | 'grills'
  | 'sandwiches'
  | 'rice'
  | 'stews'
  | 'salads'
  | 'hot-drinks'
  | 'cold-drinks'
  | 'desserts'
  | 'default';

function url(slug: IllustrationSlug): string {
  const found = ILLUSTRATION_URLS[`../assets/illustrations/${slug}.svg`];
  if (found === undefined) {
    // Loud at module load rather than a blank image area on every card of one
    // category, which is the failure mode a silent fallback would produce.
    throw new Error(
      `Category illustration missing: src/assets/illustrations/${slug}.svg`,
    );
  }
  return found;
}

/**
 * Normalise an Arabic category name to a lookup key.
 *
 * Every step here absorbs a difference in SPELLING. None of them absorbs a
 * difference in meaning — that is the line this function does not cross.
 */
export function normaliseCategoryName(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      // Harakat, the hamza/maddah marks, and the superscript alef. Written as
      // escapes rather than as literal glyphs on purpose: a combining mark
      // inside a character class is invisible in a diff, and a range built
      // from invisible endpoints is unreviewable.
      .replace(/[\u064B-\u0655\u0670]/g, '')
      // Tatweel — a justification glyph with no phonetic value at all.
      .replace(/\u0640/g, '')
      // Alef with any seat, and the alef-maddah, all fold to bare alef:
      // U+0622 آ, U+0623 أ, U+0625 إ, U+0671 ٱ → U+0627 ا. So أرز and ارز are
      // the same category, typed with and without the hamza key.
      .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
      // Alef-maqsura U+0649 ى → yeh U+064A ي, and teh-marbuta U+0629 ة → heh
      // U+0647 ه: the two word endings Arabic typists disagree about most.
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      // Whitespace, the bidi and zero-width controls U+200B–U+200F, the
      // underscore and the hyphen. So `مشروبات ساخنة` typed with one space,
      // two spaces, or a hyphen is one key — and a stray RLM pasted in from
      // another document does not silently create a second category name.
      .replace(/[\s\u200B-\u200F_-]+/g, '')
  );
}

/**
 * Category name → drawing. Written as normalised keys already, so the table is
 * comparable by eye with what `normaliseCategoryName` produces.
 *
 * The eight seeded names are here, each with the synonyms a real administrator
 * is likely to type instead. Every entry is a name whose MEANING is unambiguous
 * for its drawing — anything arguable is left out and takes the default, which
 * is the safe answer rather than the empty one.
 */
const BY_NAME = new Map<string, IllustrationSlug>(
  (
    [
      // مشويات — the seeded name, plus the singular and the verbal noun.
      [['مشويات', 'مشوي', 'مشويه', 'شواء', 'شوايات', 'مشاوي'], 'grills'],
      // ساندويتشات — spelled with and without the nun, singular and plural.
      [
        ['ساندويتشات', 'ساندويتش', 'سندويتش', 'سندويتشات', 'سندوتشات', 'برجر'],
        'sandwiches',
      ],
      // أرز — normalises to ارز, and برياني is always a rice dish.
      [['ارز', 'رز', 'برياني'], 'rice'],
      // ملاح — the Sudanese stew, plus the soups that share the pot.
      [['ملاح', 'ملاحات', 'شوربه', 'شوربات', 'حساء', 'طواجن', 'يخني'], 'stews'],
      // سلطات — and مقبلات, which is served in the same bowl.
      [['سلطات', 'سلطه', 'مقبلات'], 'salads'],
      // مشروبات ساخنة — and the two drinks that are essentially the category.
      [['مشروباتساخنه', 'ساخنه', 'مشروبساخن', 'شاي', 'قهوه'], 'hot-drinks'],
      // مشروبات باردة. Bare `مشروبات` lands here on purpose: unqualified, it is
      // overwhelmingly the cold list, and a glass is the least wrong drawing for
      // a drink of any temperature.
      [
        ['مشروباتبارده', 'بارده', 'مشروببارد', 'عصائر', 'عصير', 'مشروبات', 'مياه'],
        'cold-drinks',
      ],
      // حلويات.
      [['حلويات', 'حلويه', 'حلوى', 'حلا', 'حلو'], 'desserts'],
    ] as const
  ).flatMap(([names, slug]) =>
    names.map((name) => [normaliseCategoryName(name), slug] as const),
  ),
);

/**
 * The drawing a category shows on an image-less card.
 *
 * Always answers. An unrecognised name is not a failure and does not return
 * undefined — it returns the covered plate, which is a designed state (X-3d).
 */
export function illustrationForCategory(categoryName: string): string {
  return url(BY_NAME.get(normaliseCategoryName(categoryName)) ?? 'default');
}
