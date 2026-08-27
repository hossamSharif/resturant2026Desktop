#!/usr/bin/env node
/**
 * The vendor's activation code generator (004 spec.md, User Story 3).
 *
 *   pnpm licence 4821-9077-3164
 *   pnpm licence 4821-9077-3164 --term 2
 *
 * A shop reads its request code to you over WhatsApp or the phone. You run
 * this. You read the activation code back. The application verifies it with no
 * network involved on either side — see specs/004-trial-licensing/research.md
 * R1 for why the exchange is shaped this way rather than the app emailing you.
 *
 * THE KEY
 *
 * `LICENCE_SECRET`, from the environment or from `.env` at the repository
 * root. It is the whole security of the feature: anyone holding it can activate
 * any install. It belongs on your machine and in the release build environment
 * and nowhere else. Never send it to a shop, and never commit it — `.gitignore`
 * covers `.env`, and this file never prints the key.
 *
 * This must stay byte-for-byte in step with `src-tauri/src/domain/licence.rs`.
 * Both are tested against `tests/fixtures/licence-vectors.json`, which exists
 * so a divergence fails a test here rather than as a shop that cannot trade.
 */

import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Terms an activation code may carry, in years (FR-023). */
export const SUPPORTED_TERMS = [1, 2, 5, 99];

const CODE_DIGITS = 12;
const CODE_BYTES = 6;
const CODE_MODULUS = 10n ** 12n;

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Strip everything that is not a digit (licence.rs `normalise`). */
export function normalise(code) {
  return String(code).replace(/\D/g, '');
}

/** Digest to a zero-padded, dash-grouped twelve-digit code. */
function fold(digest) {
  const value = BigInt(`0x${digest.subarray(0, CODE_BYTES).toString('hex')}`) % CODE_MODULUS;
  const digits = String(value).padStart(CODE_DIGITS, '0');
  return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`;
}

/** `SHA256(install_id || 0x00 || machine_guid)` (licence.rs `machine_key`). */
export function machineKey(installId, machineGuid) {
  return createHash('sha256')
    .update(Buffer.concat([
      Buffer.from(installId, 'utf8'),
      Buffer.from([0]),
      Buffer.from(machineGuid, 'utf8'),
    ]))
    .digest();
}

/**
 * The code a machine displays (licence.rs `request_code`).
 *
 * Present so the vectors can be regenerated and so a support call can confirm
 * what a given machine ought to be showing. Producing one is not part of the
 * normal workflow — the shop tells you theirs.
 */
export function requestCode(key, term) {
  const termBytes = Buffer.alloc(4);
  termBytes.writeUInt32LE(term);
  return fold(createHash('sha256').update(Buffer.concat([key, termBytes])).digest());
}

/** The code you read back (licence.rs `derive_activation`). */
export function deriveActivation(secret, request, years) {
  return fold(
    createHmac('sha256', Buffer.from(secret, 'utf8'))
      .update(`${normalise(request)}:${years}`)
      .digest(),
  );
}

/** Sign the anchor fields (licence.rs `anchor_signature`). */
export function anchorSignature(secret, installId, term, trialOrdersUsed, expiresOn) {
  return createHmac('sha256', Buffer.from(secret, 'utf8'))
    .update(`${installId}|${term}|${trialOrdersUsed}|${expiresOn ?? ''}`)
    .digest()
    .subarray(0, 16)
    .toString('hex');
}

/**
 * `LICENCE_SECRET` from the environment, else from `.env`.
 *
 * Deliberately minimal parsing, matching `build.rs` — one key, one file.
 */
export function loadSecret() {
  const fromEnv = process.env.LICENCE_SECRET?.trim();
  if (fromEnv) return fromEnv;

  let contents;
  try {
    contents = readFileSync(join(REPO_ROOT, '.env'), 'utf8');
  } catch {
    return undefined;
  }
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index === -1) continue;
    if (trimmed.slice(0, index).trim() !== 'LICENCE_SECRET') continue;
    const value = trimmed.slice(index + 1).trim().replace(/^["']|["']$/g, '').trim();
    if (value) return value;
  }
  return undefined;
}

function fail(message) {
  process.stderr.write(`\n  ${message}\n\n`);
  process.exit(1);
}

function main(argv) {
  const args = argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    process.stdout.write(`
  Produce an activation code for a shop's request code.

    pnpm licence <request-code> [--term <years>]

  Terms: ${SUPPORTED_TERMS.join(', ')} years. Default 1.

  The request code is the twelve digits the shop reads off their activation
  screen. Dashes and spaces are optional.

`);
    process.exit(args.length === 0 ? 1 : 0);
  }

  const secret = loadSecret();
  if (!secret) {
    fail(
      'LICENCE_SECRET is not set.\n\n' +
        '  Set it in your environment, or put it in .env at the repository root:\n\n' +
        '      LICENCE_SECRET=<64 hex characters>\n\n' +
        '  Generate one with:\n\n' +
        '      node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"',
    );
  }

  const termIndex = args.findIndex((a) => a === '--term' || a === '-t');
  let years = 1;
  if (termIndex !== -1) {
    years = Number(args[termIndex + 1]);
    if (!SUPPORTED_TERMS.includes(years)) {
      fail(`--term must be one of ${SUPPORTED_TERMS.join(', ')}. Got: ${args[termIndex + 1]}`);
    }
    args.splice(termIndex, 2);
  }

  const raw = args[0];
  const request = normalise(raw);
  if (request.length !== CODE_DIGITS) {
    fail(
      `A request code is ${CODE_DIGITS} digits. Got ${request.length}: ${raw}\n\n` +
        '  Ask the shop to read it again — it is shown in three groups of four.',
    );
  }

  const grouped = `${request.slice(0, 4)}-${request.slice(4, 8)}-${request.slice(8, 12)}`;
  const activation = deriveActivation(secret, request, years);

  process.stdout.write(`
  Request:     ${grouped}
  Term:        ${years === 99 ? 'perpetual' : `${years} year${years === 1 ? '' : 's'}`}

  ACTIVATION:  ${activation}

  Read this back to the shop. It works only on the machine that produced
  that request code, and only until their next renewal.

`);
}

// Only run the CLI when invoked directly, so the tests can import the
// derivations without the process exiting under them.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv);
}
