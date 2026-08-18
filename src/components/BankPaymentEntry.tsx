import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

import { Action, Field, TextWell } from './FormKit';
import { listBankAccounts } from '../lib/ipc';
import type { BankAccount } from '../lib/ipc';
import { Ltr } from './Amount';

/*
 * Choosing the bank destination and its reference (FR-054, FR-055).
 * design-plan-002.md §B.1 interruption pattern — Pass B, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * BOTH ARE REQUIRED, AND THAT IS ENFORCED IN THREE PLACES
 * ---------------------------------------------------------------------------
 *   1. here — the confirming action is inert until both are given;
 *   2. `commit_order` — `Validation`, naming which field is missing;
 *   3. the schema — `CHECK (method = 'cash' OR (bank_account_id IS NOT NULL
 *      AND reference_no IS NOT NULL))`, where it cannot be bypassed at all.
 *
 * Three is not redundancy for its own sake. (1) is the courtesy, (3) is the
 * guarantee, and (2) exists because a `CHECK` violation surfaces as a generic
 * constraint message and FR-098 wants the cashier told which field to fill.
 *
 * ---------------------------------------------------------------------------
 * ONLY ACTIVE ACCOUNTS ARE SELECTABLE (FR-024)
 * ---------------------------------------------------------------------------
 * `listBankAccounts(false)`. A deactivated account stops being selectable at
 * payment time but never stops resolving — the shift report covering last
 * month still prints its name, which is exactly why the account is a row and
 * `payments.bank_account_id` is a foreign key rather than a copied string.
 */

/*
 * T058 — the one service surface.
 *
 * Every interruption in this application shares this treatment: the raised
 * plane, the card radius, the hairline, and `--shadow-soft-lg`. Story 4's
 * requirement is that a cashier meets ONE surface whatever interrupted them,
 * rather than a different one per interruption.
 *
 * `--shadow-soft-lg` is the same shadow at a larger SIZE, not a second
 * elevation level (contract §1.4). This region does not float — it occupies the
 * grid track, as the header comment explains — so the larger shadow is doing
 * the modest job of separating a surface from the plane behind it, not
 * pretending to a height the layout does not have.
 */
const SLAB: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-card)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  boxShadow: 'var(--shadow-soft-lg)',
  padding: 'var(--space-8)',
  gap: 'var(--space-6)',
};

/**
 * An account tile. The category-plate grammar applied to a destination — the
 * same shape the sign-in name tiles use (§B.1.2), so a filled field with
 * knocked-out light text means "this one" everywhere in the application.
 */
const TILE: CSSProperties = {
  minBlockSize: 'var(--size-touch-action)',
  paddingInline: 'var(--space-5)',
};

interface BankPaymentEntryProps {
  bankAccountId: string | null;
  referenceNo: string;
  onChoose: (bankAccountId: string) => void;
  onReference: (referenceNo: string) => void;
  onDone: () => void;
  onCancel: () => void;
}

export function BankPaymentEntry({
  bankAccountId,
  referenceNo,
  onChoose,
  onReference,
  onDone,
  onCancel,
}: BankPaymentEntryProps) {
  const [accounts, setAccounts] = useState<BankAccount[] | null>(null);

  useEffect(() => {
    void (async () => setAccounts(await listBankAccounts(false)))();
  }, []);

  const complete = bankAccountId !== null && referenceNo.trim() !== '';

  return (
    <div
      className="flex h-full w-full flex-col items-center overflow-y-auto"
      style={SLAB}
      data-screen="bank-payment"
    >
      <div className="flex flex-col items-center" style={{ gap: 'var(--space-3)' }}>
        <h1 className="font-display text-total text-ink">تحويل بنكي</h1>
        <p
          className="font-body text-line text-center"
          style={{
            color: 'var(--color-ink-muted)',
            maxInlineSize: 'var(--size-keypad-float-inline)',
          }}
        >
          اختر الحساب الذي وصل إليه التحويل، واكتب رقم الحوالة.
        </p>
      </div>

      <div
        className="flex flex-col"
        style={{ gap: 'var(--space-3)', inlineSize: 'var(--size-keypad-float-inline)' }}
        data-region="bank-accounts"
      >
        {accounts?.length === 0 ? (
          /*
           * A designed zero state, and it names the way out (FR-098). A
           * restaurant with no active account is a restaurant that takes cash
           * — legitimate, per `domain/banking.rs`, which is why there is no
           * guard against deactivating the last one.
           */
          <p className="font-body text-line text-ink text-center">
            لا يوجد حساب بنكي نشط. أضف حسابًا من الإعدادات، أو استلم نقدًا.
          </p>
        ) : (
          accounts?.map((account) => {
            const chosen = account.id === bankAccountId;
            return (
              <button
                key={account.id}
                type="button"
                data-bank-account={account.id}
                aria-pressed={chosen}
                onClick={() => onChoose(account.id)}
                className="flex items-center justify-between"
                style={{
                  ...TILE,
                  backgroundColor: chosen ? 'var(--color-ink)' : 'var(--color-surface)',
                  color: chosen ? 'var(--color-surface)' : 'var(--color-ink)',
                }}
              >
                <span className="font-display text-card-name">{account.displayName}</span>
                <Ltr className="text-footer-label">
                  {account.accountIdentifier}
                </Ltr>
              </button>
            );
          })
        )}
      </div>

      <div style={{ inlineSize: 'var(--size-keypad-float-inline)' }}>
        {/*
          * FR-055 — the reference is free text, not a number. Transfer
          * references in this market carry letters and dashes, so this is a
          * `TextWell` and NOT the money keypad: FR-096 requires a keypad for
          * every NUMERIC input, and a reference is an identifier that happens
          * to contain digits.
          */}
        <Field label="رقم الحوالة">
          <TextWell
            name="bank-reference"
            value={referenceNo}
            onChange={onReference}
          />
        </Field>
      </div>

      <div className="flex items-center" style={{ gap: 'var(--space-5)' }}>
        <Action name="cancel-bank" label="إلغاء" variant="quiet" onClick={onCancel} />
        <Action name="confirm-bank" label="تم" disabled={!complete} onClick={onDone} />
      </div>
    </div>
  );
}
