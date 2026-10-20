# Requirements — RXF-001 Planting System

Source of truth: `business/features/RXF-001/requirement.md` (section numbers `§n` refer to it).

## Functional requirements

| ID | Requirement | Source |
|----|-------------|--------|
| FR-001 | `till(x,y)`: untilled+tillable tile → `tilled`, spend `tillEnergyCost`, emit `TileTilled`; failures OUT_OF_BOUNDS, TILE_NOT_TILLABLE, INSUFFICIENT_ENERGY | §5.1 |
| FR-002 | `plant(x,y,seedItemId)`: validation order bounds → tile state → seed → crop known → level → season → energy; consume 1 seed; create CropInstance at stage 0; emit `CropPlanted` | §5.2 |
| FR-003 | `water(x,y)`: on `planted` or `tilled` plot, once per day; spend energy; emit `PlotWatered`. Watering is unlimited (no can charges, no `NO_WATER`). A withered crop may be watered with no growth effect (Q2, Q4) | §5.3 + clarify |
| FR-004 | `harvest(x,y)`: mature, non-withered crop; roll yield via `Rng.int`; no partial harvest on full inventory; grant XP; emit `CropHarvested` | §5.4 |
| FR-005 | `clearCrop(x,y)`: withered crop → tile `tilled`, no refund, energy cost; NO_CROP if not withered; emit `CropCleared` | §5.5 |
| FR-006 | All actions return `ActionResult<T>`, never throw for expected failures | §5 |
| FR-007 | `endDay()` processes plots row-major (y then x) per §6.2: season-withering, mature wait, watered → progress, dry → counter/wither; then reset `watered`, advance day/season via `Calendar.advanceDay()` (GrowthService then reads the new season and sets `seasonChanged`); emit `CropStageAdvanced`, `CropWithered`, `DayEnded` | §6.2 + Q1 |
| FR-008 | Growth only on watered days; dry days pause (not reset) progress; > `maxWitherDays` consecutive dry days withers; watering resets counter | §6.3 |
| FR-009 | Seasons: `daysPerSeason` default 28; planting only in `crop.seasons`; season change withers out-of-season crops (including mature) | §6.4 |
| FR-010 | Regrowing crops: increment `harvestsDone`; at `maxHarvests` clear plot; else reset to stage `stages.length-2` with `daysInStage = 0`, no new seed; on regrow cycles that stage requires exactly `daysToRegrow` watered days (overrides its `daysRequired`) | §6.6 + Q3 |
| FR-011 | `CropRegistry` loads `crops.json`, validates (≥2 stages, `yield.min ≤ max`, non-empty seasons, no negatives), fails loudly at startup | §16.3 |
| FR-012 | Default crops carrot, potato, tomato, pumpkin, cabbage in `crops.json` | §7 |
| FR-013 | Event bus with the 8 events in §9; logic never imports consumers | §9 |
| FR-014 | Save/load: versioned blob, non-default plots (no watering-can charges, Q2); load validates §4.3 invariants and repairs by clearing the crop; unknown `cropId` → clear + warn | §11 |
| FR-015 | Extension hooks (growth/yield modifier pipelines, optional plot attrs, string-union withering reasons) without implementing features | §12 |
| FR-016 | `PlotGrid(width, height, isTillable(x,y))` takes size and tillable flags via constructor; tests use an all-tillable grid (Q5) | clarify |
| FR-017 | Module lives in `src/app/farming/` with a `@farming/*` alias and `resolveJsonModule` enabled for `crops.json` (Q6) | clarify |

## Non-functional requirements

| ID | Requirement |
|----|-------------|
| NFR-001 | Data-driven: no crop IDs, costs or day counts hardcoded in logic (`PlantingConfig` + data file) |
| NFR-002 | Deterministic: injected `Calendar` and seedable `Rng`; no real time / frame delta |
| NFR-003 | Core logic has no dependency on Angular, rendering or UI |
| NFR-004 | All state JSON-serializable |
| NFR-005 | Unit-test coverage of planting logic ≥ 90% lines |
| NFR-006 | Constructor injection of `Inventory`, `PlayerStats`, `Calendar` (incl. `advanceDay()`), `Rng`, `EventBus` (in-memory impls provided for tests). No `WateringCan` port |

## Success criteria

- SC-001 All actions behave per §5 with listed failure reasons and unchanged state on failure.
- SC-002 Same seed + inputs ⇒ identical `endDay()` outcomes.
- SC-003 Adding a crop requires only a `crops.json` edit.
- SC-004 All 14 edge cases of §13 have passing tests.
- SC-005 Save/load round-trip preserves every field.
- SC-006 Invariants §4.3 asserted in tests.

## Decisions (resolved by /clarify)

- **Q1** `Calendar.advanceDay()` is added; `GrowthService` calls it.
- **Q2** Watering is unlimited: no can charges, no `NO_WATER`, no `wateringCanCapacity`, no charges in saves. This deviates from spec §5.3, §8, §10 and §11.
- **Q3** `daysToRegrow` overrides the reset stage's `daysRequired` on regrow cycles.
- **Q4** Watering a withered crop is allowed with no effect.
- **Q5** Grid size and tillable flags are constructor parameters.
- **Q6** `src/app/farming/` plus `@farming/*` alias.

Spec §17 open questions 1–5 use the defaults stated there.

## Acceptance criteria added

- SC-007 `water()` never fails for lack of water; two waterings in one day still return `ALREADY_WATERED`.
- SC-008 Regrow test: a crop with `daysToRegrow = N` matures after exactly N watered days following harvest.
- SC-009 `endDay()` calls `Calendar.advanceDay()` exactly once and `DayEnded.seasonChanged` reflects the season before vs after.
