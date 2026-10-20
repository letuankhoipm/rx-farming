# Technical Design — RXF-001 Planting System

## Overview

Framework-agnostic TypeScript domain module under `src/app/farming/`. Plain classes with constructor injection;
Angular wiring (tokens/providers) deferred. Defaults for open questions Q1–Q6 are in `research.md`.

## Architecture

```mermaid
flowchart LR
  UI[UI / Angular components] -- subscribe --> Bus[EventBus]
  UI -- calls --> PS[PlantingService]
  PS --> Store[PlotGrid store]
  GS[GrowthService.endDay] --> Store
  PS & GS --> Reg[CropRegistry]
  PS & GS -- emit --> Bus
  PS --> Inv[Inventory]
  PS --> Stats[PlayerStats]
  PS & GS --> Cal[Calendar]
  PS --> Rng[Rng]
  Save[PlantingSave] --> Store
  Reg --> Data[(crops.json)]
```

Key decisions:
- **Single store:** `PlotGrid` owns `Plot[]`; services mutate it, views only read.
- **Actions:** pure validation helpers return the first `FailureReason`; mutation happens only after all checks pass, so failures leave state unchanged.
- **endDay:** row-major loop, one function per branch (season-wither, mature, watered, dry), then reset `watered` and call `Calendar.advanceDay()` once (Q1); `seasonChanged` = season before ≠ after. A regrown crop's reset stage uses `daysToRegrow` as its required days (Q3); store this as an optional `requiredDaysOverride` on `CropInstance` (cleared on stage advance). Growth modifier hook = a `GrowthModifier[]` pipeline defaulting to empty (§12).
- **Yield modifier hook:** `YieldModifier[]` applied after `rng.int`.
- **Events:** typed discriminated union + `SimpleEventBus` (`emit`, `on` returning unsubscribe).
- **Persistence:** `{ version: 1, plots: Plot[] (non-default only) }` (no watering-can state; watering is unlimited, Q2); `load` validates invariants and repairs by clearing the crop with a logged warning/error; `migrate(blob)` hook is identity for v1.
- **Config:** `PlantingConfig` constants (§8); crop values only in `crops.json`.

## Implementation plan — Files to Create/Modify

| File | Action | Purpose |
|------|--------|---------|
| `tsconfig.json` | Modify | add `@farming/*` alias, `resolveJsonModule` |
| `src/app/farming/config/planting.config.ts` | Create | `PlantingConfig` (no `wateringCanCapacity`) |
| `src/app/farming/model/types.ts` | Create | Season, TileState, Plot, CropInstance, CropDefinition, ActionResult, FailureReason |
| `src/app/farming/data/crops.json` | Create | 5 default crops (§7) |
| `src/app/farming/ports/ports.ts` | Create | Inventory, PlayerStats, Calendar (with `advanceDay()`), Rng, EventBus interfaces |
| `src/app/farming/ports/in-memory.ts` | Create | in-memory impls + seedable `SeededRng` |
| `src/app/farming/events/planting-events.ts` | Create | event types + `SimpleEventBus` |
| `src/app/farming/model/plot-grid.ts` | Create | store, bounds, tillable lookup |
| `src/app/farming/logic/crop-registry.ts` | Create | load + validate definitions |
| `src/app/farming/logic/planting.service.ts` | Create | till, plant, water, harvest, clearCrop |
| `src/app/farming/logic/growth.service.ts` | Create | `endDay()` §6.2 |
| `src/app/farming/persistence/planting-save.ts` | Create | serialize / load / repair / migrate |
| `src/app/farming/index.ts` | Create | public barrel |
| `src/app/farming/**/*.spec.ts` | Create | planting, growth, persistence, registry specs |
| `karma.conf.js` | Modify | coverage threshold ≥ 90% lines for `farming/` |

## Testing strategy

- Jasmine specs next to sources (project convention: `*.spec.ts`).
- Fake `Calendar` and `SeededRng`; every edge case of §13 (14) is one named `it`.
- Invariant checker helper (§4.3) called after each mutating test.
- Registry validation: each rejection rule has a failing-data test.
- Determinism test: same seed twice ⇒ deep-equal state/events.

## Open questions

None. Q1–Q6 resolved; see `research.md` → Decisions.
