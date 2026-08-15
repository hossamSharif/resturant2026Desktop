# Design brief — Restaurant POS

Binding brief for all UI work. The `frontend-design` skill must be
loaded before any UI task, and its output measured against this
document.

---

## The subject

A point-of-sale terminal for a restaurant. Not a dashboard, not a
website, not a SaaS admin panel. It is an **instrument** — a tool
operated at speed by the same person for eight hours, in a room with
noise and pressure and a queue.

The nearest honest reference is not other software. It is a cash
register, a kitchen ticket rail, a chef's mise en place: everything in
a fixed position, reachable without looking, unchanging between shifts.

## Who uses it

A cashier who did not choose this software, was trained on it in
twenty minutes, and reads Arabic. They will use maybe six controls,
thousands of times. They are not exploring. They are executing.

And once a day, the owner, who wants one question answered: how much
came in, and does the cash in the drawer match.

## The single job

The till screen has one job: **take an order and settle it in as few
taps as possible, with zero ambiguity about the amount owed and the
change due.**

Everything else on that screen is subordinate to it.

## Non-negotiable constraints

- **Arabic-first, RTL.** Not a translated LTR layout. Designed RTL from
  the first wireframe.
- **Touch.** Item cards ≥90px, primary buttons ≥60px tall.
- **Fixed positions.** Controls never move, reflow, or reorder between
  states. Muscle memory is the primary interaction model.
- **Change due is the loudest element** on the payment screen.
- **Works with no item images.** The image-less state is a designed
  state, not a degraded one.
- **Legible at arm's length**, at an angle, under fluorescent light,
  on a cheap panel with poor contrast.

## Where the design should be spent

Two moments carry this product:

1. **The item grid.** Category identity should be immediately readable
   without reading — the cashier finds a drink by where and how it looks
   before they parse the label. This is the surface that needs a real
   idea, especially given many items will have no photograph.

2. **The payment moment.** Total, received, change. This is where an
   error costs the owner money. It should feel like a different register
   from the rest of the app — quieter, larger, unmistakable.

The signature element belongs in one of these two places, not scattered.

## What to avoid

- The three AI-default looks named in the skill. This brief leaves the
  palette free; do not spend that freedom on cream-and-terracotta,
  black-with-acid-accent, or hairline broadsheet.
- Stock SaaS dashboard vocabulary: card grids with soft shadows, muted
  greys, a lone accent colour on primary buttons.
- Default Tailwind palette and default type scale. Define tokens.
- Decorative animation. Motion is permitted only where it confirms an
  action — an item landing in the order panel, a payment settling.
  Nothing ambient, nothing on load.
- Iconography without labels. Staff turnover is high; nothing should
  require prior knowledge.
- Density borrowed from desktop web. This is closer to an appliance
  than a webpage.

## Copy

Arabic, plain, active. Name things as the staff name them, not as the
schema does. A button says what happens when it is pressed, and the
confirmation uses the same word. Errors state what went wrong and what
to do; they do not apologize.

## Deliverable for the first design pass

Before writing component code, produce and get agreement on:

- **Palette** — 4–6 named hex values, with the reasoning tied to this
  brief. Include the category-identity system.
- **Type** — display, body, and numeric faces. The numeric face matters
  more than usual here; amounts are read at a glance under pressure.
  Must have full Arabic coverage.
- **Layout** — ASCII wireframe of the till screen at 1366×768 and at
  1920×1080.
- **Signature** — the one element this interface is remembered by.

Then critique that plan for genericness, revise, and state what changed
and why. Only then build.

---

## Amendment — 2026-08-15: the reference screenshot

The owner supplied a reference screenshot of a light, teal-accented POS
layout and asked for its design to be applied. This amendment records
what that does and does not change, so a later reader does not have to
reconstruct it.

**What it changes.** The palette moves to a light ground. Nothing above
forbids that — this brief has always left the palette free, and it names
*cream*-and-terracotta as the default to avoid, not light grounds in
general. Four structural ideas from the reference are adopted: a top
header, a nav rail, category tiles carrying item counts, and quantity
steppers on the item cards.

**What it does not change.** Every line in *What to avoid* still binds,
and the reference screenshot breaks most of them. It is a stock SaaS
dashboard: rounded cards, soft shadows, muted greys, a lone teal accent
on the primary button, pastel category chips, web density. **It is a
reference for structure, not for vocabulary.** Specifically:

- **Rounded corners and drop shadows do not come across.** Zero radius
  and no shadow remain absolute.
- **Pastel category chips do not come across.** Category plates stay
  saturated fields with knocked-out light text. Lightening them into
  tints on white *is* the reference, and the reference is a dashboard.
- **A light ground must not warm toward cream.** The separation from
  AI-default #1 is that the ground is cool and green-cast rather than
  warm and paper-like. That separation is narrow and load-bearing.
- **Hairline rules stay banned.** With zero radius and a light ground,
  two of AI-default #3's three markers are already present; the absence
  of rules is the only thing holding the design away from it.
- **The header is the weakest region and is on probation.** A wordmark,
  a search field and a user block across the top is dashboard furniture
  and the till worked without it. It is thin, it is white, it carries no
  colour, its search is a real filter rather than decoration, and it has
  no notification bell. If the built screen reads generic, look there
  first.

**Two things in the reference are not built.** Its `Print` / `Place
Order` buttons implement tendering and printing, which are out of scope
and for which no action exists — shipping them inert would be a lie in
the interface. Its table concept is out of scope for v1 under
Constitution Principle XVI, confirmed directly by the owner.

**One trade is not settleable here.** A white screen under fluorescent
light on a glossy panel produces more veiling glare than a dark one. The
light system carries higher contrast ratios throughout, which is headroom
to lose, but *Legible at arm's length … on a cheap panel with poor
contrast* is a hardware claim and it must be checked on the real
terminal, not on a development monitor.
