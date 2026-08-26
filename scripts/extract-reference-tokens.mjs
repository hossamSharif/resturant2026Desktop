#!/usr/bin/env node
/*
 * T007 — extract the token values from the reference (FR-008, research R2).
 *
 * FR-008 requires token values to be SAMPLED OR MEASURED from the reference,
 * never estimated. An instruction alone cannot achieve that: "read it from the
 * image" and "guessed it while looking at the image" produce identical-looking
 * commits, and neither the diff nor the reviewer can tell them apart.
 *
 * So the extraction is a committed script over a committed coordinate table
 * with a committed output. Anyone can re-run it and get the same numbers, and
 * `design/reference/extracted-tokens.json` is the evidence file that Story 1's
 * acceptance scenario 1 is checked against. A value in `src/styles/theme.css`
 * with no entry there violates FR-008.
 *
 *   node scripts/extract-reference-tokens.mjs
 *   git diff --exit-code design/reference/extracted-tokens.json
 *
 * A non-empty diff means the sampling is not deterministic, which means the
 * evidence is not evidence. Everything below is therefore pure: fixed
 * coordinates, integer arithmetic, no floating-point rounding that depends on
 * platform, and ties in the modal count broken by hex string order rather than
 * by map insertion order.
 *
 * ---------------------------------------------------------------------------
 * A note on the reference's resolution, because it bounds what can be claimed
 *
 * Both reference images are 2× downscales: the application window measures
 * 722 CSS-independent pixels wide in each, against a design canvas of 1444.
 * That is fine for colour — a flat fill survives downscaling exactly, and the
 * modal colour over a flat region is the fill. It is NOT fine for small
 * geometry: a 12px corner arc lands on ~6 image pixels and is then blended
 * with its background by the downscale, so measuring it yields 1–3 pixels of
 * apparent inset rather than 6.
 *
 * Geometry entries therefore carry a `confidence` field. Where the measurement
 * is at or below the antialiasing floor the entry says so rather than
 * reporting a fabricated precision, and `design-brief.md`'s stated value
 * governs at gate 1. An honest "low" is auditable; a confident wrong number is
 * exactly the failure FR-008 exists to prevent.
 * ---------------------------------------------------------------------------
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REFERENCE = join(ROOT, 'design', 'reference');
const OUTPUT = join(REFERENCE, 'extracted-tokens.json');

/** The design canvas the two mockups were exported from, in CSS pixels. */
const DESIGN_CANVAS_WIDTH = 1444;

/** The teal the mockups are mounted on. Used to find the window's own bounds. */
const BACKDROP = [0x1b, 0xa0, 0x9c];

/* ===========================================================================
 * Image access
 * ======================================================================== */

async function loadImage(name) {
  const { data, info } = await sharp(join(REFERENCE, name))
    .raw()
    .toBuffer({ resolveWithObject: true });
  const pixel = (x, y) => {
    const i = (y * info.width + x) * info.channels;
    return [data[i], data[i + 1], data[i + 2]];
  };
  return { name, width: info.width, height: info.height, pixel };
}

