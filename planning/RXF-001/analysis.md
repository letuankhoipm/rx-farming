# Analysis — RXF-001 Planting System

- **Source:** `business/features/RXF-001/requirement.md` (Jira has no RXF-001; tracker = none)
- **Type:** Story · **Classification:** Medium · **Bug verification:** N/A

## Context

The farm game core loop is `till → plant → water → harvest`. Today the UI (`CroplandComponent`, `GardenComponent`)
holds hardcoded crop state in components (`listPlant` with `status: 'WATERED'`), with no domain layer, inventory,
calendar, energy, event bus or persistence.

Project: Angular app (package.json `^22.2.3`), NgModule-based with `standalone: false`, strict TS, Karma/Jasmine
(+ karma-coverage), path aliases in `tsconfig.json` (`@core/*`, `@models/*`, ...). Not a git repo.

## Problem statement

Build a framework-agnostic, data-driven, deterministic planting domain (actions, day-rollover growth, events,
persistence) that the UI can later subscribe to, replacing the hardcoded component state.

## Impact

- New code under `src/app/farming/` (pure TS, no Angular imports in core logic).
- `tsconfig.json`: add `@farming/*` alias. `angular.json`: assets/`resolveJsonModule` for `crops.json` if needed.
- Existing `CroplandComponent` / `GardenComponent` **not changed** in this ticket (UI screens out of scope).

## Scope

**In:** till, plant, water, harvest, clearCrop; `endDay()` growth/withering/seasons; regrowing crops; event bus;
crop registry + validation; save/load with version + invariant repair; default crops data; tests for 14 edge cases;
≥90% line coverage of planting logic.

**Out:** fertilizer, pests, weather, greenhouse, irrigation, auto-harvest, multiplayer, crafting, UI/rendering.
Extension hooks (§12) designed only.

## Risks

| Risk | Prob. | Impact | Mitigation |
|------|-------|--------|------------|
| Calendar/Inventory/PlayerStats don't exist | High | Med | Minimal interfaces + in-memory impls (spec §10); `WateringCan` dropped (unlimited watering) |
| Calendar can't be advanced via the specified interface | Resolved | Med | Q1: `advanceDay()` added to `Calendar`, called by `GrowthService` |
| Regrow rule contradicts `daysToRegrow` | Resolved | Med | Q3: `daysToRegrow` overrides the reset stage's `daysRequired` |
| Out-of-season withering vs. harvest ordering | Low | Med | Follow §6.2 order exactly, cover edge cases 8–9 |
| Spec says Angular-agnostic but project is Angular 22 NgModule | Low | Low | Plain TS classes; optional Angular `InjectionToken` wiring later |
| Coverage target ≥90% | Low | Low | Pure functions + injected clock/RNG |

## Technical Design

See `technical-design.md`.
