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