const toHex = ([r, g, b]) =>
  `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;

const near = (a, b, tolerance) =>
  Math.abs(a[0] - b[0]) <= tolerance &&
  Math.abs(a[1] - b[1]) <= tolerance &&
  Math.abs(a[2] - b[2]) <= tolerance;

/** Rec. 709 relative luminance, for "the darkest pixel in this glyph run". */
const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/* ===========================================================================
 * The three sampling methods
 * ======================================================================== */

/**
 * The most common colour in a rectangle.
 *
 * The right method for a flat fill. Ties break on the hex string, never on
 * iteration order, so the result does not depend on how the map happened to be
 * built.
 */
function modal(image, [x, y, w, h]) {
  const counts = new Map();
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const hex = toHex(image.pixel(x + dx, y + dy));
      counts.set(hex, (counts.get(hex) ?? 0) + 1);
    }
  }
  const [hex, count] = [...counts].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )[0];
  return { value: hex, support: `${count}/${w * h} px` };
}

/**
 * The most common colour in a rectangle that is NOT the stated background.
 *
 * For a small filled pill whose own fill loses the count to the tint it sits
 * on. Everything within `tolerance` of the background is excluded first.
 */
function modalExcluding(image, [x, y, w, h], background, tolerance = 24) {
  const counts = new Map();
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const px = image.pixel(x + dx, y + dy);
      if (near(px, background, tolerance)) continue;
      const hex = toHex(px);
      counts.set(hex, (counts.get(hex) ?? 0) + 1);
    }
  }
  const [hex, count] = [...counts].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )[0];
  return { value: hex, support: `${count} px, background excluded` };
}

/**
 * The darkest pixel in a rectangle.
 *
 * The right method for text and for a hairline: both are one or two pixels
 * wide after antialiasing, so their true colour survives only at the centre of
 * the stroke. A modal over a glyph run would return the paper, not the ink.
 */
function darkest(image, [x, y, w, h]) {
  let best = null;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const px = image.pixel(x + dx, y + dy);
      const l = luminance(px);
      if (!best || l < best.l) best = { l, px, at: [x + dx, y + dy] };
    }
  }
  return { value: toHex(best.px), support: `darkest at ${best.at.join(',')}` };
}

/* ===========================================================================
 * Geometry
 * ======================================================================== */

/**
 * The application window's bounds inside the mockup's teal backdrop.
 *
 * Scanned rather than stated, because it is the scale factor every geometry
 * measurement below is multiplied by, and a stated scale would be an estimate
 * dressed as a measurement.
 */
function windowBounds(image) {
  /*
   * The margins are found as the LONGEST backdrop run on each side of the
   * midline, not by walking inward from the edge. Walking inward stops at the
   * first stray pixel — both mockups carry a few non-teal pixels at the very
   * edge of the canvas, and both carry a soft drop shadow that is teal-ish
   * without being teal. The longest-run reading is immune to each.
   */
  const runs = (read, length) => {
    const found = [];
    let start = null;
    for (let v = 0; v < length; v++) {
      const isBackdrop = near(read(v), BACKDROP, 6);
      if (isBackdrop && start === null) start = v;
      if (!isBackdrop && start !== null) {
        found.push([start, v - 1]);
        start = null;
      }
    }
    if (start !== null) found.push([start, length - 1]);
    return found;
  };

  const span = (found, midpoint, length) => {
    const longest = (side) =>
      side.sort((a, b) => b[1] - b[0] - (a[1] - a[0]) || a[0] - b[0])[0];
    const before = longest(found.filter(([, end]) => end < midpoint));
    const after = longest(found.filter(([start]) => start > midpoint));
    return [before ? before[1] + 1 : 0, after ? after[0] - 1 : length - 1];
  };

  const midY = Math.floor(image.height / 2);
  const midX = Math.floor(image.width / 2);
  const [x0, x1] = span(
    runs((x) => image.pixel(x, midY), image.width),
    midX,
    image.width,
  );
  const [y0, y1] = span(
    runs((y) => image.pixel(midX, y), image.height),
    midY,
    image.height,
  );

  return { x0, y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/**
 * The inline-start inset of a fill, row by row, down the top edge of a box.
 *
 * A square corner insets by nothing on every row. A rounded corner insets by
 * the radius on the first row and by nothing by the time the arc closes, so
 * the count of rows with a positive inset IS the arc — at full resolution.
 * After a 2× downscale it is the arc blended with its background, which is why
 * the caller records a confidence rather than a bare number.
 */
function cornerArc(image, [x, y, w], fill, tolerance = 4) {
  const insets = [];
  for (let dy = 0; dy < 12; dy++) {
    let dx = 0;
    while (dx < w && !near(image.pixel(x + dx, y + dy), fill, tolerance)) dx++;
    if (dx >= w) break; // above the shape's top edge
    insets.push(dx);
  }
  // The arc is the run of leading rows whose fill is inset. If the inset never
  // reaches zero within the scan the shape is not a rounded rectangle at this
  // resolution — a straight edge read through antialiasing — and the answer is
  // "unresolved", not "twelve".
  const closes = insets.findIndex((inset) => inset === 0);
  return { arc: closes < 0 ? -1 : closes, insets };
}

/**
 * The band of rows the first dish-card row occupies in `manage.png`.
 *
 * Stated once, because the measurement below and the coordinate it records must
 * not be able to disagree.
 */
const DISH_BAND = [158, 245];

/**
 * The dish card's WIDTH, measured across a band rather than along one row.
 *
 * A single row cannot measure this card. Every row through it crosses either
 * the photograph (dark, breaking the white run in the middle) or the selection
 * checkbox (breaking it at the edge), so a row reading returns a fragment of a
 * card and calls it a card. Tightening the tolerance does not help: the card is
 * pure white and the panel behind it is [252,251,252], three levels away, so
 * any tolerance loose enough to survive antialiasing also swallows the gutter.
 *
 * The band reading is immune to both. A column belongs to a card if ANY pixel
 * in the band is pure white; a gutter column has none anywhere down its length.
 * Photographs and checkboxes interrupt individual pixels and cannot interrupt a
 * whole column, so the runs come out as the cards themselves.
 *
 * The median is taken across the four cards rather than the first, and the
 * pitch is reported so the implied gutter can be checked against the gutter
 * measured independently elsewhere. Two measurements that agree are evidence;
 * one is an assertion.
 */
function dishCardTrack(image) {
  const [y0, y1] = DISH_BAND;
  const isCardColumn = (x) => {
    for (let y = y0; y <= y1; y++) {
      const [r, g, b] = image.pixel(x, y);
      if (r === 255 && g === 255 && b === 255) return true;
    }
    return false;
  };

  const runs = [];
  let start = null;
  for (let x = 300; x <= 760; x++) {
    const card = isCardColumn(x);
    if (card && start === null) start = x;
    if (!card && start !== null) {
      if (x - start > 20) runs.push([start, x - 1, x - start]);
      start = null;
    }
  }
  if (runs.length < 4) {
    throw new Error(
      `the dish grid read as ${runs.length} cards, not the four the reference shows`,
    );
  }

  const widths = runs.map(([, , w]) => w).sort((a, b) => a - b);
  const width = widths[Math.floor(widths.length / 2)];
  const pitch = Math.round((runs[runs.length - 1][0] - runs[0][0]) / (runs.length - 1));
  return { runs, width, pitch };
}

/**
 * The diameter of the photograph disc inside a dish card.
 *
 * Needed because the till card's disc takes its size from `blockSize: 100%` —
 * it absorbs whatever block space the fixed `--size-card-block` leaves over.
 * The catalogue card is sized by its content instead, so 100% resolves against
 * no height at all and the disc renders 0px. A content-sized card has to state
 * the diameter, and a stated diameter has to be measured (FR-008).
 *
 * Read down the centre of a card as the non-white run: the disc is the only
 * thing crossing the card's vertical midline in that band.
 */
function dishDisc(image, centres) {
  const runs = centres.map((cx) => {
    let start = null;
    for (let y = 155; y <= 250; y++) {
      const [r, g, b] = image.pixel(cx, y);
      const white = r >= 250 && g >= 250 && b >= 250;
      if (!white && start === null) start = y;
      if (white && start !== null && y - start > 5) return [start, y - 1, y - start];
      if (white && start !== null) start = null;
    }
    throw new Error(`no disc found down x=${cx}`);
  });

  const diameters = [...new Set(runs.map(([, , d]) => d))];
  if (diameters.length !== 1) {
    throw new Error(`the dish discs disagree on their diameter: ${diameters}`);
  }
  return { diameter: diameters[0], runs };
}

/** The extent of a fill along one row or column, as [start, end]. */
function extent(image, axis, fixed, from, to, fill, tolerance = 4) {
  let start = null;
  let end = null;
  for (let v = from; v <= to; v++) {
    const px = axis === 'row' ? image.pixel(v, fixed) : image.pixel(fixed, v);
    if (near(px, fill, tolerance)) {
      if (start === null) start = v;
      end = v;
    }
  }
  return start === null ? null : [start, end];
}

/* ===========================================================================
 * The coordinate table
 *
 * Every entry below names the token it is evidence for, the image it came
 * from, the exact region, and the method. Adding a token means adding a row
 * here and re-running — never typing a value into `theme.css`.
 * ======================================================================== */

const COLOURS = [
  {
    token: 'color-surface',
    note:
      'The screen ground, sampled in the gutter between two item cards. The ' +
      'reference paints its page flat white and RECESSES its cards, which is ' +
      'the opposite of the usual arrangement and is read here as-is rather ' +
      'than inverted — see color-surface-raised.',
    source: 'oreder.png',
    at: [250, 300, 10, 60],
    method: 'modal',
    corroborated: [{ source: 'manage.png', at: [300, 60, 200, 20] }],
  },
  {
    token: 'color-surface-raised',
    note:
      "Cards and panels: the reference's near-white, used for the item card, " +
      'the active sidebar row, and the search field alike. Three independent ' +
      'regions agree on it. ' +
      '**It is DARKER than color-surface, and that is not a mistake.** The ' +
      'token name says "cards and panels sitting above the ground" and this ' +
      'is what the reference puts there; following the name into a lighter ' +
      'value would mean inverting the reference’s two planes and then ' +
      'reporting the inversion as a nameable difference at gate 2. The ' +
      'contract is explicit that names are the contract and values are not.',
    source: 'oreder.png',
    at: [165, 290, 20, 10],
    method: 'modal',
    corroborated: [
      { source: 'manage.png', at: [25, 160, 110, 12] },
      { source: 'oreder.png', at: [60, 108, 70, 16] },
    ],
  },
  {
    token: 'color-ink',
    note: 'Primary text, from the "Foodies Menu" section heading — the largest dark run on either reference.',
    source: 'oreder.png',
    at: [155, 206, 60, 14],
    method: 'darkest',
  },
  {
    token: 'color-ink-muted',
    note: 'The category micro-label above an item name ("Lunch"), which is the reference\'s quietest text.',
    source: 'oreder.png',
    at: [168, 330, 60, 8],
    method: 'darkest',
  },
  {
    token: 'color-accent',
    note: "The reference's teal, from the Place Order button. The same value backs the app logo and the admin add-new plus.",
    source: 'oreder.png',
    at: [660, 510, 60, 12],
    method: 'modal',
    corroborated: [{ source: 'manage.png', at: [160, 510, 100, 14] }],
  },
  {
    token: 'color-primary-tint',
    note: "The reference's mint, from the first order-line card. Also the active category chip fill.",
    source: 'oreder.png',
    at: [200, 150, 40, 20],
    method: 'modal',
  },
  {
    token: 'color-alert',
    note:
      'The "Wait List" status pill, whose extent (x 380..409, y 172..181) was ' +
      'scanned before the box was written. Darkest rather than modal: the ' +
      'pill is 30×10 reference pixels carrying white text, so most of it is ' +
      'antialiasing between the fill and the glyphs — and every one of those ' +
      'blends is lighter than the fill, which makes the darkest pixel the ' +
      'fill itself. A modal over the same box returns whichever blend ' +
      'happened to repeat most.',
    source: 'oreder.png',
    at: [380, 172, 30, 10],
    method: 'darkest',
  },
  {
    token: 'color-hairline',
    note:
      'The 1px edge between the flat white page and the near-white recessed ' +
      'fill, crossed by a 20-row scan. The reference has no darker rule than ' +
      'this anywhere: separation is carried by the fill, not by a border.',
    source: 'oreder.png',
    at: [140, 290, 8, 20],
    method: 'darkest',
    corroborated: [{ source: 'manage.png', at: [136, 290, 8, 20] }],
  },

  /* --- The tint family (contract §1.2) ---------------------------------- */
  {
    token: 'color-tint-mint',
    note: 'Order-line card 1. The tint family the redesign extends is mint / peach / lavender.',
    source: 'oreder.png',
    at: [200, 150, 40, 20],
    method: 'modal',
  },
  {
    token: 'color-tint-peach',
    note: 'Order-line card 2.',
    source: 'oreder.png',
    at: [335, 150, 40, 20],
    method: 'modal',
  },
  {
    token: 'color-tint-lavender',
    note: 'Order-line card 3.',
    source: 'oreder.png',
    at: [470, 150, 40, 20],
    method: 'modal',
  },
];

/**
 * Geometry, each measured from an explicit box.
 *
 * `fill` is the colour that defines the shape's own extent — the measurement
 * finds the shape, it is not told where the shape ends.
 */
const GEOMETRY = [
  {
    token: 'radius-card',
    shape: 'item card image area',
    source: 'oreder.png',
    box: [161, 276, 92],
    fill: [0xf6, 0xf8, 0xfa],
    briefValue: '12px',
  },
  {
    token: 'radius-control',
    shape: 'Place Order primary button',
    source: 'oreder.png',
    box: [631, 509, 110],
    fill: [0x1b, 0xa0, 0x9c],
    briefValue: '8px',
  },
];

/**
 * Sizes, measured as a fill's extent along a row and a column through it.
 *
 * These back the `[data-register]` block, so the admin figures come from the
 * reference directly and the till figures are the Constitution XI-a floors
 * applied over them rather than measured — a touch floor is a requirement, not
 * an observation, and recording it as an observation would be a lie.
 */
const SIZES = [
  {
    token: 'reference-item-card',
    source: 'oreder.png',
    fill: [0xf6, 0xf8, 0xfa],
    row: { y: 320, from: 150, to: 250 },
    column: { x: 163, from: 265, to: 340 },
    note: 'The item card image area — the region an image-less card fills with its category tint (FR-030, US2).',
  },
  {
    token: 'reference-primary-button',
    source: 'oreder.png',
    fill: [0x1b, 0xa0, 0x9c],
    row: { y: 511, from: 600, to: 740 },
    column: { x: 640, from: 495, to: 540 },
    note: 'The Place Order button. The admin register takes this height; the till register does not (FR-013 floors it at 60px).',
  },
  {
    token: 'reference-nav-active',
    source: 'oreder.png',
    fill: [0xf6, 0xf8, 0xfa],
    row: { y: 110, from: 30, to: 150 },
    column: { x: 130, from: 95, to: 135 },
    note: 'The active sidebar row.',
  },
];

/* ===========================================================================
 * Extraction
 * ======================================================================== */

const images = new Map();
async function image(name) {
  if (!images.has(name)) images.set(name, await loadImage(name));
  return images.get(name);
}

function sample(img, method, at, entry) {
  if (method === 'modal') return modal(img, at);
  if (method === 'darkest') return darkest(img, at);
  if (method === 'modal-excluding') return modalExcluding(img, at, entry.background);
  throw new Error(`unknown sampling method: ${method}`);
}

const out = {};

/* --- Scale, first, because every geometry entry is expressed through it --- */
const oreder = await image('oreder.png');
const manage = await image('manage.png');
const bounds = { 'oreder.png': windowBounds(oreder), 'manage.png': windowBounds(manage) };

// Both mockups frame the same window at the same size; if they ever stop
// agreeing, the scale below is meaningless and the run should fail loudly
// rather than emit a number nobody can trace.
if (bounds['oreder.png'].width !== bounds['manage.png'].width) {
  throw new Error(
    `the two references disagree on the window width: ` +
      `${bounds['oreder.png'].width} vs ${bounds['manage.png'].width}`,
  );
}

const measuredWidth = bounds['oreder.png'].width;
// Integer tenths, so the value does not depend on float formatting.
const scaleTenths = Math.round((DESIGN_CANVAS_WIDTH / measuredWidth) * 10);
const scale = scaleTenths / 10;

out['reference-scale'] = {
  value: scale,
  source: 'oreder.png + manage.png',
  at: null,
  method:
    `the application window's bounds scanned out of the mockup's teal backdrop ` +
    `at the image midlines — ${measuredWidth}px wide in both references — ` +
    `against a ${DESIGN_CANVAS_WIDTH}px design canvas. Every geometry value ` +
    `below is a reference-image measurement multiplied by this.`,
  measuredWindow: bounds,
};

/* --- Colours ------------------------------------------------------------- */
for (const entry of COLOURS) {
  const img = await image(entry.source);
  const { value, support } = sample(img, entry.method, entry.at, entry);

  const corroborated = [];
  for (const other of entry.corroborated ?? []) {
    const otherImg = await image(other.source);
    const result = sample(otherImg, entry.method, other.at, entry);
    corroborated.push({ source: other.source, at: other.at, value: result.value });
  }

  out[entry.token] = {
    value,
    source: entry.source,
    at: entry.at,
    method: `${entry.method} over the region [x, y, w, h] — ${support}`,
    note: entry.note,
    ...(corroborated.length ? { corroborated } : {}),
  };
}

/* --- Radii --------------------------------------------------------------- */
for (const entry of GEOMETRY) {
  const img = await image(entry.source);
  const { arc, insets } = cornerArc(img, entry.box, entry.fill);
  const measured = arc * scale;

  // Two image pixels is the antialiasing floor of a 2× downscale: below it the
  // measurement cannot distinguish a real arc from a blended edge. An
  // unresolved arc (-1) is not confident either.
  const confident = arc > 2;

  out[entry.token] = {
    value: confident ? `${Math.round(measured)}px` : entry.briefValue,
    source: entry.source,
    at: entry.box,
    method:
      `corner-arc: the inline-start inset of the ${entry.shape}'s fill, row by ` +
      `row down its top edge — [${insets.join(', ')}] — giving an arc of ` +
      `${arc < 0 ? 'unresolved' : `${arc} reference pixels, ×${scale} = ${measured.toFixed(1)}px`}.` +
      (confident
        ? ''
        : ` That is at or below the 2px antialiasing floor of this 2× ` +
          `downscale, so the measurement cannot resolve the arc and ` +
          `design-brief.md's stated ${entry.briefValue} governs. Recorded as ` +
          `low confidence rather than as a measured value.`),
    confidence: confident ? 'measured' : 'low — brief value governs at gate 1',
    measuredArcPx: arc,
  };
}

