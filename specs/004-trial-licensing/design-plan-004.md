# Design Plan — Free Trial and Offline Activation

**Feature**: `004-trial-licensing`
**Gate**: Article XIII pre-implementation (Development Workflow gate 2)
**Status**: **APPROVED** — Pass B, 2026-08-26
**Binding**: `design-brief.md` v2, `specs/003-visual-redesign/contracts/tokens.md`

No component code for this feature may be written until the status line above
reads APPROVED.

---

## What kind of design problem this is

Not a greenfield one. `design-brief.md` is binding and carries a visual
reference; feature 003 fixed the token surface; and Article XIII scores this
work on **divergence from the reference**, not on novelty. Three of the four
surfaces here are existing patterns carrying new content, and the correct design
outcome for those is that a cashier cannot tell they are new.

That leaves exactly one real design problem, and the plan spends its attention
there:

> **A twelve-digit number that a person reads aloud, down a phone line, in
> Arabic, while a customer waits at the counter.**

Nothing in this application has had to do that before. Every other figure on
screen is read silently by the person looking at it. This one is transcribed by
a second person who cannot see it, and a single misheard digit produces an
activation code that does not work — with no diagnostic beyond "it says the code
is wrong."

## Color

No new values. The full palette is inherited; these five are what this feature
touches.

| Token | Where |
|---|---|
| `--color-surface` | the plane behind the gate |
| `--color-surface-raised` | the slab, the strip, the chip |
| `--color-ink` | the request code, titles |
| `--color-ink-muted` | the explanation, contact lines, the resting chip |
| `--color-alert` | the warning chip, the expiry strip edge, refusals |

**`--color-alert` is an edge, never a fill.** Inherited verbatim from
`BackupBanner.tsx:5-26`, and it decides the trial chip's warning state below.
`--color-accent` fills exactly one control per surface — the primary action —
per `FormKit.ACTION_PRIMARY`.

## Type

No new faces and no new sizes. The one decision worth arguing:

**The request code is set at `--text-change`** — the change-due size, the
largest text the application has, mandated by Article XI-a as the largest thing
on the payment screen.

That is deliberate reuse, not borrowing. Change due and the request code are the
same task: a number a cashier reads out under time pressure, once, correctly.
Setting the request code at `--text-total` (the title size) would have been the
"reasonable" choice and would have made it the same size as the heading above
it — which is exactly wrong for the one element on the surface that has to
survive being spoken.

| Role | Token |
|---|---|
| Request code | `--text-change`, `font-numeric tabular-nums` via `<Ltr>` |
| Surface title | `--text-total`, `font-display` |
| Explanation | `--text-line`, `--color-ink-muted` |
| Contact lines, chip, expiry | `--text-footer-label` |
| Code entry digits | `--text-received` |

## Layout

Four surfaces. Three are existing patterns; the register for each is named
because Article XI requires it.

```
1. TrialChip            till    header, inline-end of the title
2. LicenceGate          till    the SLAB, occupying the item grid
3. LicenceBanner        till    the STRIP, docked, above the grid
4. Settings > الترخيص   admin   a Group, dense rows
```

**The gate occupies the item grid; it does not float.** Header and nav rail stay
at full contrast. This is `TillScreen.tsx:98-106` and `AdminAuthPrompt.tsx:30-40`
verbatim — no overlay, no scrim, no focus trap, because this application has no
overlay layer to put one on. It is also why FR-015 forbids a third full-screen
takeover: `FirstRunScreen.tsx:13-26` records that first-run and sign-in are the
only two, and that a third is "a signal rather than a request."

```
┌─ TILL ─────────────────────────────────────────────────┐
│  الطلب   [ نسخة تجريبية · متبقٍ 3 ]        ← TrialChip │
├──────────────────────────────┬─────────────────────────┤
│                              │                         │
│      ┌────────────────────┐  │      order panel        │
│      │ انتهت النسخة        │  │      (untouched,        │
│      │ التجريبية           │  │       full contrast,    │
│      │                    │  │       lines intact)     │
│      │  أرسل رمز الطلب:    │  │                         │
│      │                    │  │                         │
│      │   4821-9077-3164   │  │  ← --text-change        │
│      │                    │  │                         │
│      │  واتساب  +249 …     │  │                         │
│      │  بريد   hossam…    │  │                         │
│      │                    │  │                         │
│      │ [ إدخال رمز التفعيل ]│  │                         │
│      └────────────────────┘  │                         │
│           the SLAB           │                         │
└──────────────────────────────┴─────────────────────────┘
    nav rail stays, at full contrast
```

