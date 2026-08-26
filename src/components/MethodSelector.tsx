import type { CSSProperties } from 'react';

import type { PaymentMethod } from '../lib/orderReducer';

/*
 * Cash or bank, with cash preselected (FR-027, Constitution Principle V).
 *
 * Selecting changes the selection and **nothing else**. No payment is
 * processed, nothing is recorded, no drawer opens — that is a later feature's
 * territory and the spec's Assumptions say so explicitly.
 *
 * Both options carry text labels, in the words staff actually use: `كاش`
 * rather than the formal `نقدًا`, `بنك` rather than `تحويل بنكي` (FR-050).
 *
 * This is the one place `--color-accent` marks a selection. The category band
 * uses its own ramp instead, so the teal means exactly one thing on this screen
 * — two, counting the focus ring, and those are the only two.
 */

const OPTIONS: { method: PaymentMethod; label: string }[] = [
  { method: 'cash', label: 'كاش' },
  { method: 'bank', label: 'بنك' },
];

const OPTION: CSSProperties = {
  // The reserved row height, not the touch floor: the row must fill its slice
  // of the payment budget exactly, and 64 clears the touch floor anyway.
  blockSize: 'var(--size-method-block)',
  paddingInline: 'var(--space-4)',
};

/*
 * T051 — a segmented pill row, in the reference's treatment.
 *
 * The reference sets its payment methods as a row of rounded segments, the
 * chosen one filled. That is adopted; what is not adopted is its CONTENT. The
 * reference offers four methods and this offers exactly two — cash and bank
 * transfer (FR-004). Card and QR are absent by design and are classified under
 * exclusions X-1g and X-1h, not missing.
 *
 * Every segment carries a text label, never a card glyph or a QR mark
 * (FR-020).
 */
/*
 * The selected segment: an OUTLINE, not a fill (Ruling C).
 *
 * The reference marks its chosen method with a teal edge and teal text on the
 * same white ground as the others — not a solid teal block. This build filled
 * it, which made the method row the heaviest thing in the payment area and put
 * it in direct competition with the settle action right underneath it.
 *
 * The accent still marks the selection, which is all §A.3 asked for; it marks
 * it the way the reference does.
 */
const SELECTED: CSSProperties = {
  ...OPTION,
  backgroundColor: 'var(--color-surface)',
  color: 'var(--color-accent)',
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-accent)',
};

const UNSELECTED: CSSProperties = {
  ...OPTION,
  backgroundColor: 'var(--color-surface)',
  color: 'var(--color-ink)',
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
};

interface MethodSelectorProps {
  method: PaymentMethod;
  onSelect: (method: PaymentMethod) => void;
}

export function MethodSelector({ method, onSelect }: MethodSelectorProps) {
  return (
    <div
      role="radiogroup"
      aria-label="طريقة الدفع"
      data-region="method"
      className="flex"
      style={{ gap: 'var(--space-2)' }}
    >
      {OPTIONS.map((option) => {
        const isSelected = option.method === method;
        return (
          <button
            key={option.method}
            type="button"
            role="radio"
            aria-checked={isSelected}
            data-method={option.method}
            onClick={() => onSelect(option.method)}
            className="font-body text-line flex flex-1 items-center justify-center"
            style={isSelected ? SELECTED : UNSELECTED}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
