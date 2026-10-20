# Research — RXF-001

## Unresolved

_None — all questions resolved by `/clarify` on 2026-10-19._

## Decisions

| # | Question | Decision | Decided by |
|---|----------|----------|------------|
| Q1 | Who advances `Calendar` at `endDay()`? | Add `advanceDay()` to `Calendar`; `GrowthService` calls it and computes `seasonChanged` | user |
| Q2 | Failure reason for an empty watering can | Not needed: watering is unlimited (no can, no charges) | user |
| Q3 | Regrow duration | `daysToRegrow` overrides the reset stage's `daysRequired` | user |
| Q4 | Watering a withered crop | Allowed, no effect | user |
| Q5 | Grid size and tillable tiles | `PlotGrid(width, height, isTillable)` constructor params | user |
| Q6 | Module location | `src/app/farming/` + `@farming/*` alias | user |

## Findings (resolved by code inspection)

- Project uses NgModules, `standalone: false`, strict TS, `noPropertyAccessFromIndexSignature` — index-signature access needs bracket notation.
- Test runner: Karma + Jasmine, `karma-coverage` already installed; no coverage threshold configured yet.
- Existing path aliases do not include `@farming`.
- JSON import needs `resolveJsonModule` (not set in `tsconfig.json`).
