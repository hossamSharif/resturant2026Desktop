import { describe, expect, it } from 'vitest';

import {
  SUPPORTED_TERMS,
  anchorSignature,
  deriveActivation,
  machineKey,
  normalise,
  requestCode,
  // @ts-expect-error — the vendor tool is plain ESM JavaScript with no types.
} from '../../scripts/licence-tool.mjs';
import vectors from '../fixtures/licence-vectors.json';

/*
 * The vendor tool and `src-tauri/src/domain/licence.rs` implement the same
 * derivations in two languages. If they ever disagree, the vendor issues codes
 * the application refuses, and the first person to find out is a shop that
 * cannot take an order.
 *
 * Both sides test against this one fixture so that divergence fails here
 * instead. The Rust half lives in `licence.rs`'s test module and reads the same
 * file. Neither set of expectations is derived from the other implementation —
 * they are both derived from the committed vectors.
 */
describe('the vendor licence tool agrees with the Rust verifier', () => {
  const secret = vectors.secret;
  const machines = vectors.machines as Record<
    string,
    {
      installId: string;
      guid: string;
      terms: Record<string, { requestCode: string; activationCodes: Record<string, string> }>;
    }
  >;

  it('derives every request code in the vectors', () => {
    for (const [name, machine] of Object.entries(machines)) {
      const key = machineKey(machine.installId, machine.guid);
      for (const [term, entry] of Object.entries(machine.terms)) {
        expect(requestCode(key, Number(term)), `machine ${name}, term ${term}`).toBe(
          entry.requestCode,
        );
      }
    }
  });

  it('derives every activation code in the vectors, for every term', () => {
    for (const [name, machine] of Object.entries(machines)) {
      for (const [term, entry] of Object.entries(machine.terms)) {
        for (const years of SUPPORTED_TERMS) {
          expect(
            deriveActivation(secret, entry.requestCode, years),
            `machine ${name}, term ${term}, ${years}y`,
          ).toBe(entry.activationCodes[String(years)]);
        }
      }
    }
  });

  it('derives every anchor signature in the vectors', () => {
    for (const anchor of vectors.anchors) {
      expect(
        anchorSignature(
          secret,
          anchor.installId,
          anchor.term,
          anchor.trialOrdersUsed,
          anchor.expiresOn,
        ),
      ).toBe(anchor.sig);
    }
  });
});

describe('code handling', () => {
  const request = vectors.machines.A.terms['0'].requestCode;

  it('ignores the grouping separators an operator copies along', () => {
    // A code read off a phone arrives with dashes, spaces, or neither.
    const expected = deriveActivation(vectors.secret, request, 1);
    expect(deriveActivation(vectors.secret, request.replace(/-/g, ''), 1)).toBe(expected);
    expect(deriveActivation(vectors.secret, ` ${request} `, 1)).toBe(expected);
    expect(deriveActivation(vectors.secret, request.replace(/-/g, ' '), 1)).toBe(expected);
  });

  it('produces twelve digits in three groups', () => {
    const code = deriveActivation(vectors.secret, request, 1);
    expect(code).toMatch(/^\d{4}-\d{4}-\d{4}$/);
    expect(normalise(code)).toHaveLength(12);
  });

  it('produces a different code per term, so a code cannot be reused for a longer one', () => {
    const codes = SUPPORTED_TERMS.map((years: number) =>
      deriveActivation(vectors.secret, request, years),
    );
    expect(new Set(codes).size).toBe(SUPPORTED_TERMS.length);
  });

  it('produces a different code under a different key', () => {
    expect(deriveActivation(vectors.secret, request, 1)).not.toBe(
      deriveActivation('a-different-key', request, 1),
    );
  });

  it('binds a code to one machine', () => {
    // FR-025. Machine B's code must not be derivable from machine A's request.
    const a = deriveActivation(vectors.secret, vectors.machines.A.terms['0'].requestCode, 1);
    const b = deriveActivation(vectors.secret, vectors.machines.B.terms['0'].requestCode, 1);
    expect(a).not.toBe(b);
  });
});
