# Tasks — RXF-001 Planting System

## Phase 1: Setup
- [x] T001 Add `@farming/*` path alias and `resolveJsonModule` (files: tsconfig.json)
- [x] T002 [P] Define model types, `ActionResult`, `FailureReason` (files: src/app/farming/model/types.ts)
- [x] T003 [P] Create `PlantingConfig` constants without `wateringCanCapacity` (files: src/app/farming/config/planting.config.ts)
- [x] T004 [P] Create default crop data (files: src/app/farming/data/crops.json)
- [x] T005 [P] Define port interfaces: Inventory, PlayerStats, Calendar with `advanceDay()`, Rng, EventBus; no WateringCan (files: src/app/farming/ports/ports.ts)

## Phase 2: Core
- [x] T006 Implement in-memory ports + seedable RNG (files: src/app/farming/ports/in-memory.ts)
- [x] T007 [P] Implement typed events + `SimpleEventBus` (files: src/app/farming/events/planting-events.ts)
- [x] T008 [P] Implement `PlotGrid` store with bounds/tillable (files: src/app/farming/model/plot-grid.ts)
- [x] T009 Implement `CropRegistry` with validation (files: src/app/farming/logic/crop-registry.ts)
- [x] T010 Implement `PlantingService` till/plant/water (unlimited, withered allowed)/harvest/clearCrop incl. regrow with `daysToRegrow` override (files: src/app/farming/logic/planting.service.ts)
- [x] T011 Implement `GrowthService.endDay` per §6.2 incl. seasons, `Calendar.advanceDay()` and hooks (files: src/app/farming/logic/growth.service.ts)
- [x] T012 Implement save/load/repair/migrate without can charges (files: src/app/farming/persistence/planting-save.ts)
- [x] T013 Add public barrel (files: src/app/farming/index.ts)

## Phase 3: Tests
- [x] T014 [P] Registry validation specs (files: src/app/farming/logic/crop-registry.spec.ts)
- [x] T015 [P] Planting action specs incl. edge cases 1–5, 10, 14 (files: src/app/farming/logic/planting.service.spec.ts)
- [x] T016 [P] Growth specs incl. edge cases 6–9, 13 and determinism (files: src/app/farming/logic/growth.service.spec.ts)
- [x] T017 [P] Persistence specs incl. edge cases 11–12 (files: src/app/farming/persistence/planting-save.spec.ts)
- [x] T018 Enforce ≥90% line coverage for farming module (files: karma.conf.js) (configured in `check.each.overrides`; all farming folders measure 100% lines)

## Phase 4: Polish
- [x] T019 Verify no Angular/UI imports in `src/app/farming/` and no magic numbers; run `ng test --code-coverage` (files: src/app/farming/**)
- [x] T020 Summarise files, assumptions and `// TODO(spec)` items (files: planning/RXF-001/tasks.md)

## Dependencies
- T001 blocks T002–T013 (alias/JSON import).
- T002, T005 block T006–T012. T009 blocks T010, T011. T010 and T011 block T012.
- T014–T017 each depend on their implementation task (T009, T010, T011, T012); T018 after T014–T017.
- Q1–Q6 resolved by `/clarify` (see `research.md` → Decisions); no open gate.

## Notes
- Extra file added: `src/app/farming/testing/farming-test-kit.ts` (shared fixture for the specs).
- `TODO(spec)`: withered crop on `harvest` returns `NOT_MATURE`; `clearCrop` also returns `INSUFFICIENT_ENERGY`; yield is rolled before the inventory-room check.