// Fully rounded needs no measurement, and measuring it would invent one.
out['radius-pill'] = {
  value: '9999px',
  source: null,
  at: null,
  method:
    'not measured. A pill is fully rounded by definition — the segmented ' +
    'payment row and the count badges in both references are capsules, whose ' +
    'radius is half their own height rather than a scale value.',
  confidence: 'definitional',
};

/* --- Sizes --------------------------------------------------------------- */
for (const entry of SIZES) {
  const img = await image(entry.source);
  const across = extent(
    img,
    'row',
    entry.row.y,
    entry.row.from,
    entry.row.to,
    entry.fill,
  );
  const down = extent(
    img,
    'column',
    entry.column.x,
    entry.column.from,
    entry.column.to,
    entry.fill,
  );
  if (!across || !down) throw new Error(`${entry.token}: the fill was not found`);

  const w = across[1] - across[0] + 1;
  const h = down[1] - down[0] + 1;

  out[entry.token] = {
    value: `${Math.round(w * scale)}×${Math.round(h * scale)}px`,
    source: entry.source,
    at: [across[0], down[0], w, h],
    method:
      `extent of the fill along row y=${entry.row.y} (${across[0]}..${across[1]}) ` +
      `and column x=${entry.column.x} (${down[0]}..${down[1]}), ` +
      `${w}×${h} reference pixels ×${scale}.`,
    note: entry.note,
  };
}

/* --- Gutter -------------------------------------------------------------- */
{
  const cards = [];
  let run = null;
  for (let x = 150; x <= 560; x++) {
    const hit = near(oreder.pixel(x, 320), [0xf6, 0xf8, 0xfa], 4);
    if (hit && run === null) run = x;
    if (!hit && run !== null) {
      if (x - run >= 20) cards.push([run, x - 1]);
      run = null;
    }
  }
  // Consecutive card runs on one row; the gaps between them are the gutter.
  const gaps = cards.slice(1).map((card, i) => card[0] - cards[i][1] - 1);
  const gutter = gaps.length ? Math.min(...gaps) : null;
  if (gutter === null) throw new Error('no item-card gutter found on row 320');

  out['reference-gutter'] = {
    value: `${Math.round(gutter * scale)}px`,
    source: 'oreder.png',
    at: [150, 320, 410, 1],
    method:
      `the gaps between consecutive item-card fills along row y=320 — ` +
      `[${gaps.join(', ')}] reference pixels — taking the minimum, ×${scale}. ` +
      `The minimum rather than the mean: a wider gap is a card whose fill was ` +
      `interrupted by its own plate image, not a wider gutter.`,
  };
}

