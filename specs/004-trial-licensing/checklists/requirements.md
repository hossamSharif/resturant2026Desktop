# Specification Quality Checklist: Free Trial and Offline Activation

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-08-26
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- The feature as originally described required the application to send an email.
  That is refused by Constitution Principle I, which forbids network access
  permanently, and the refusal is not a matter of preference: building it would
  need a MAJOR constitutional amendment removing a founding principle. The spec
  records the inversion that keeps the same commercial outcome — the application
  displays a code and a person carries it — in its Overview and in
  [research.md](../research.md) R1. The internet connection the original
  description asked for still exists; it is on the shop's phone, and FR-019
  requires the on-screen copy to say so rather than imply the machine connects.

- Ten clarifications were resolved on 2026-08-26 and are recorded in the spec's
  Clarifications section. None remains deferred. The two with the widest
  consequences were the challenge-and-response construction, which removed any
  stored correct answer, and the decision to hold state outside the database,
  which is the only reason a reinstall does not grant a fresh trial.

- **One deliberate, documented weakness.** Offline verification requires the
  signing key to be present in the shipped binary, so a sufficiently determined
  reverse engineer can extract it and mint codes. This is stated plainly in
  [research.md](../research.md) R3 and is listed Out of Scope in the spec rather
  than papered over. The only construction that would close it is an online
  licence server, which Principle I forbids. The threat model this feature does
  defeat — copying the application to a second till, editing `pos.db`, and
  reinstalling to reset a spent trial — is the realistic one for a restaurant
  point-of-sale.

- **Three requirements deliberately choose the weaker control.** FR-038 requires
  a bad anchor signature to be disregarded rather than to lock; FR-039 requires
  no clock reading ever to lock; FR-040 requires an unreadable machine identity
  to degrade rather than to refuse to start. Each stronger alternative was
  available and each was declined for the same reason: a licensing feature that
  can lock out a paying shop mid-service during a Friday lunch has cost the
  vendor more than the piracy it prevented. The rationale is recorded in
  research.md R4 and R5.

- FR-013 and SC-007 are the requirements most likely to be eroded by a later
  change, and are stated in full for that reason. A blocked machine must still
  reach order history, all three reports, reprints, payouts, shift open, shift
  close, backups, and settings. Blocking those would strand an open shift with
  counted cash in an unreconciled drawer, which is a data-integrity problem
  created by a commercial control.

- Two format-level terms survive in the requirements. FR-016 and FR-020 name
  twelve digits in three groups of four. That is not an implementation leak: the
  digit-only constraint is forced by Constitution Article XI, which requires an
  on-screen numeric keypad for every numeric input on a till screen, and the
  grouping is forced by the code being read aloud over a phone.

- SC-010 is verified with the machine physically disconnected from all networks,
  matching how feature 002 proves SC-030. SC-003, SC-004 and SC-005 cannot be
  verified from the dev server and are carried as the manual steps in
  [quickstart.md](../quickstart.md); each of them fails silently if the
  implementation is wrong, because each looks like success from the outside.
