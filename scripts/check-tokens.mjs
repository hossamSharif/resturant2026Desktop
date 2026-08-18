#!/usr/bin/env node
/*
 * Layer 3 of the FR-007 enforcement (research.md R3). Fails the build on any
 * hex colour, px literal, or rem literal found under src/** outside
 * src/styles/theme.css.
 *
 * SC-002 claims zero hardcoded values. Without a failing check that claim is
 * unverifiable and will quietly stop being true.
 *
 * The fix for a finding is ALWAYS a new named token in theme.css. It is never
 * an allowlist entry — see ALLOWLIST below.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'src');

/** The single source of truth. The only file permitted to hold values. */
const TOKEN_FILE = join('src', 'styles', 'theme.css');

/**
 * Empty by design (FR-007, SC-002). This array is not an escape hatch that
 * happens to be unused — it is a documented commitment. Adding an entry here
 * defeats the check entirely, so a needed exception is added to theme.css as
 * a token instead.
 */
const ALLOWLIST = [];

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.css',
  '.html',
]);

const PATTERNS = [
  {
    name: 'hex colour',
    re: /#[0-9a-fA-F]{3,8}\b/g,
    fix: 'Add a named colour to @theme in src/styles/theme.css and reference the token.',
  },
  {
    name: 'px literal',
    re: /(?<![\w.-])\d*\.?\d+px\b/g,
    fix: 'Add a --space-*, --size-*, or --text-* token to @theme and reference it.',
  },
  {
    name: 'rem literal',
    re: /(?<![\w.-])\d*\.?\d+rem\b/g,
    fix: 'Add a --space-*, --size-*, or --text-* token to @theme and reference it.',
  },

  /* --- T009 (feature 003, FR-007, SC-002, contract §4.3) -----------------
   *
   * Feature 001's version stopped at hex, px and rem, and radius and shadow
   * slipped straight through it: `borderRadius: '0.75rem'` was caught by the
   * rem rule, but `borderRadius: '50%'` and
   * `boxShadow: '0 1px 2px rgba(0,0,0,.06)'` were caught by nothing at all.
   *
   * Feature 003's elevation vocabulary is exactly two tokens — one shadow and
   * a size of it — which is a claim that stops being true the first time a
   * component writes its own. So the check now names them.
   */
  {
    name: 'radius literal',
    // A percentage or unitless radius. `9999px` and `0.75rem` are already
    // caught above; this is what got past them.
    re: /\b(?:border(?:-[a-z]+)*-radius|borderRadius)\s*[:=]\s*['"`]?[^;'"`,}]*\d/g,
    fix: 'Add --radius-card / --radius-control / --radius-pill to @theme in src/styles/theme.css and reference the token (contract §1.3).',
  },
  {
    name: 'shadow literal',
    // The lookahead sits BEFORE the optional quote. Behind it, the quote is
    // optional, so the engine backtracks past the quote and finds `'var(`
    // acceptable — which turns the rule into a false negative on exactly the
    // form it is supposed to let through by NOT matching. `none` is allowed:
    // suppressing the one shadow is not a second elevation level.
    re: /\b(?:box-shadow|boxShadow|text-shadow|textShadow)\s*[:=]\s*(?!['"`]?\s*(?:var\(|none\b))['"`]?\s*[^;'"`,}\s][^;'"`,}]*/g,
    fix: 'The elevation vocabulary is --shadow-soft and --shadow-soft-lg, and nothing else (contract §1.4). Reference one of them.',
  },
];

/* ===========================================================================
 * T011 — physical directional properties in plain CSS (FR-017, contract §4.2)
 *
 * FR-017 requires a physical directional property to FAIL the build, not warn.
 * ESLint already errors on one in a TypeScript or TSX file, but every `.css` file is
 * in its `ignores` list and always has been — ESLint has no CSS parser wired
 * up here, and adding one is a dependency this frontend-only feature does not
 * need for a check that is a regex either way.
 *
 * So the CSS half of the rule lives here, in the check that already walks
 * every `.css` file under `src/` and already fails `pnpm build`. The
 * enforcement is the same; only the layer differs, and this file already IS
 * layer 3 of the same mechanism.
 *
 * Unlike the value patterns above, this one is NOT exempt for theme.css. A
 * physical property is a defect wherever it is written, and the token file has
 * no more licence to mirror the layout than any component does.
 * ======================================================================== */

const PHYSICAL_CSS = [
  {
    name: 'physical CSS property',
    re: /(?<![\w-])(?:margin|padding|border|inset|scroll-margin|scroll-padding)-(?:left|right)(?:-[a-z]+)?\s*:/g,
    fix: 'Use the logical equivalent — margin-inline-start / padding-inline-end / border-inline-start / inset-inline-start.',
  },
  {
    name: 'physical corner radius',
    re: /(?<![\w-])border-(?:top|bottom)-(?:left|right)-radius\s*:/g,
    fix: 'Use border-start-start-radius / border-start-end-radius / border-end-start-radius / border-end-end-radius.',
  },
  {
    name: 'physical inset',
    re: /(?<![\w-])(?:left|right)\s*:\s*(?!auto\s*;?\s*\/\* *logical)/g,
    fix: 'Use inset-inline-start / inset-inline-end.',
  },
  {
    name: 'physical alignment',
    re: /(?:text-align|float|clear|transform-origin)\s*:\s*(?:left|right)\b/g,
    fix: 'Use text-align: start / end, and inline-start / inline-end for the rest.',
  },
];

function* walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      yield* walk(full);
    } else if (TEXT_EXTENSIONS.has(entry.slice(entry.lastIndexOf('.')))) {
      yield full;
    }
  }
}

const findings = [];
let scanned = 0;

for (const file of walk(SRC)) {
  const rel = relative(ROOT, file);
  const posix = rel.split(sep).join('/');
  const isTokenFile = posix === TOKEN_FILE.split(sep).join('/');

  // The physical-direction scan runs over every CSS file, theme.css included.
  if (posix.endsWith('.css')) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, index) => {
      for (const pattern of PHYSICAL_CSS) {
        pattern.re.lastIndex = 0;
        let match;
        while ((match = pattern.re.exec(line)) !== null) {
          findings.push({
            file: rel,
            line: index + 1,
            column: match.index + 1,
            kind: pattern.name,
            text: match[0].trim(),
            fix: pattern.fix,
          });
        }
      }
    });
  }

  if (isTokenFile) continue;
  if (ALLOWLIST.includes(posix)) continue;

  scanned += 1;
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    for (const pattern of PATTERNS) {
      pattern.re.lastIndex = 0;
      let match;
      while ((match = pattern.re.exec(line)) !== null) {
        findings.push({
          file: rel,
          line: index + 1,
          column: match.index + 1,
          kind: pattern.name,
          text: match[0],
          fix: pattern.fix,
        });
      }
    }
  });
}

if (findings.length === 0) {
  console.log(
    `check:tokens — ${scanned} file(s) scanned, 0 hardcoded values. ` +
      `src/styles/theme.css remains the single source of truth (FR-007).`,
  );
  process.exit(0);
}

console.error(
  `check:tokens — ${findings.length} hardcoded value(s) found in ${scanned} scanned file(s).\n`,
);
for (const f of findings) {
  console.error(`  ${f.file}:${f.line}:${f.column}  ${f.kind}  ${f.text}`);
  console.error(`    → ${f.fix}\n`);
}
console.error(
  'Every fix is a new token in src/styles/theme.css. The allowlist stays empty (FR-007, SC-002).',
);
process.exit(1);
