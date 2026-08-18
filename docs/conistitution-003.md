Amend the constitution to v1.2.0. Two articles change. Everything else stands unmodified.

Replace Article XI — Touch-first interface

Article XI currently applies one set of sizing rules to the whole application. The reference-led redesign in feature 003 requires two registers, because a touch till and a mouse-driven administrative screen cannot share a density.

Replace it with:

XI. Two interface registers

Every screen belongs to exactly one register. The registers share identical colour, radius, shadow, and type tokens. They differ only in size and density.

XI-a. Till register — the till screen, payment, order history, shift open and close, payout, PIN entry, and every modal reached during service.

Item cards: minimum 90px on the shorter side.
Primary action buttons: minimum 60px height.
An on-screen numeric keypad is available for every numeric input. Physical keyboard presence is never assumed.
The change-due figure is the largest text on the payment screen.
The reference's density is explicitly not applied here.

XI-b. Admin register — category, item, user, and bank account management, settings, and the three reports.

The reference's density applies directly. Compact cards, ~40px buttons, and dense tables are permitted.
Mouse and keyboard may be assumed.

A screen in doubt is a till screen.

Unchanged for both registers: every interactive control carries a text label, icon-only controls are a defect, and every screen holds without clipping at 1366×768 and 1920×1080.

Replace Article XIII — Design quality

The existing article directs the agent to invent a visual direction and critique it for genericness. Feature 003 supplies a reference instead, so the process becomes match-and-verify.

Replace it with:

XIII. Design fidelity

design-brief.md in the repository root is binding. It carries a visual reference, and fidelity to that reference is the standard.
Any task creating or reshaping UI must load the frontend-design skill before writing code. Its two-pass process applies with the second pass changed: critique for divergence from the reference, not for genericness. Generic is no longer a defect; differing from the reference is.
Tokens are defined once and referenced. No screen introduces a hardcoded colour, font size, radius, shadow, or spacing value.
Verification is a written comparison: capture the screen, place it beside the reference, and list the specific differences in radius, shadow, spacing, type weight, and colour. A UI task is not complete while that list is non-empty. "Looks good" is not a verification.
Quality floor, unchanged: visible keyboard focus, prefers-reduced-motion respected, no layout shift on data load.
Unchanged

Articles I through X, XII, and XIV through XVI stand as written, including Article XVI's exclusions. Feature 003 is presentation-only and adds no capability.