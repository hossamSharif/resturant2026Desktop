import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

import { Action, Field, TextWell } from '../components/FormKit';
import { Entry, EntryEmpty, EntryStack } from '../components/EntryList';
import {
  isPosError,
  listBankAccounts,
  saveBankAccount,
  setBankAccountActive,
} from '../lib/ipc';
import type { BankAccount } from '../lib/ipc';
import { useActingUserId } from '../lib/session';

/*
 * Bank accounts — where a transfer lands (FR-023, FR-024, FR-025).
 * design-plan-002.md §A.1.1, §A.1.2 — Pass A, APPROVED 2026-08-15.
 *
 * The property worth stating on the screen as well as in the schema: **a
 * deactivated account stops being selectable at payment time but never stops
 * resolving.** A payment made last month names this account, and the report
 * covering last month prints its display name. That is why deactivation is the
 * only removal, and why the entry stays in this list forever.
 */

const SCREEN: CSSProperties = { backgroundColor: 'var(--color-surface)' };

const FORM: CSSProperties = {
  padding: 'var(--space-7)',
  maxInlineSize: 'var(--size-panel-inline)',
  gap: 'var(--space-5)',
};

type Draft = { id: string | null; displayName: string; accountIdentifier: string } | null;

export function BankAccountsScreen() {
  const userId = useActingUserId();
  const [accounts, setAccounts] = useState<BankAccount[] | null>(null);
  const [draft, setDraft] = useState<Draft>(null);
  const [refusal, setRefusal] = useState<string | undefined>();

  const load = async () => setAccounts(await listBankAccounts(true));

  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    if (!draft) return;
    try {
      await saveBankAccount(draft, userId);
      setDraft(null);
      setRefusal(undefined);
      await load();
    } catch (error) {
      setRefusal(isPosError(error) ? error.message : 'تعذّر حفظ الحساب.');
    }
  };

  if (draft) {
    return (
      <div className="flex h-full flex-col" style={SCREEN} data-screen="bank-account-form">
        <div className="flex flex-col" style={FORM}>
          <Field label="اسم الحساب" refusal={refusal}>
            <TextWell
              name="account-name"
              value={draft.displayName}
              onChange={(displayName) => setDraft({ ...draft, displayName })}
              focused
            />
          </Field>
          <Field label="رقم الحساب">
            <TextWell
              name="account-identifier"
              value={draft.accountIdentifier}
              onChange={(accountIdentifier) => setDraft({ ...draft, accountIdentifier })}
            />
          </Field>
          <div className="flex" style={{ gap: 'var(--space-3)' }}>
            <Action name="save-account" label="حفظ" onClick={() => void save()} />
            <Action
              name="cancel-account"
              label="إلغاء"
              variant="quiet"
              onClick={() => {
                setDraft(null);
                setRefusal(undefined);
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden" style={SCREEN} data-screen="bank-accounts">
      <div className="flex shrink-0 items-center" style={{ padding: 'var(--space-5)' }}>
        <Action
          name="new-account"
          label="حساب جديد"
          onClick={() => setDraft({ id: null, displayName: '', accountIdentifier: '' })}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {accounts === null ? null : accounts.length === 0 ? (
          <EntryEmpty message="لا توجد حسابات بنكية. أضف حسابًا لتتمكن من استلام التحويلات." />
        ) : (
          <EntryStack>
            {accounts.map((account) => (
              <Entry
                key={account.id}
                name={account.id}
                label={account.displayName}
                detail={
                  <bdi dir="ltr" className="font-numeric tabular-nums">
                    {account.accountIdentifier}
                  </bdi>
                }
                isActive={account.isActive}
                onSelect={() =>
                  setDraft({
                    id: account.id,
                    displayName: account.displayName,
                    accountIdentifier: account.accountIdentifier,
                  })
                }
              >
                <Action
                  name={`toggle-${account.id}`}
                  label={account.isActive ? 'إيقاف' : 'تفعيل'}
                  variant="quiet"
                  fixed
                  onClick={() => {
                    void (async () => {
                      await setBankAccountActive(account.id, !account.isActive, userId);
                      await load();
                    })();
                  }}
                />
              </Entry>
            ))}
          </EntryStack>
        )}
      </div>
    </div>
  );
}
