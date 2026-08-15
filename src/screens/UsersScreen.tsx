import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

import { Action, Field, TextWell } from '../components/FormKit';
import { Entry, EntryEmpty, EntryStack } from '../components/EntryList';
import { PinEntry, isCompletePin } from '../components/PinEntry';
import { isPosError, listUsers, resetPin, saveUser, setUserActive } from '../lib/ipc';
import type { UserRecord, UserRole } from '../lib/ipc';
import { useActingUserId } from '../lib/session';

/*
 * Staff (FR-027, FR-028, FR-029, FR-036).
 * design-plan-002.md §A.1.1, §A.1.2 — Pass A, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * FR-036 IS ENFORCED IN RUST; THIS SCREEN ONLY REPORTS IT
 * ---------------------------------------------------------------------------
 * The last active administrator can be neither deactivated nor demoted. That
 * check lives in `save_user` and `set_user_active`, and this screen shows the
 * refusal it returns rather than pre-empting it with a disabled button.
 *
 * Deliberate: a disabled control here would be a SECOND implementation of the
 * rule, computed from a list that may be one navigation stale — and the two
 * would eventually disagree about which administrator is the last one. The
 * command knows; the screen asks.
 *
 * ---------------------------------------------------------------------------
 * A PIN IS SET, NEVER SHOWN
 * ---------------------------------------------------------------------------
 * There is no path here that displays an existing PIN, because none exists to
 * display — only the Argon2id hash is stored (SC-008). Changing one is
 * `reset_pin`, which is the only recovery path FR-027 offers.
 */

const SCREEN: CSSProperties = { backgroundColor: 'var(--color-surface)' };

const FORM: CSSProperties = {
  padding: 'var(--space-7)',
  maxInlineSize: 'var(--size-panel-inline)',
  gap: 'var(--space-5)',
};

type Draft = { id: string | null; name: string; role: UserRole } | null;
type PinTarget = { id: string; name: string } | null;

export function UsersScreen() {
  const actingUserId = useActingUserId();
  const [users, setUsers] = useState<UserRecord[] | null>(null);
  const [draft, setDraft] = useState<Draft>(null);
  const [pinTarget, setPinTarget] = useState<PinTarget>(null);
  const [newPin, setNewPin] = useState('');
  const [refusal, setRefusal] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();

  const load = async () => setUsers(await listUsers(true));

  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    if (!draft) return;
    if (draft.name.trim() === '') {
      setRefusal('اكتب اسم الموظف.');
      return;
    }
    if (draft.id === null && !isCompletePin(newPin)) {
      setRefusal('الرقم السري من 4 إلى 6 أرقام.');
      return;
    }
    try {
      await saveUser(
        {
          id: draft.id,
          name: draft.name.trim(),
          role: draft.role,
          pin: draft.id === null ? newPin : null,
        },
        actingUserId,
      );
      setDraft(null);
      setNewPin('');
      setRefusal(undefined);
      await load();
    } catch (error) {
      // FR-036's refusal names WHY, so it is shown rather than replaced.
      setRefusal(isPosError(error) ? error.message : 'تعذّر حفظ الموظف.');
    }
  };

  const applyPinReset = async () => {
    if (!pinTarget || !isCompletePin(newPin)) return;
    await resetPin(pinTarget.id, newPin, actingUserId);
    setPinTarget(null);
    setNewPin('');
    setNotice('تم تغيير الرقم السري.');
  };

  if (pinTarget) {
    return (
      <div className="flex h-full flex-col items-center justify-center" style={SCREEN} data-screen="reset-pin">
        <PinEntry
          label={`رقم سري جديد — ${pinTarget.name}`}
          entry={newPin}
          onEntry={setNewPin}
          onConfirm={() => void applyPinReset()}
        />
        <Action
          name="cancel-reset"
          label="إلغاء"
          variant="quiet"
          onClick={() => {
            setPinTarget(null);
            setNewPin('');
          }}
        />
      </div>
    );
  }

  if (draft) {
    return (
      <div className="flex h-full flex-col overflow-y-auto" style={SCREEN} data-screen="user-form">
        <div className="flex flex-col" style={FORM}>
          <Field label="الاسم" refusal={refusal}>
            <TextWell
              name="user-name"
              value={draft.name}
              onChange={(name) => setDraft({ ...draft, name })}
              focused
            />
          </Field>

          {/* A two-button text pair, not a select and not a switch (FR-098). */}
          <Field label="الصلاحية">
            <div className="flex" style={{ gap: 'var(--space-3)' }}>
              <Action
                name="role-admin"
                label="مدير"
                variant={draft.role === 'admin' ? 'primary' : 'quiet'}
                onClick={() => setDraft({ ...draft, role: 'admin' })}
              />
              <Action
                name="role-cashier"
                label="كاشير"
                variant={draft.role === 'cashier' ? 'primary' : 'quiet'}
                onClick={() => setDraft({ ...draft, role: 'cashier' })}
              />
            </div>
          </Field>

          {draft.id === null ? (
            <PinEntry
              label="الرقم السري — من 4 إلى 6 أرقام"
              entry={newPin}
              onEntry={setNewPin}
              onConfirm={() => void save()}
            />
          ) : null}

          <div className="flex" style={{ gap: 'var(--space-3)' }}>
            <Action name="save-user" label="حفظ" onClick={() => void save()} />
            <Action
              name="cancel-user"
              label="إلغاء"
              variant="quiet"
              onClick={() => {
                setDraft(null);
                setNewPin('');
                setRefusal(undefined);
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden" style={SCREEN} data-screen="users">
      <div
        className="flex shrink-0 items-center"
        style={{ padding: 'var(--space-5)', gap: 'var(--space-4)' }}
      >
        <Action
          name="new-user"
          label="موظف جديد"
          onClick={() => {
            setDraft({ id: null, name: '', role: 'cashier' });
            setNewPin('');
          }}
        />
        {notice ? (
          <span
            data-region="users-notice"
            className="font-body text-footer-label"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            {notice}
          </span>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {users === null ? null : users.length === 0 ? (
          <EntryEmpty message="لا يوجد موظفون." />
        ) : (
          <EntryStack>
            {users.map((user) => (
              <Entry
                key={user.id}
                name={user.id}
                label={user.name}
                detail={
                  <span className="font-body">
                    {user.role === 'admin' ? 'مدير' : 'كاشير'}
                  </span>
                }
                isActive={user.isActive}
                onSelect={() =>
                  setDraft({ id: user.id, name: user.name, role: user.role })
                }
              >
                <Action
                  name={`reset-${user.id}`}
                  label="رقم سري جديد"
                  variant="quiet"
                  onClick={() => {
                    setPinTarget({ id: user.id, name: user.name });
                    setNewPin('');
                  }}
                />
                <Action
                  name={`toggle-${user.id}`}
                  label={user.isActive ? 'إيقاف' : 'تفعيل'}
                  variant="quiet"
                  fixed
                  onClick={() => {
                    void (async () => {
                      try {
                        await setUserActive(user.id, !user.isActive, actingUserId);
                        setNotice(undefined);
                        await load();
                      } catch (error) {
                        setNotice(
                          isPosError(error) ? error.message : 'تعذّر تغيير الحالة.',
                        );
                      }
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
