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

/*
 * The screen is the branded ground and nothing else.
 *
 * No fill of its own: `body` carries `--ground-image` under an opaque
 * `--color-surface`, and this is the screen it was chosen for — the one place
 * in the application with a real expanse of ground rather than a frame packed
 * edge to edge with regions.
 */
const SCREEN: CSSProperties = {};

/** The app's own name, on a bar across the top, as the mock sets it. */
const BAR: CSSProperties = {
  blockSize: 'var(--size-header-block)',
  paddingInline: 'var(--space-6)',
  backgroundColor: 'var(--color-surface)',
  borderBlockEndWidth: 'var(--size-hairline)',
  borderBlockEndStyle: 'solid',
  borderBlockEndColor: 'var(--color-hairline)',
};

/*
 * The sheet: a card, in the same language as every other card on the screen —
 * the raised plane, the card radius, one soft shadow paired with a hairline.
 *
 * It used to be a bare `--color-surface-raised` block with padding and no edge,
 * which read as a patch of a slightly different white rather than as a card.
 * That was invisible on a plain ground and is unreadable on a patterned one.
 */
const SHEET: CSSProperties = {
  inlineSize: 'var(--size-sign-in-sheet)',
  maxInlineSize: '100%',
  backgroundColor: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-card)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  boxShadow: 'var(--shadow-soft-lg)',
  padding: 'var(--space-6)',
  gap: 'var(--space-5)',
};

const TILES: CSSProperties = {
  gap: 'var(--register-gutter)',
};

/**
 * A name tile: an initial disc over the person's name and role.
 *
 * The filled ink plate this replaces made the role legible by VALUE — admins
 * took `--color-ink`, cashiers `--color-ink-muted` — which meant two people
 * were told apart by a shade of near-black, and the word underneath was doing
 * the work anyway. The mock sets these as light cards with a tinted disc, the
 * chosen one outlined in the accent, and that is both prettier and clearer: the
 * selection is the only thing carrying colour, so the only thing colour says is
 * "this one".
 */
const TILE_BASE: CSSProperties = {
  // The card floor on BOTH axes (FR-013). `minInlineSize` is stated rather than
  // left to the content: a one-glyph name would otherwise render a tile under
  // the floor, which is a size decided by a person's name.
  minBlockSize: 'var(--size-touch-card)',
  minInlineSize: 'var(--size-touch-card)',
  paddingInline: 'var(--space-4)',
  paddingBlock: 'var(--space-4)',
  gap: 'var(--space-3)',
  borderRadius: 'var(--radius-card)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  color: 'var(--color-ink)',
};

const TILE: CSSProperties = {
  ...TILE_BASE,
  backgroundColor: 'var(--color-surface)',
  borderColor: 'var(--color-hairline)',
};

/** Chosen: the accent edge over the mint fill — the category chip's grammar. */
const TILE_CHOSEN: CSSProperties = {
  ...TILE_BASE,
  backgroundColor: 'var(--color-primary-tint)',
  borderColor: 'var(--color-accent)',
};

/** The initial disc. Never the only thing on the tile — the name is beneath it. */
const DISC: CSSProperties = {
  inlineSize: 'var(--size-avatar)',
  blockSize: 'var(--size-avatar)',
  borderRadius: 'var(--radius-pill)',
  backgroundColor: 'var(--color-primary-tint)',
  color: 'var(--color-accent)',
};

const DISC_CHOSEN: CSSProperties = {
  ...DISC,
  backgroundColor: 'var(--color-accent)',
  color: 'var(--color-surface)',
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

  /*
   * SELECT, THEN CONFIRM (the mock's `تأكيد الاختيار`).
   *
   * Choosing a name used to jump straight to the PIN, which is one tap fewer
   * and is what the till wants everywhere else. Here it is the wrong trade:
   * this is the screen that decides whose name goes on every financial row of
   * the shift, and a mis-tap that silently became "you are now Hassan" was
   * recoverable only by noticing the name on the PIN step and going back.
   *
   * A separate confirm makes the choice visible before it is committed, and
   * gives the tile somewhere to show that it is selected.
   */
  const [selected, setSelected] = useState<UserTile | null>(null);

  const role = (user: UserTile) => (user.role === 'admin' ? 'مدير' : 'كاشير');

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden"
      style={SCREEN}
      data-screen="sign-in"
      data-step={chosen ? 'pin' : 'name'}
    >
      <header className="flex shrink-0 items-center" style={BAR}>
        <span className="font-display text-brand text-ink">
          {restaurantName ?? 'نقطة البيع'}
        </span>
      </header>

      <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto">
        <div className="flex flex-col items-stretch" style={SHEET} data-region="sign-in-sheet">
          {/*
            * The names step's own heading. The PIN step does NOT get one here:
            * `PinEntry` carries the mock's identity block — the disc, the name
            * and the role — at the top of the same card, and a heading above
            * that would be the interface asking twice who it has.
            */}
          {chosen === null ? (
            <div className="flex flex-col items-center" style={{ gap: 'var(--space-1)' }}>
              <h1 className="font-display text-total text-ink text-center">
                تسجيل الدخول للموظفين
              </h1>
              <p
                className="font-body text-footer-label text-center"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                اختر اسمك
              </p>
            </div>
          ) : null}

          {chosen === null ? (
            <>
              {/*
                * A ROW that wraps, as the mock sets it — two tiles side by
                * side. `wrap` rather than a fixed column count: the staff list
                * is however long it is, and a third name should start a second
                * line rather than squeeze the first two.
                */}
              <div
                className="flex flex-wrap justify-center"
                style={TILES}
                data-region="user-tiles"
              >
                {users?.map((user) => {
                  const isSelected = selected?.id === user.id;
                  return (
                    <button
                      key={user.id}
                      type="button"
                      data-user={user.id}
                      data-selected={isSelected}
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelected(user);
                        setNotice(undefined);
                      }}
                      className="flex flex-1 flex-col items-center justify-center text-center"
                      style={isSelected ? TILE_CHOSEN : TILE}
                    >
                      <span
                        aria-hidden="true"
                        className="font-display text-total flex shrink-0 items-center justify-center"
                        style={isSelected ? DISC_CHOSEN : DISC}
                      >
                        {user.name.trim().charAt(0)}
                      </span>
                      {/* Name and role on one line, and the role is a WORD —
                        * it used to be carried by the tile's fill value, which
                        * told two people apart by a shade of near-black. */}
                      <span className="font-body text-line">
                        {user.name} - {role(user)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <Action
                name="confirm-user"
                label="تأكيد الاختيار"
                disabled={selected === null}
                onClick={() => {
                  if (!selected) return;
                  setChosen(selected);
                  setNotice(undefined);
                }}
              />
            </>
          ) : (
            <>
              <PinEntry
                /* The name is the sheet's own subtitle now — see above. It
                  * was in both places, which read as the interface asking
                  * twice whether it had the right person. */
                label="إدخال رمز PIN"
                identity={{ name: chosen.name, role: role(chosen) }}
                confirmLabel="تسجيل الدخول"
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
                  setSelected(null);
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