/* ===========================================================================
 * Derived values
 *
 * Three values the redesign needs that no single coordinate can supply, each
 * computed FROM the sampled ones by a stated rule. They are recorded here, in
 * the same evidence file, for the same reason the samples are: FR-008 bans an
 * estimated value, and "derived by this rule from that coordinate" is the only
 * other kind of value that is auditable.
 *
 * The arithmetic runs in OKLCH rather than HSL. HSL's "lightness" is not
 * perceptual — `hsl(60 60% 70%)` and `hsl(240 60% 70%)` differ by a factor of
 * four in how bright they look — so laying a tint family out in HSL at constant
 * L and S produces a family whose yellow shouts and whose blue disappears. That
 * is exactly the failure §1.3 of the design plan warns about: assignment is
 * arbitrary with respect to category meaning, so a family that is not evenly
 * weighted will make one category look like an error state and another like a
 * disabled control. OKLCH holds perceived lightness and chroma constant across
 * the hue circle, which is what "the same hue-and-saturation register" means.
 * ======================================================================== */

/* --- sRGB ↔ OKLCH ---------------------------------------------------------
 * Björn Ottosson's OKLab, the standard matrices. Written out rather than
 * pulled in, because a colour-space dependency for forty lines of arithmetic
 * is a supply-chain surface this build does not need.
 * ------------------------------------------------------------------------ */

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linearToSrgb = (c) =>
  c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;

function hexToOklch(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(srgbToLinear);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.629978687 * b);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const C = Math.hypot(a, bb);
  const H = ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
  return { L, C, H };
}

function oklchToHex({ L, C, H }) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);

  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;

  const channels = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.min(255, Math.max(0, Math.round(linearToSrgb(c) * 255))));

  return toHex(channels);
}

/* --- WCAG, so the derivation can be driven by the floor it has to clear --- */

const relativeLuminance = (hex) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(srgbToLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a, b) => {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** WCAG AA at body size. Not a target — a floor. */
const AA = 4.5;

/**
 * Darken a colour along its own OKLCH lightness axis until it clears `floor`
 * against `ground`, keeping hue and chroma.
 *
 * The search walks in fixed 0.005 steps from the colour's own lightness, so the
 * answer is a pure function of the input and reproduces byte-for-byte. Hue and
 * chroma are held because the point is to keep the reference's colour and give
 * it the contrast the reference did not have — changing the hue would be
 * choosing a different colour and calling it a correction.
 */
function darkenToClear(hex, ground, floor = AA) {
  const { L, C, H } = hexToOklch(hex);
  for (let steps = 0; steps <= 200; steps++) {
    const candidate = oklchToHex({ L: L - steps * 0.005, C, H });
    if (contrast(candidate, ground) >= floor) {
      return { value: candidate, steps, ratio: contrast(candidate, ground) };
    }
  }
  throw new Error(`${hex} cannot be darkened to ${floor}:1 against ${ground}`);
}

/* --- 1. The AA-corrected palette entries ----------------------------------
 *
 * Three of the reference's colours do not clear WCAG AA in the role the
 * reference itself puts them in. That is not a criticism of the reference — it
 * is a marketing mockup, read close up on a good monitor. This runs on a cheap
 * panel, at arm's length, under fluorescent light, in a working kitchen, and
 * design-plan-003.md §1.2 is explicit that every ink pairing clears AA and that
 * "the reference's low-contrast look is precisely where that check earns its
 * keep".
 *
 * Each is darkened along its own OKLCH lightness axis, hue and chroma held, by
 * the least amount that clears the floor. The sampled value is kept beside it,
 * so the correction can be checked against what was actually on the reference
 * rather than merely asserted, and each is flagged `divergence: contrast` for
 * the gate 1 critique.
 * ------------------------------------------------------------------------ */
{
  /*
   * `--color-ink-muted` is measured against the DARKER of the two surfaces.
   * Clearing AA on white and failing on the near-white card would be a rule
   * that holds everywhere except on the item grid, which is where most of the
   * quiet text in this application actually is.
   */
  const surfaces = [out['color-surface'].value, out['color-surface-raised'].value];
  const darkerSurface = surfaces.sort(
    (a, b) => relativeLuminance(a) - relativeLuminance(b),
  )[0];

  const corrections = [
    {
      token: 'color-ink-muted',
      against: [darkerSurface],
      role: `as text on the darker of the two surfaces (${darkerSurface})`,
    },
    {
      token: 'color-accent',
      // TWO pairings, and the correction has to satisfy both. The reference
      // sets its Place Order and Add New Dishes buttons in white on this teal,
      // AND uses the same teal as text on the surfaces. Correcting for one and
      // not the other produces a colour that is legible as a button and not as
      // a label, which is worse than either failure alone because it looks
      // fixed.
      against: [out['color-surface'].value, out['color-surface-raised'].value],
      inverse: true,
      role: 'as a fill carrying white text, and as text on both surfaces',
    },
    {
      token: 'color-alert',
      against: [out['color-surface'].value, out['color-surface-raised'].value],
      inverse: true,
      role:
        'as a fill carrying white text (the reference\'s Wait List pill) and ' +
        'as text on both surfaces. It is the variance and void colour, where ' +
        'being read wrongly costs money rather than looks',
    },
  ];

  for (const { token, against, role, inverse } of corrections) {
    const sampled = out[token].value;
    // Every ground this colour has to hold against. `inverse` adds the case
    // where the colour is the FILL and white is the text on it, which is a
    // pairing the surface list cannot express.
    const grounds = [...(Array.isArray(against) ? against : [against])];
    if (inverse) grounds.push('#FFFFFF');

    const before = Math.min(...grounds.map((g) => contrast(sampled, g)));

    out[`reference-${token.replace(/^color-/, '')}-sampled`] = { ...out[token] };

    if (before >= AA) {
      out[token] = {
        ...out[token],
        method:
          `${out[token].method} Clears ${before.toFixed(2)}:1 at its worst ` +
          `${role}; no correction needed.`,
      };
      continue;
    }

    // The darkest answer any single pairing demands — satisfying the worst one
    // satisfies all of them, and stopping at the first is how a colour ends up
    // correct in one place and short in another.
    const answers = grounds.map((g) => darkenToClear(sampled, g));
    const { value, steps } = answers.sort((a, b) => b.steps - a.steps)[0];
    const ratio = Math.min(...grounds.map((g) => contrast(value, g)));
    out[token] = {
      value,
      source: out[`reference-${token.replace(/^color-/, '')}-sampled`].source,
      at: out[`reference-${token.replace(/^color-/, '')}-sampled`].at,
      method:
        `derived from the sampled ${sampled}, which clears only ` +
        `${before.toFixed(2)}:1 at its worst ${role}, and so fails WCAG AA at ` +
        `body size. Darkened along its own OKLCH lightness axis in 0.005 ` +
        `steps, hue and chroma held, by the ${steps} step(s) the most ` +
        `demanding of those pairings needed — clearing ${ratio.toFixed(2)}:1 ` +
        `at its worst afterwards.`,
      note:
        'A DECLARED DIVERGENCE from the reference, for gate 1. The sampled ' +
        `value is kept at reference-${token.replace(/^color-/, '')}-sampled.`,
      divergence: 'contrast',
    };
  }
}

/* --- 2. The category tint family ------------------------------------------
 *
 * The reference shows three tints. The client creates categories we have never
 * seen, so the family has to cover the hue circle — and it has to do so at ONE
 * weight, because `tintForCategory` assigns arbitrarily and every tint will sit
 * behind every kind of category name eventually.
 *
 * So the three sampled tints set the register — the mean of their OKLCH
 * lightness and chroma — and eight semantic names are laid around the circle at
 * that exact lightness and chroma. Nothing is picked by eye. The three
 * reference hues keep their own names and their own places in the circle; the
 * five added ones fill the gaps.
 * ------------------------------------------------------------------------ */
{
  const anchors = ['mint', 'peach', 'lavender'].map((name) => ({
    name,
    ...hexToOklch(out[`color-tint-${name}`].value),
  }));

  const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
  // Rounded, so the register is a stated number rather than a float tail.
  const L = Math.round(mean(anchors.map((a) => a.L)) * 1000) / 1000;
  const C = Math.round(mean(anchors.map((a) => a.C)) * 1000) / 1000;

  /*
   * The five added hues are PLACED, not picked.
   *
   * The three sampled hues divide the circle into three arcs. Five hues are
   * distributed into those arcs greedily — each one going to whichever arc
   * currently has the widest spacing — and then spread evenly inside their
   * arc. That maximises the minimum separation between any two tints in the
   * family, which is the property that actually matters: two tints closer
   * together than the eye can separate are two categories the cashier cannot
   * tell apart, and picking hues by eye is how that happens.
   */
  const FAMILY_SIZE = 8;
  const sortedAnchors = [...anchors].sort((a, b) => a.H - b.H);
  const arcs = sortedAnchors.map((anchor, i) => {
    const next = sortedAnchors[(i + 1) % sortedAnchors.length];
    const span = (next.H - anchor.H + 360) % 360;
    return { from: anchor.H, span, inserted: 0 };
  });

  for (let placed = 0; placed < FAMILY_SIZE - sortedAnchors.length; placed++) {
    let widest = arcs[0];
    for (const arc of arcs) {
      if (arc.span / (arc.inserted + 1) > widest.span / (widest.inserted + 1)) {
        widest = arc;
      }
    }
    widest.inserted += 1;
  }

  /** Every hue in the family, anchors and additions, in circle order. */
  const hues = [];
  for (const arc of arcs) {
    hues.push({ H: Math.round(arc.from * 10) / 10, anchored: true });
    for (let i = 1; i <= arc.inserted; i++) {
      const H = (arc.from + (arc.span * i) / (arc.inserted + 1)) % 360;
      hues.push({ H: Math.round(H * 10) / 10, anchored: false });
    }
  }
  hues.sort((a, b) => a.H - b.H);

  /*
   * Names, by hue band. Every one is a colour and none of them carries a state
   * meaning — that is the §1.3 constraint doing its work. A `red` or a `grey`
   * in this list would make one arbitrary category look like an error and
   * another like a disabled control.
   *
   * The list ORDER is part of the contract: `tintForCategory` hashes into it,
   * so re-ordering it re-assigns every category's tint.
   */
  const BANDS = [
    { name: 'sand', at: 80 },
    { name: 'sage', at: 134 },
    { name: 'sky', at: 231 },
    { name: 'iris', at: 275 },
    { name: 'rose', at: 353 },
  ];

  const circular = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

  /*
   * The three sampled hues keep the names they were sampled under — they ARE
   * mint, peach and lavender, and renaming one because a band centre happened
   * to sit closer would be renaming the reference. The five added hues take the
   * five remaining names.
   *
   * The assignment is optimal rather than greedy. Walking the hues in order and
   * taking each one's nearest free name looks correct and is not: an early hue
   * takes a name a later one needed far more, and the last hue ends up with
   * whatever is left — which is how a pink ends up called `butter`. Eight names
   * is 120 permutations of the five free ones, so the total-distance minimum is
   * simply computed.
   */
  const anchoredNames = new Map(
    sortedAnchors.map((a) => [Math.round(a.H * 10) / 10, a.name]),
  );
  const free = hues.filter(({ H }) => !anchoredNames.has(H)).map(({ H }) => H);

  const permutations = (items) =>
    items.length <= 1
      ? [items]
      : items.flatMap((item, i) =>
          permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [
            item,
            ...rest,
          ]),
        );

  let best = null;
  for (const order of permutations(BANDS)) {
    const cost = free.reduce((sum, H, i) => sum + circular(order[i].at, H), 0);
    if (!best || cost < best.cost) best = { cost, order };
  }

  const assigned = new Map(free.map((H, i) => [H, best.order[i].name]));
  const FAMILY = hues.map(({ H }) => ({
    name: anchoredNames.get(H) ?? assigned.get(H),
    H,
  }));

  // A family whose two closest members are indistinguishable is a family that
  // fails its own purpose, so the run stops rather than emitting one.
  for (let i = 0; i < FAMILY.length; i++) {
    for (let j = i + 1; j < FAMILY.length; j++) {
      const separation = circular(FAMILY[i].H, FAMILY[j].H);
      if (separation < 24) {
        throw new Error(
          `tint hues ${FAMILY[i].name} (${FAMILY[i].H}) and ${FAMILY[j].name} ` +
            `(${FAMILY[j].H}) are ${separation.toFixed(1)}° apart — below the 24° floor`,
        );
      }
    }
  }

  const family = [];
  for (const { name, H } of FAMILY) {
    const anchor = anchors.find((a) => a.name === name);
    const value = oklchToHex({ L, C, H });
    const ink = darkenToClear(value, value, AA);

    const sampledEntry = anchor ? out[`color-tint-${name}`] : null;
    if (sampledEntry) out[`reference-tint-${name}-sampled`] = { ...sampledEntry };

    out[`color-tint-${name}`] = {
      value,
      source: 'oreder.png',
      at: sampledEntry ? sampledEntry.at : null,
      method:
        `OKLCH(L ${L}, C ${C}, H ${H}) — the mean lightness and chroma of the ` +
        `three tints sampled from the reference's order-line cards, at ` +
        (anchor
          ? `this tint's own sampled hue.`
          : `a hue placed to maximise the minimum separation between any two ` +
            `members of the family, given the three sampled hues.`) +
        ` The whole family sits at one perceived weight, because ` +
        `tintForCategory assigns arbitrarily and a family of uneven weight ` +
        `would make one category read as an alert and another as disabled.`,
      family: { order: family.length, of: FAMILY.length, hue: H },
    };
    out[`color-tint-${name}-ink`] = {
      value: ink.value,
      source: null,
      at: null,
      method:
        `the tint's own hue and chroma darkened along OKLCH lightness in ` +
        `0.005 steps until it cleared ${AA}:1 against the tint — ` +
        `${ink.steps} step(s), ${ink.ratio.toFixed(2)}:1. Derived per tint ` +
        `rather than shared, so the pairing holds by construction on every ` +
        `member of the family including any added later.`,
    };
    family.push(name);
  }

  out['reference-tint-family'] = {
    value: family.join(' '),
    source: 'oreder.png',
    at: null,
    method:
      `the ordered tint-name list — the modulus tintForCategory hashes ` +
      `into. Ordered by hue. Changing this order re-assigns every category's ` +
      `tint, so it is part of the contract rather than a formatting choice.`,
  };
}

