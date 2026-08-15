#!/usr/bin/env node
/*
 * SC-006 enforcement (data-model.md decision 6, FR-025).
 *
 * Fails the build on a `DELETE FROM` statement anywhere under `src-tauri/`,
 * in either a `.sql` migration or a `.rs` source file.
 *
 * The rule this defends: **nothing is ever hard deleted.** Every table that
 * can be "removed from" carries `is_active`, and removal is
 * `set_*_active(false)`. Principle III makes that structural for the sales
 * record; this script makes it structural for everything else, because a
 * `DELETE` written in a hurry six months from now is not caught by review.
 *
 * ---------------------------------------------------------------------------
 * THE ONE DOCUMENTED EXCEPTION — backup retention (FR-010)
 * ---------------------------------------------------------------------------
 * `src-tauri/src/db/backup.rs` prunes backups older than 30 days by unlinking
 * `pos-YYYY-MM-DD.db` files with `std::fs::remove_file`. That removes **files,
 * not rows**, and is required by FR-010.
 *
 * This script scans for SQL text. A `std::fs::remove_file` call is not SQL and
 * does not trip it, so the two never collide and no allowlist entry is needed.
 *
 * **Do not "fix" this script into catching filesystem calls.** The exception is
 * recorded here, in data-model.md §6, and in research.md §3 precisely so that a
 * future reader does not mistake the gap for an oversight.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NATIVE = join(ROOT, 'src-tauri');

/** Build artefacts. Nothing here is authored, so nothing here is a finding. */
const SKIP_DIRECTORIES = new Set(['target', 'gen', 'node_modules']);

const SCANNED_EXTENSIONS = new Set(['.sql', '.rs']);

/**
 * `DELETE` followed by `FROM`, case-insensitively, across any run of
 * whitespace — a statement broken across two lines in a Rust raw string is
 * still a deletion. Matching on `DELETE` alone would flag every English
 * sentence containing the word, including this comment block.
 */
const DELETE_STATEMENT = /\bDELETE\s+FROM\b/gi;

/**
 * `DROP TABLE` and `TRUNCATE` reach the same end by another route. A forward-
 * only migration never drops (Principle XV), so these are findings too.
 */
const DESTRUCTIVE_STATEMENTS = [
  { name: 'DELETE FROM', re: DELETE_STATEMENT },
  { name: 'DROP TABLE', re: /\bDROP\s+TABLE\b/gi },
  { name: 'TRUNCATE', re: /\bTRUNCATE\b/gi },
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
      if (SKIP_DIRECTORIES.has(entry)) continue;
      yield* walk(full);
    } else if (SCANNED_EXTENSIONS.has(entry.slice(entry.lastIndexOf('.')))) {
      yield full;
    }
  }
}

const findings = [];
let scanned = 0;

for (const file of walk(NATIVE)) {
  const rel = relative(ROOT, file).split(sep).join('/');
  scanned += 1;

  const source = readFileSync(file, 'utf8');
  const lines = source.split(/\r?\n/);

  for (const statement of DESTRUCTIVE_STATEMENTS) {
    statement.re.lastIndex = 0;
    let match;
    while ((match = statement.re.exec(source)) !== null) {
      // Resolve the byte offset back to a line number so the message points at
      // something the developer can open.
      const before = source.slice(0, match.index);
      const line = before.split(/\r?\n/).length;
      findings.push({
        file: rel,
        line,
        kind: statement.name,
        text: lines[line - 1]?.trim() ?? match[0],
      });
    }
  }
}

if (findings.length === 0) {
  console.log(
    `check:no-delete — ${scanned} file(s) scanned under src-tauri/, ` +
      `0 destructive statements. Removal is deactivation (FR-025, SC-006).`,
  );
  process.exit(0);
}

console.error(
  `check:no-delete — ${findings.length} destructive statement(s) found ` +
    `in ${scanned} scanned file(s).\n`,
);
for (const f of findings) {
  console.error(`  ${f.file}:${f.line}  ${f.kind}`);
  console.error(`    ${f.text}\n`);
}
console.error(
  'The fix is a deactivation flag, never a deletion. Every table that can be\n' +
    '"removed from" carries is_active, and removal is set_*_active(false)\n' +
    '(FR-025, SC-006). Backup retention removes FILES via std::fs, not rows via\n' +
    'SQL, and is the one documented exception — see data-model.md §6.',
);
process.exit(1);
