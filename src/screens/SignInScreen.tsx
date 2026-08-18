import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

import { PinEntry } from '../components/PinEntry';
import { Action } from '../components/FormKit';
import { isPosError, listActiveUsers, signIn } from '../lib/ipc';
import type { Session, UserTile } from '../lib/ipc';

/*
 * Sign-in (FR-030, FR-030a, FR-031).
 * design-plan-002.md §B.1.2 — Pass B, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * NAME FIRST, THEN PIN — and the order is a control, not a preference
 * ---------------------------------------------------------------------------
 * FR-030 fixes it and FR-030a explains why: **a PIN is never used to search
 * for or select a user.** If entering a PIN found whoever it belonged to, then
 * two staff sharing one (which FR-030a explicitly permits) would sign in as
 * each other, and every financial row would name the wrong person.
 *
 * So identity is chosen from a list, and the PIN only ever verifies the
 * identity already chosen.
 *
 * The second of the two principled full takeovers (§B.1.2): before anyone is
 * signed in, the nav rail's destinations are unreachable, the header has no
 * user, and the order panel has no order — rendering them would be furniture
 * pretending to be a frame.
 */

const SCREEN: CSSProperties = { backgroundColor: 'var(--color-surface)' };

const SHEET: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
  padding: 'var(--space-8)',
};

const TILES: CSSProperties = {
  gap: 'var(--space-4)',
  maxInlineSize: 'var(--size-keypad-float-inline)',
};

/**
 * A name tile is the category-plate grammar applied to a person: a filled field
 * with knocked-out light text. Administrators take ink, cashiers ink-muted — so
 * the role is legible without a badge, using two values already in the surface.
 */
const TILE_BASE: CSSProperties = {
  /*
   * The card floor on BOTH axes (FR-013, Constitution XI-a).
   *
   * `minBlockSize` was here from the start; `minInlineSize` was not, and the
   * tile passed anyway — because the column shrinks to its content and the
   * seeded names happened to render wider than the floor. That is not a size,
   * it is a coincidence about a person's name, and feature 003's type change is
   * what exposed it: Rubik's Arabic is narrower than Readex Pro's at the same
   * size, so the widest tile fell under the floor and
   * `touch-targets-002.spec.ts` caught it.
   *
   * A one-glyph name would have broken it under either face. The floor is now
   * stated on the axis it was being met on by luck.
   */
  minBlockSize: 'var(--size-touch-card)',
  minInlineSize: 'var(--size-touch-card)',
  paddingInline: 'var(--space-5)',
  paddingBlock: 'var(--space-4)',
  gap: 'var(--space-1)',
  color: 'var(--color-surface)',
};

const TILE_ADMIN: CSSProperties = {
  ...TILE_BASE,
  backgroundColor: 'var(--color-ink)',
};

const TILE_CASHIER: CSSProperties = {
  ...TILE_BASE,
  backgroundColor: 'var(--color-ink-muted)',
};

interface SignInScreenProps {
  onSignedIn: (session: Session) => void;
  restaurantName: string | null;
}

export function SignInScreen({ onSignedIn, restaurantName }: SignInScreenProps) {
  const [users, setUsers] = useState<UserTile[] | null>(null);
  const [chosen, setChosen] = useState<UserTile | null>(null);
  const [pin, setPin] = useState('');
  const [notice, setNotice] = useState<string | undefined>();
  const [lockedSeconds, setLockedSeconds] = useState<number | null>(null);

  useEffect(() => {
    void (async () => setUsers(await listActiveUsers()))();
  }, []);

  /*
   * The countdown is live (§B.3, Change 3). A static "try again in 43 seconds"
   * is stale the moment it is rendered, and a cashier watching a number that
   * does not move cannot tell whether the lockout is still in force.
   */
  useEffect(() => {
    if (lockedSeconds === null) return;
    if (lockedSeconds <= 0) {
      setLockedSeconds(null);
      setNotice(undefined);
      return;
    }
    const timer = setTimeout(() => setLockedSeconds(lockedSeconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [lockedSeconds]);

  const attempt = async () => {
    if (!chosen) return;
    try {
      onSignedIn(await signIn(chosen.id, pin));
    } catch (error) {
      setPin('');
      if (isPosError(error) && error.kind === 'LockedOut') {
        setLockedSeconds(error.seconds_remaining ?? 60);
        return;
      }
      setNotice(
        isPosError(error) ? error.message : 'تعذّر تسجيل الدخول. حاول مرة أخرى.',
      );
    }
  };

  return (
    <div
      className="flex h-screen w-screen items-center justify-center overflow-hidden"
      style={SCREEN}
      data-screen="sign-in"
      data-step={chosen ? 'pin' : 'name'}
    >
      <div style={SHEET}>
        <div className="flex flex-col items-center" style={{ gap: 'var(--space-6)' }}>
          <div className="flex flex-col items-center" style={{ gap: 'var(--space-2)' }}>
            <h1 className="font-display text-total text-ink">
              {restaurantName ?? 'نقطة البيع'}
            </h1>
            <p
              className="font-body text-footer-label"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              {chosen ? 'أدخل رقمك السري' : 'اختر اسمك'}
            </p>
          </div>

          {chosen === null ? (
            <div className="flex flex-col" style={TILES} data-region="user-tiles">
              {users?.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  data-user={user.id}
                  onClick={() => {
                    setChosen(user);
                    setNotice(undefined);
                  }}
                  className="flex flex-col items-start"
                  style={user.role === 'admin' ? TILE_ADMIN : TILE_CASHIER}
                >
                  <span className="font-display text-card-name">{user.name}</span>
                  {/* The role as a WORD, never a badge or a colour alone. */}
                  <span className="font-body text-footer-label">
                    {user.role === 'admin' ? 'مدير' : 'كاشير'}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <PinEntry
                label={`الرقم السري — ${chosen.name}`}
                entry={pin}
                onEntry={setPin}
                onConfirm={() => void attempt()}
                notice={
                  lockedSeconds !== null
                    ? // §B.3, Change 3: the way out comes FIRST. The per-user
                      // lockout exists precisely so someone else can sign in,
                      // and the interface should say so rather than leave the
                      // cashier staring at a timer. It states the wait; it does
                      // not accuse.
                      `تم إيقاف الإدخال مؤقتًا. حاول بعد ${lockedSeconds} ثانية، أو اسأل مستخدمًا آخر أن يسجّل الدخول.`
                    : notice
                }
                noticeTone={lockedSeconds !== null ? 'muted' : 'alert'}
              />

              <Action
                name="back-to-names"
                label="اختر اسمًا آخر"
                variant="quiet"
                onClick={() => {
                  setChosen(null);
                  setPin('');
                  setNotice(undefined);
                }}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