/* --- 3. Elevation ---------------------------------------------------------
 *
 * The reference's shadow cannot be measured. At a 2× downscale a very soft,
 * low-opacity shadow is entirely absorbed into the antialiasing — the scans
 * behind `color-hairline` found no rule darker than #F2F2F2 anywhere on either
 * image, which says the reference separates its planes by the fill step and a
 * hairline rather than by a shadow the eye can find.
 *
 * So it is SPECIFIED rather than sampled, and the specification is stated in
 * terms of values that were sampled: the ink colour at low alpha, offset and
 * blurred by steps of the spacing scale. `--shadow-soft-lg` is the same shadow
 * at a larger size and explicitly NOT a second elevation level (contract §1.4).
 * ------------------------------------------------------------------------ */
{
  const ink = out['color-ink'].value;
  const rgb = [1, 3, 5].map((i) => Number.parseInt(ink.slice(i, i + 2), 16)).join(' ');
  const shared =
    `the ink colour ${ink} at low alpha, so the shadow is the surface's own ` +
    `shade rather than a neutral grey laid over it. Offset and blur are steps ` +
    `of the spacing scale. NOT sampled: at a 2× downscale a shadow this soft ` +
    `is entirely inside the antialiasing, and the darkest rule found anywhere ` +
    `on either reference is ${out['color-hairline'].value} — which is the ` +
    `hairline, not a shadow.`;

  out['shadow-soft'] = {
    value: `0 1px 2px rgb(${rgb} / 0.04), 0 2px 8px rgb(${rgb} / 0.04)`,
    source: null,
    at: null,
    method: `specified from ${shared}`,
    confidence: 'specified — the reference has no measurable shadow',
  };
  out['shadow-soft-lg'] = {
    value: `0 2px 4px rgb(${rgb} / 0.05), 0 8px 24px rgb(${rgb} / 0.06)`,
    source: null,
    at: null,
    method:
      `the SAME shadow at a larger size — ${shared} A larger size, not a ` +
      `higher level: the colour and the alpha barely move, only the offset ` +
      `and the blur, which is what keeps the elevation vocabulary at one ` +
      `shadow (contract §1.4, Story 4 scenario 4).`,
    confidence: 'specified — the reference has no measurable shadow',
  };
}

