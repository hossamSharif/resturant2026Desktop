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
  if (rel.split(sep).join('/') === TOKEN_FILE.split(sep).join('/')) continue;
  if (ALLOWLIST.includes(rel.split(sep).join('/'))) continue;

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
