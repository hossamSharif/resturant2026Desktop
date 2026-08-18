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
      "The reference's near-white. It is the recessed fill throughout — the " +
      'card image area, the active sidebar row, the search field — while the ' +
      'page itself is painted flat white. Three independent regions agree on ' +
      'it, which is why it is read as the ground rather than as one component.',
    source: 'manage.png',
    at: [25, 160, 110, 12],
    method: 'modal',
    corroborated: [
      { source: 'oreder.png', at: [60, 108, 70, 16] },
      { source: 'oreder.png', at: [165, 290, 20, 10] },
    ],
  },
  {
    token: 'color-surface-raised',
    note: 'Cards and panels. Flat white, sampled in the gutter between two item cards.',
    source: 'oreder.png',
    at: [250, 300, 10, 60],
    method: 'modal',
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