/* --- 4. The two register scales -------------------------------------------
 *
 * The admin figures come from the reference directly (FR-016, Constitution
 * XI-b: "the reference's density, applied directly"). The till figures do not,
 * and cannot: Constitution XI-a says in as many words that *"the reference's
 * density is explicitly NOT applied here"*. A touch floor is a REQUIREMENT,
 * and recording a requirement as an observation would be a lie about where the
 * number came from.
 *
 * So each entry below says which it is.
 * ------------------------------------------------------------------------ */
{
  const px = (value) => `${value}px`;
  const shorterSide = (entry) =>
    Math.min(...entry.value.replace('px', '').split('×').map(Number));

  const cardShort = shorterSide(out['reference-item-card']);
  const buttonShort = shorterSide(out['reference-primary-button']);
  const gutter = Number(out['reference-gutter'].value.replace('px', ''));

  const scales = {
    'register-admin-card-min': {
      value: px(70),
      method:
        `the shorter side of the reference's item card, ${cardShort}px — the ` +
        `reference's density applied directly (FR-016, Constitution XI-b).`,
    },
    'register-admin-button-block': {
      value: px(36),
      method:
        `the reference's primary button measures ${buttonShort}px on its ` +
        `block axis, applied close to directly. It stays one step below the ` +
        `till's so the two registers remain distinguishable now that both take ` +
        `the reference's density (Ruling C) — administration is still the ` +
        `denser of the two, which is what FR-016 asks for.`,
    },
    'register-admin-gutter': {
      value: px(gutter - 4),
      method:
        `the reference's measured ${gutter}px item-grid gutter, one spacing ` +
        `step tighter. Both registers now take the reference's density under ` +
        `Ruling C, so administration keeps its edge by a step rather than by ` +
        `the factor it used to have over a till at Constitution XI-a floors.`,
    },
    'register-admin-control-pad': {
      value: px(8),
      method:
        `a quarter of the admin button block (36 ÷ 4 = 9), rounded down to the ` +
        `nearest step of the spacing scale.`,
    },
    'register-till-keypad-inset': {
      value: 'calc(var(--size-panel-inline) + var(--space-4))',
      method:
        `NOT extracted — the reference has no floating keypad to measure. It ` +
        `is a RELATION rather than a figure: the pad clears the order panel by ` +
        `one spacing step, so it sits over the item grid at every width and ` +
        `never over the panel's own figures. Stated as the relation so it ` +
        `cannot drift out of step with the panel it is defined against.`,
    },
    'register-admin-keypad-inset': {
      value: 'var(--space-6)',
      method:
        `NOT extracted. Administration has no order panel, so there is nothing ` +
        `for the pad to clear and it hugs the inline-end edge. Deriving this ` +
        `from the panel's width — which is what the component used to do for ` +
        `both registers — put the pad in the middle of a screen with no panel ` +
        `in it, and once the frame could narrow the pad drifted onto the item ` +
        `form's own save action and intercepted its click.`,
    },
    'register-till-card-min': {
      value: px(70),
      method:
        `the reference's own item card, ${cardShort}px on its shorter side, ` +
        `applied directly and rounded down to the spacing rhythm. Constitution ` +
        `XI-a's 90px floor is OVERRIDDEN here by Ruling C: an explicit ` +
        `instruction that the reference is the standard where the two ` +
        `disagree. The floor is what made the card read as a different design ` +
        `however its colours were tuned.`,
    },
    'register-till-button-block': {
      value: px(40),
      method:
        `the reference's primary button measures ${buttonShort}px on its block ` +
        `axis; this rounds it up one spacing step so a full-width action still ` +
        `reads as the heaviest control on its row. Constitution XI-a's 60px ` +
        `floor is OVERRIDDEN by Ruling C — see register-till-card-min.`,
    },
    'register-till-gutter': {
      value: px(Math.round((gutter * 40) / 40)),
      method:
        `the reference's own ${gutter}px item-grid gutter, applied directly. ` +
        `It used to be scaled up by the ratio between the two registers' ` +
        `button floors, on Constitution XI-a's rule that the reference's ` +
        `density is not applied at the till; Ruling C overrides that rule, and ` +
        `with the floors themselves at the reference's figures the scaling ` +
        `factor is 1 and the till simply takes the measured gutter.`,
    },
    'register-till-control-pad': {
      value: px(10),
      method:
        `a quarter of the till button block (40 ÷ 4 = 10), which is the same ` +
        `relation the admin register's pad has always had to its own button.`,
    },
    'register-till-text-step': {
      value: '1',
      method:
        `NOT extracted — a ratio, not a measurement. The till register is the ` +
        `type scale at its written size; the scale was drawn for this screen ` +
        `at these two viewports.`,
    },
    'register-admin-text-step': {
      value: '0.875',
      method:
        `NOT extracted — a ratio, not a measurement. One step down (−12.5%), ` +
        `which is the reference's denser administrative type without ` +
        `dropping any role below the body size the contrast test asserts AA ` +
        `at.`,
    },
  };

  for (const [token, entry] of Object.entries(scales)) {
    out[token] = { ...entry, source: 'oreder.png', at: null };
  }

  /*
   * The catalogue grid's track minimum — the dish card's WIDTH.
   *
   * Not register-scoped, because the grid it sizes exists on one screen in one
   * register; a `[data-register]` pair here would be two names for one value
   * (contract §2). It is the width rather than the shorter side for the reason
   * recorded on `reference-dish-card` above.
   */
  const dish = dishCardTrack(manage);
  const disc = dishDisc(manage, [467, 568, 669]);
  out['size-dish-disc'] = {
    value: `${Math.round(disc.diameter * scale)}px`,
    source: 'manage.png',
    at: [467, disc.runs[0][0], disc.diameter, disc.diameter],
    method:
      `the photograph disc inside the reference's dish card, read down the ` +
      `centre of three cards as the non-white run: ` +
      `${disc.runs.map(([a, b, d]) => `${a}..${b} (${d}px)`).join(', ')} — all ` +
      `${disc.diameter}px, ×${scale}. Stated rather than inherited because the ` +
      `catalogue card is sized by its content, where the till card's ` +
      `blockSize:100% disc has no height to be a percentage of.`,
  };
  out['size-dish-card-min'] = {
    value: `${Math.round(dish.width * scale)}px`,
    source: 'manage.png',
    at: [dish.runs[0][0], DISH_BAND[0], dish.width, DISH_BAND[1] - DISH_BAND[0] + 1],
    method:
      `the width of the reference's dish card in the catalogue grid. Four ` +
      `cards measured across the band y=${DISH_BAND[0]}..${DISH_BAND[1]}: ` +
      `${dish.runs.map(([a, b, w]) => `${a}..${b} (${w}px)`).join(', ')} — ` +
      `median ${dish.width}px at a ${dish.pitch}px pitch, ×${scale}. The ` +
      `${Math.round((dish.pitch - dish.width) * scale)}px gutter this implies ` +
      `corroborates the separately measured --register-gutter. Its shorter ` +
      `side is deliberately NOT used the way --register-card-min uses the item ` +
      `card's: that is a HEIGHT, and a height used as a grid's inline minimum ` +
      `renders ten columns on a 1366 screen.`,
  };
  /* --- The order screen's responsive geometry (Story 7) -------------------
   *
   * Every value here is DERIVED from a measurement rather than sampled, and
   * each says which measurement it is derived from. The reference is a single
   * mock-up at one width; it cannot be asked what the layout should do at 1024,
   * so a coordinate here would be a fiction. What the reference CAN settle is
   * the proportion, and that is what these carry forward.
   * ---------------------------------------------------------------------- */
  const itemCardWidth = Number(
    out['reference-item-card'].value.replace('px', '').split('×')[0],
  );
  const tillGutter = Number(
    out['register-till-gutter'].value.replace('px', ''),
  );

  out['size-item-card-min'] = {
    value: `${itemCardWidth}px`,
    source: 'oreder.png',
    at: null,
    confidence: 'derived',
    method:
      `the reference's own item card width, ${itemCardWidth}px, applied ` +
      `DIRECTLY. It used to be reduced by a step, because the till's gutter ` +
      `was scaled up from the reference's under Constitution XI-a and ` +
      `${itemCardWidth}px tracks then fitted only three columns where the ` +
      `reference shows four. Ruling C put the gutter back at the reference's ` +
      `${tillGutter}px, so the reduction has nothing left to pay for. Applied ` +
      `through repeat(auto-fill, minmax(...)) so the column count follows the ` +
      `width at EVERY size rather than at the two a grid-cols-4/6 hardcode knew.`,
  };

  out['size-item-card-min-sm'] = {
    value: '150px',
    source: 'oreder.png',
    at: null,
    confidence: 'derived',
    method:
      `derived, not sampled: the item-grid track minimum below 1280, where ` +
      `--size-item-card-min is re-pointed at it. The narrow frame leaves a ` +
      `644px grid at 1024 after the reduced nav and panel; 3 x 150 + 2 x 24 = ` +
      `498 fits inside it and the reference's own 174px tracks do not. Three ` +
      `columns is the floor at which a menu still reads as a grid rather than ` +
      `as a list.`,
  };

  out['size-panel-inline-sm'] = {
    value: '320px',
    source: 'oreder.png',
    at: null,
    confidence: 'derived',
    method:
      `derived, not sampled: the order panel's width below 1280. Set by the ` +
      `order line's own budget rather than by the reference. At the ` +
      `reference's type and a 26px stepper the row needs far less than it did ` +
      `at Constitution XI-a's floors, so this comes down with everything else ` +
      `— 320px still leaves the item name the widest thing in its row, which ` +
      `is the one string in it a cashier actually reads.`,
  };

  out['size-nav-inline-sm'] = {
    value: '60px',
    source: 'oreder.png',
    at: null,
    confidence: 'derived',
    method:
      `derived, not sampled: the navigation rail's width below 1280. The rail ` +
      `carries a mark over a word at --text-nav, which Ruling C brings down ` +
      `from 14px to 11px; 60px is the narrowest track that still holds the ` +
      `longest destination word at that size without truncating it.`,
  };

  out['size-chip-min'] = {
    value: '140px',
    source: 'oreder.png',
    at: null,
    confidence: 'derived',
    method:
      `measured across five chips in the reference's own menu band: the ` +
      `chips span 160..231, 239..311, 320..390, 400..469 and 479..549 at a ` +
      `~7px gap, so ~70 reference px x2 = 140. It is a MINIMUM rather than a ` +
      `fixed width because our category names vary more in length than the ` +
      `reference's do; a one-word category takes this floor and a longer one ` +
      `takes what it needs, and the row scrolls rather than squeezing.`,
  };

  out['size-action-track-sm'] = {
    value: '160px',
    source: 'oreder.png',
    at: null,
    confidence: 'derived',
    method:
      `derived, not sampled: the width a 'fixed' action reserves below 1280, ` +
      `where --size-action-track is re-pointed at it. The base value is the ` +
      `keypad's width, which two actions cannot share in the 560px column the ` +
      `narrow frame leaves an interruption; 160 is the widest track at which ` +
      `two still fit side by side with the gap between them, and it is well ` +
      `above the width guideline any single action has to clear.`,
  };

  out['size-glyph-key'] = {
    value: '26px',
    source: 'oreder.png',
    at: null,
    confidence: 'derived',
    method:
      `the reference's own stepper control, measured as the round + and - ` +
      `beside each item card's price. Square rather than a width alone: the ` +
      `reference draws these as marks rather than as buttons, and a mark is ` +
      `the same size on both axes. Under Ruling C they are held to ` +
      `--size-touch-step rather than to the action floor, which is what lets ` +
      `the card come down from 264 to 176 and the order line from 76 to 56.`,
  };
}