The gate has three steps in one slab: read the code → an administrator PIN
(`AdminAuthPrompt`, unchanged, with a full-sentence `reason`) → enter twelve
digits on the shared `DigitPad`, whose confirm is inert until the entry is
complete.

**Code entry reuses the PIN pad's geometry, not the money pad's.**

> **Revised after capture (D-5).** This originally said `Keypad mode="pin"`.
> Feature 003 then replaced the PIN pad with a local three-column one, which put
> two different pad shapes back to back in this flow. Entry now uses a shared
> `DigitPad` carrying 003's geometry. See the comparison.

The original reasoning still holds. The **pad** is the right thing to share —
digits, a clear, a delete, a confirm — but `PinEntry`'s four-to-six masked
squares are not: stretching them to twelve would produce a row too fine to read
at arm's length. So the pad is shared and the display is not. The entry shows
three groups of four, mirroring how the request code above it is grouped, so the
operator's eye maps one onto the other.

## Signature

**The grouped code, and the fact that both codes are grouped identically.**

It is the only element in this feature a person will remember, because it is the
only one they will say out loud. Three groups of four, hyphenated exactly as the
backend returns them — the string is rendered verbatim rather than reformatted,
so what is on screen is byte-for-byte what the vendor tool expects to be typed
back. Any client-side prettifying is a chance for the two to drift, and the
symptom would be a shop that cannot activate.

Everything else on these surfaces is deliberately quiet. Chanel's rule: the
accessory removed is the illustration, the icon, and the progress indicator the
three-step flow seemed to invite.

## Motion

None beyond what the tokens already carry. `prefers-reduced-motion` is respected
because nothing here animates. A licence block is not a moment to decorate.

---

## Pass B — critique of the above

Four things were wrong on the first pass, and are now corrected.

**1. A progress indicator for the three steps. Cut.** The first plan had `1 · 2 · 3`
across the top of the slab. The `frontend-design` skill's own warning applies
exactly: numbered markers are only honest when the content is a sequence the
reader needs to track. Here the operator is never on step 2 wondering how many
remain — they are handed a PIN prompt, then a keypad. No other interruption in
this application numbers its steps, and the discount and void flows are also
multi-step. It was decoration that would have made this surface the odd one out.

**2. A large warning illustration on the gate. Cut.** There is a bundled
illustration set (`categoryIllustration.ts`) and it was tempting. But an
illustration on a commercial block reads as an apology, and the two things the
operator needs — that nothing was lost, and the twelve digits — are both text.
Article XI-a's "every control carries a word" points the same way. The space it
would have taken now goes to the code.

**3. The trial chip was going to be an amber fill.** Wrong, and it would have
failed review: `BackupBanner.tsx:5-26` establishes that `--color-alert` is an
inline-start edge and never a fill, precisely so that an alert cannot be
mistaken for a category tint. The warning chip now takes a `--size-cat-edge`
inline-start edge in `--color-alert` with its text in `--color-alert`, and the
surface stays `--color-surface-raised`. This is now consistent with the two
banners the cashier already knows.

**4. "نسخة تجريبية — 12 طلبًا متبقيًا" was going to be the chip copy at all
times.** Two jobs in one label. The chip now reads `نسخة تجريبية · متبقٍ 12`,
where the count is the only part that changes and sits inside `<Ltr>`. The
explanation of what happens at zero belongs to the one-time notice at three
remaining (FR-008), which is a sentence with room for it — not to a chip the
cashier passes their eyes over four hundred times a week.

**What survived the critique unchanged**: the reuse of `--text-change` for the
request code. Re-derived from the brief a second time and it still holds — it is
the only size in the system chosen for a number that gets spoken, and this is the
second such number.

---

## Verification (Article XIII completion, gate 3)

Capture `licence-blocked`, `licence-activate`, `licence-warning` and
`settings-licence` at 1366×768 and 1920×1080 through the registry entries, place
each beside the reference, and itemise every difference in radius, shadow,
spacing, type weight and colour in `comparisons/`. **The story is incomplete
while that list is non-empty.** "Looks good" is not verification.

`specs/003-visual-redesign/exclusions.md` is frozen and governs feature 003. It
is not appended to and not consulted here.
