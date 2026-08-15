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

const SELECTED: CSSProperties = {
  ...OPTION,
  backgroundColor: 'var(--color-accent)',
  color: 'var(--color-surface)',
};

const UNSELECTED: CSSProperties = {
  ...OPTION,
  backgroundColor: 'var(--color-surface)',
  color: 'var(--color-ink)',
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
            className="font-body text-key flex flex-1 items-center justify-center"
            style={isSelected ? SELECTED : UNSELECTED}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