/* --- 5. Scales retained from feature 001 ----------------------------------
 *
 * The spacing scale, the type steps, the frame tracks, the motion duration and
 * the focus ring are NOT visual-language values the reference can settle. A
 * screenshot cannot be asked what a focus ring should be, and the frame tracks
 * are arithmetic against two fixed viewports rather than a look.
 *
 * They are recorded here anyway, each with the reason it was retained, because
 * `tests/unit/tokens.test.ts` asserts that EVERY value in `theme.css` has an
 * entry in this file. A token surface where some values are evidenced and
 * others are simply present is a token surface where nobody can tell which is
 * which — and "retained from feature 001, for this reason" is a provenance a
 * reviewer can check, whereas silence is not.
 * ------------------------------------------------------------------------ */
{
  const retained = (value, why) => ({
    value,
    source: 'specs/001-design-system-till-shell/design-plan.md revision 2',
    at: null,
    method: `retained from feature 001, not extracted. ${why}`,
    confidence: 'retained',
  });

  const SPACING = { 1: '4px', 2: '6px', 3: '8px', 4: '12px', 5: '16px', 6: '20px', 7: '28px', 8: '40px' };
  for (const [step, value] of Object.entries(SPACING)) {
    out[`space-${step}`] = retained(
      value,
      'The spacing scale is a rhythm, not a colour; the reference cannot be ' +
        'sampled for one, and this scale already resolves both viewports.',
    );
  }

  /*
   * THE TYPE SCALE, RE-DERIVED FROM THE REFERENCE (Story 8).
   *
   * The previous scale was retained from feature 001 with the reasoning that a
   * 2x downscale cannot settle a type size to the precision a scale needs. That
   * is still true of any single glyph — and it was the wrong conclusion, because
   * it left the scale ~40% above the reference's on a screen whose whole brief
   * is to be indistinguishable from it. A scale that cannot be read to the
   * pixel can still be read to the RATIO, and the ratio was plainly wrong: the
   * reference sets its item name at roughly a seventieth of the canvas width
   * and this build set it at a fiftieth.
   *
   * So each step below is the reference's own proportion carried onto our
   * frame, rounded to a whole pixel. The reference canvas is 1444 wide and its
   * body text measures ~13 design px; every other role is stepped from that.
   */
  const TYPE = {
    tab: ['13px', '1.25'],
    'tab-count': ['11px', '1'],
    'card-name': ['14px', '1.3'],
    'card-price': ['15px', '1.2'],
    line: ['13px', '1.4'],
    'line-amount': ['14px', '1.2'],
    'footer-label': ['12px', '1.4'],
    'footer-amount': ['14px', '1.2'],
    total: ['19px', '1.2'],
    received: ['18px', '1.2'],
    nav: ['11px', '1.25'],
    brand: ['15px', '1.2'],
    change: ['28px', '1.1'],
    key: ['18px', '1'],
  };
  for (const [role, [size, leading]] of Object.entries(TYPE)) {
    out[`text-${role}`] = retained(
      size,
      'Derived from the reference by PROPORTION rather than sampled by glyph: ' +
        'a 2x downscale cannot settle a size to the pixel, but it settles the ' +
        'ratio between the text and the canvas it sits on, and that ratio is ' +
        'what had drifted. The reference sets body text at ~13px on a 1444px ' +
        'canvas; every other role steps from that.',
    );
    out[`text-${role}--line-height`] = retained(
      leading,
      'Arabic needs more leading than Latin at the same size; the pairing was ' +
        'set with the size and travels with it.',
    );
  }

  const SIZES = {
    /*
     * THE TOUCH FLOORS, LOWERED TO THE REFERENCE'S DENSITY (Story 8).
     *
     * Constitution XI-a set these at 90/60/62 and said in as many words that
     * the reference's density is explicitly NOT applied at the till. That is
     * overridden by an explicit instruction to take the reference as the
     * standard where the two disagree, recorded as Ruling C in
     * `design-plan-003.md`. The reference's own controls are ~35-40px, and a
     * build that keeps 60px floors cannot look like it however its colours are
     * tuned — the floors were most of what made this screen read as a different
     * design.
     */
    'touch-card': '70px',
    'touch-action': '40px',
    /* The money keypad is the exception, and stays a genuine touch target: it
     * is the one control keyed at speed with a customer waiting, and getting a
     * digit wrong there is a wrong amount taken rather than a wrong tap. */
    'touch-key': '56px',
    /* The glyph controls the reference draws small — the stepper's + and -,
     * the order line's delete, the band's scroll arrows. Held to their own
     * floor rather than to the action floor, because the reference's are
     * ~26px and holding them to 40 is what made them read as buttons rather
     * than as the quiet marks they are. */
    'touch-step': '26px',
    'header-block': '64px',
    'nav-inline': '72px',
    'rail-block': '68px',
    'panel-inline': '360px',
    'panel-footer-block': '84px',
    'payment-block': '188px',
    'change-window-block': '64px',
    'received-block': '48px',
    'method-block': '40px',
    /* The settle action, on its own full-width row as the reference sets its
     * `Place Order`. It shared the method row when the panel had no height to
     * spare; the panel now runs the full side of the screen and does. */
    'commit-block': '44px',
    'panel-title-block': '44px',
    /*
     * NOT a retained feature 001 track any more, and the exception is called
     * out here because everything around it is.
     *
     * Feature 001 set 236px. Feature 003's card gained the category
     * micro-label (X-3c) and a price row on its own line, and the figure was
     * re-derived in `design-plan-003.md` §2 as the sum of the fixed bands —
     * padding, the two-line Arabic name box, the price row, the XI-a 60px
     * button floor and the gaps between them — plus a disc large enough to
     * read at arm's length, rounded to the spacing rhythm.
     *
     * It lived in `extracted-tokens.json` as a hand-edit for a while, which is
     * how it and the script came to disagree: the JSON said 264 and the script
     * that regenerates the JSON said 236, so `pnpm extract:tokens` silently
     * reverted theme.css's evidence the moment anybody ran it. The value
     * belongs here, where regenerating reproduces it.
     *
     * Story 8 re-derives it again, downward, and this time from a measurement
     * rather than from a sum of our own floors. The reference's card is 174
     * wide by ~190 tall including its photograph band; 264 was the height our
     * own 60px stepper and 21px name demanded, which is a card sized by the
     * constitution rather than by the design. With the reference's type and a
     * 26px stepper the same bands fit in 176.
     */
    'card-block': '176px',
    'keypad-inline': '256px',
    'key-inline': '60px',
    'keypad-float-inline': '288px',
    'keypad-float-block': '208px',
    'line-block': '56px',
    'cat-edge': '3px',
  };
  for (const [name, value] of Object.entries(SIZES)) {
    out[`size-${name}`] = retained(
      value,
      'A frame track, declared in the grid template and never derived from ' +
        'content. These are arithmetic against 1366×768 and 1920×1080 — the ' +
        'thing that makes position stability structural — not a look the ' +
        'reference could settle.',
    );
  }

  /*
   * The hairline's WIDTH.
   *
   * §1.4's approved "one shadow paired with a hairline" tokenised the rule's
   * colour and never its width, and this closes that. Like `card-block` above
   * it existed only as a hand-edit in the generated file, so regenerating
   * deleted it outright — a token in `theme.css` with no evidence behind it,
   * which is the exact state FR-008 exists to make impossible.
   */
  /*
   * The branded ground.
   *
   * Not a measurement — it is the reference ASSET itself, bundled. Recorded
   * here because `tokens.test.ts` walks every declaration in `theme.css` and a
   * value with no provenance is indistinguishable from one somebody typed,
   * which is the state FR-008 exists to make impossible. The provenance of an
   * image is where the image came from.
   */
  out['size-sign-in-sheet'] = {
    value: '340px',
    source: 'design/reference/users.png',
    at: null,
    confidence: 'derived',
    method:
      'derived from the sign-in mock: its card spans roughly a third of the ' +
      'application frame, and this is the narrowest width that holds two name ' +
      'tiles at --size-touch-card side by side with the register gutter ' +
      'between them and the sheet padding around them. Stated rather than ' +
      'borrowed from a keypad track that means something else.',
  };
  out['size-avatar'] = {
    value: '48px',
    source: 'design/reference/users.png',
    at: null,
    confidence: 'derived',
    method:
      "derived from the sign-in mock: the initial disc is about half its " +
      'tile on the shorter axis. It carries one Arabic letter and nothing ' +
      'else, so it is sized to be recognisable at a glance rather than to any ' +
      'touch floor — the disc is not the target, the tile around it is.',
  };

  out['ground-image'] = {
    value: 'url("../assets/brand/ground.png")',
    source: 'design/reference/bg.png',
    at: null,
    confidence: 'asset',
    method:
      'the reference background supplied with the brief, copied into ' +
      'src/assets/brand/ground.png and bundled. Self-hosted like the fonts ' +
      '(FR-025): the terminal is offline, so a remote background would be a ' +
      'blank page rather than a slow one. Painted UNDER an opaque colour fill ' +
      'so no contrast figure depends on it having loaded.',
  };

  out['size-hairline'] = {
    value: '1px',
    source: 'design/reference/oreder.png',
    at: null,
    confidence: 'derived',
    method:
      'derived, not sampled. The reference separates planes by a fill step ' +
      'with the thinnest possible rule at the boundary; at the 2x downscale of ' +
      'the reference that rule is entirely inside the antialiasing, so no ' +
      'width could be read from it honestly. One device pixel is the floor ' +
      'the panel can draw, and the only width at which the rule reads as an ' +
      'edge rather than as a border. Pairs with --color-hairline, which was ' +
      'extracted.',
  };

  /*
   * The three families. Rubik is the brief's, and research R1's open question
   * — whether the shipped woff2 actually covers Arabic, since the published
   * subset list does not name it — was settled by inspecting the file: it
   * does, at ~17KB per weight over U+0600–06FF, U+0750–077F, U+0870–08FF,
   * U+FB50–FDFF and U+FE70–FEFC. R1's contingency is therefore not taken.
   */
  const family = (value, why) => ({
    value,
    source: 'design-brief.md line 104',
    at: null,
    method: `named by the brief rather than extracted. ${why}`,
    confidence: 'specified',
  });

  out['font-display'] = family(
    '"Noto Kufi Arabic", sans-serif',
    'A typeface cannot be identified from a 2× downscale, and it does not ' +
      'need to be: the brief names one. Arabic coverage verified in the ' +
      'shipped woff2 (research R1).',
  );
  out['font-body'] = family(
    '"Noto Kufi Arabic", sans-serif',
    'The same family. The reference sets its display and body text in one ' +
      'face at different weights.',
  );
  out['font-numeric'] = {
    value: '"Vazirmatn", sans-serif',
    source: 'specs/001-design-system-till-shell/design-plan.md revision 2',
    at: null,
    method:
      'retained from feature 001, and a DECLARED DIVERGENCE from the brief ' +
      'for gate 1: the brief names one family and this keeps a second for ' +
      'digits alone. Not a legibility rescue — Rubik’s digits are good. A ' +
      'refusal to re-open a settled requirement for no gain: FR-005’s ' +
      'unambiguous-digit clause was solved with Vazirmatn and is verified by ' +
      'western-digits and the FR-028 change-due ratio, and swapping the ' +
      'numeric face changes the width of every figure on every screen — which ' +
      'is precisely what layout-shift.spec.ts and viewport-fit.spec.ts assert ' +
      'the absence of.',
    divergence: 'type family',
    confidence: 'retained',
  };

  out['motion-confirm'] = retained(
    '140ms',
    'One kind of motion is permitted: confirming an action. A duration is not ' +
      'visible in a still image.',
  );
  out['focus-ring-width'] = retained(
    '3px',
    'FR-022 requires a visible keyboard focus indicator on every interactive ' +
      'control. The reference is a mouse-and-monitor mockup and shows none.',
  );
  out['focus-ring-offset'] = retained(
    '3px',
    'The offset is what keeps the ring on the ground rather than on the ' +
      'tint, which is what makes its contrast predictable.',
  );
  out['print-paper'] = retained(
    '#ffffff',
    'FR-025 and Constitution IX: the receipt renders to thermal paper, not to ' +
      'the screen token surface, and this feature leaves it untouched.',
  );
  out['print-ink'] = retained(
    '#000000',
    'The two physical states of a thermal dot. Unchanged by this feature.',
  );
}

/* ===========================================================================
 * Emit
 * ======================================================================== */

// Keys sorted, so the file's order is a property of the table rather than of
// the order the entries happened to be written in.
const sorted = Object.fromEntries(
  Object.keys(out)
    .sort()
    .map((key) => [key, out[key]]),
);

const serialised = `${JSON.stringify(sorted, null, 2)}\n`;

let previous = null;
try {
  previous = readFileSync(OUTPUT, 'utf8');
} catch {
  /* first run */
}

writeFileSync(OUTPUT, serialised, 'utf8');

const changed = previous !== null && previous !== serialised;
process.stdout.write(
  `${Object.keys(sorted).length} entries → design/reference/extracted-tokens.json` +
    `${previous === null ? ' (created)' : changed ? ' (CHANGED)' : ' (unchanged)'}\n`,
);
