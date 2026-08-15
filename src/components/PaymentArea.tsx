import type { CSSProperties } from 'react';

import type { OrderState, PaymentMethod } from '../lib/orderReducer';
import { changeDueMinor, receivedMinor } from '../lib/orderReducer';
import { ChangeDue } from './ChangeDue';
import { MethodSelector } from './MethodSelector';
import { ReceivedField } from './ReceivedField';

/*
 * The payment area (FR-046, design-plan.md §3 revision 2).
 *
 * This is the "different register" the brief asks for — quieter, larger,
 * unmistakable — and it earns that by three mechanisms rather than one:
 *
 *   1. it is the only region where NO category colour appears at all;
 *   2. it is the only region containing a recession (the change window), and
 *      on a light ground that recession is a 16.8:1 step rather than the 1.14
 *      step the dark build managed;
 *   3. it is the only region where --font-numeric runs above --text-total.
 *
 * A fourth mechanism was lost in revision 2 and design-plan.md §5 records it:
 * the dark build kept a permanent field of keys here, which made the region
 * visually distinct at all times. With the keypad floating, the resting area is
 * a window, a field and a two-button row. Mechanisms 1-3 carry it, but the cost
 * is real and is not pretended away.
 *
 * Budget, inside the reserved --size-payment-block track:
 *
 *   12 pad + 100 window + 8 gap + 68 received + 8 gap + 64 method + 12 pad = 272
 *
 * Asserted arithmetically by tests/unit/tokens.test.ts, because a few pixels of
 * drift here would push the method row out of the panel and the failure would
 * look like a design choice rather than a bug. Nothing here is content-sized,
 * so nothing here can move (SC-003) — including when the keypad opens, which is
 * out of flow entirely (FR-031b).
 */

const AREA: CSSProperties = {
  blockSize: 'var(--size-payment-block)',
  padding: 'var(--space-4)',
  gap: 'var(--space-3)',
  backgroundColor: 'var(--color-surface-raised)',
};

interface PaymentAreaProps {
  state: OrderState;
  onKey: (key: string) => void;
  onSelectMethod: (method: PaymentMethod) => void;
}

export function PaymentArea({ state, onKey, onSelectMethod }: PaymentAreaProps) {
  return (
    <div data-region="payment" className="flex flex-col" style={AREA}>
      {/* The signature element, full panel width. */}
      <ChangeDue changeMinor={changeDueMinor(state)} />

      {/* The keypad's trigger. Always present, always the same height. */}
      <ReceivedField receivedMinor={receivedMinor(state)} onKey={onKey} />

      <MethodSelector method={state.method} onSelect={onSelectMethod} />
    </div>
  );
}
