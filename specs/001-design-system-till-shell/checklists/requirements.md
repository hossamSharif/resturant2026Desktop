# Specification Quality Checklist: Design System & Till Screen Shell

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-08-14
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

**Validation iteration 1 — findings and resolutions:**

- *Implementation detail leak*: the source description named Tailwind config as the token
  location. Rewritten as "a single central definition" (FR-001, FR-007) with the framework
  named only in the Constitution-derived Assumptions. FR-008 states the framework's default
  palette and type scale are unused without naming the framework in the requirement.
- *Untestable requirement*: "category identity readable at a glance" was subjective.
  Anchored to a concrete test in US1 scenario 6 and FR-002 (identifiable without reading
  the label) and SC-007 (verified against the image-less fixture subset).
- *Missing measurable bound*: touch targets were narrative. Bound to the Constitution's
  concrete numbers in FR-006 and SC-008 (90px card short side, 60px button height).
- *Scope boundary*: discount appears in the footer but discount logic is out of scope.
  Resolved explicitly as a display-only fixture value in Assumptions and restated under
  Out of Scope.

**Validation iteration 2 — design brief resolved:**

`design-brief.md` is now present at the repository root, so Constitution Principle XIII is
satisfiable and the FR-009 / FR-036 dependency is closed. Re-reading the spec against the
brief surfaced binding constraints the first draft did not carry. Added as a new
"Design Brief Conformance Requirements" section:

- FR-043 — instrument, not dashboard; stock SaaS vocabulary and desktop-web density banned.
- FR-044 — the three named AI-default palettes are excluded.
- FR-045 — exactly one signature element, in the item grid or the payment area.
- FR-046 — the payment area reads as a different register from the rest of the screen.
- FR-047 — motion only confirms actions; nothing ambient, nothing on load.
- FR-048 — no icon-only controls; staff turnover means nothing may assume prior knowledge.
- FR-049 — legibility at arm's length, at an angle, on a low-contrast panel.
- FR-050 — Arabic copy, plain and active, using staff vocabulary not schema vocabulary.

FR-009 was also widened from "a token plan" to the brief's full first-pass deliverable:
palette, type, layout wireframes at both resolutions, and the named signature element.
SC-013 through SC-016 added to make the new requirements verifiable.

All checklist items re-verified after these additions and still pass.
