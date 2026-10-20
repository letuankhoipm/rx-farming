# Feature Spec: Planting System (Farm Game)

> **Audience:** AI coding agents (GitHub Copilot Agent, Claude). This document is the source of truth for the planting feature. Follow it literally. Where something is marked `OPEN QUESTION`, do not guess: pick the documented default and leave a `// TODO(spec)` comment.

---

## 1. Purpose & Scope

The planting system lets the player turn farmland into crops: **till soil → plant seed → care for plant → harvest**. It is the core gameplay loop of the farm game.

### In scope (MVP)

- Tilling soil tiles
- Planting seeds on tilled tiles
- Crop growth over in-game time with discrete stages
- Watering (required for growth)
- Harvesting mature crops (yield items + XP)
- Withering when neglected
- Seasonal restrictions
- Save/load of all planting state

### Out of scope (do NOT implement now)

- Fertilizer, pests, weather effects (design hooks only, see §12)
- Greenhouse, irrigation machines, auto-harvest
- Multiplayer sync
- Animal feed crops, crafting/processing of harvested items

---

## 2. Glossary

| Term                | Meaning                                                                 |
| ------------------- | ----------------------------------------------------------------------- |
| **Tile**            | One cell of the farm grid. Has a `TileState`.                           |
| **Plot**            | A tile that has been tilled and can hold a crop.                        |
| **Seed**            | Inventory item that creates a crop when planted.                        |
| **Crop**            | A planted instance growing on a plot.                                   |
| **Crop definition** | Static, data-driven config for a crop type.                             |
| **Stage**           | Discrete growth step of a crop (e.g. seed → sprout → growing → mature). |
| **Game day**        | One in-game day. Growth advances once per day rollover.                 |
| **Watered**         | Boolean flag on a plot, reset each day rollover.                        |

---

## 3. Design Principles for Implementation

1. **Data-driven:** All crop values come from config/data files, never hardcoded in logic.
2. **Separation of concerns:** Pure game logic (no rendering, no engine APIs) is separate from presentation/UI.
3. **Deterministic & testable:** Logic must be unit-testable with an injected clock and injected RNG.
4. **Single source of truth:** Crop state lives in one store; views only read from it.
5. **Event-driven:** Logic emits events (§9); UI, audio, and quests subscribe. Logic never calls UI directly.
6. **Serializable:** All state must be plain data (JSON-serializable).

> Language/engine is not fixed. Interfaces below use TypeScript-style notation for clarity. Translate idiomatically to the project's language.

---

## 4. Data Model

### 4.1 Crop Definition (static config)

```ts
type Season = "spring" | "summer" | "autumn" | "winter";

interface CropDefinition {
  id: string; // unique, snake_case, e.g. "tomato"
  displayName: string; // i18n key preferred
  seedItemId: string; // inventory item consumed when planting
  harvestItemId: string; // inventory item produced
  seasons: Season[]; // seasons in which it can be PLANTED and grow
  stages: CropStageDefinition[]; // ordered, length >= 2, last stage = mature
  yield: { min: number; max: number }; // harvest quantity, inclusive
  xpOnHarvest: number; // farming XP granted per harvest
  requiredFarmingLevel: number; // unlock level, default 1
  regrow?: { daysToRegrow: number; maxHarvests?: number }; // optional; see §6.6
  maxWitherDays: number; // consecutive unwatered days before withering
}

interface CropStageDefinition {
  name: string; // "seed" | "sprout" | "growing" | "mature" (free-form allowed)
  daysRequired: number; // watered days needed in THIS stage before advancing; last stage = 0
  spriteKey: string; // presentation reference only
}
```

### 4.2 Runtime State

```ts
type TileState = "untilled" | "tilled" | "planted";

interface Plot {
  x: number;
  y: number;
  state: TileState;
  watered: boolean; // reset to false at day rollover
  crop: CropInstance | null; // non-null iff state === "planted"
}

interface CropInstance {
  cropId: string; // references CropDefinition.id
  stageIndex: number; // index into definition.stages
  daysInStage: number; // watered days accumulated in current stage
  consecutiveDryDays: number; // unwatered days in a row
  withered: boolean;
  plantedOnDay: number; // absolute game day, for debugging/stats
  harvestsDone: number; // for regrowing crops
}
```

### 4.3 Invariants (must always hold; assert in tests)

- `plot.state === "planted"` ⇔ `plot.crop !== null`.
- `0 <= crop.stageIndex < definition.stages.length`.
- A withered crop never advances stage.
- A mature crop (last stage) has `daysInStage` frozen (no further growth).
- `watered` is never `true` on an `untilled` plot.

---

## 5. Player Actions

Each action is a function returning a **Result** (never throw for expected failures).

```ts
type ActionResult<T = void> = { ok: true; value: T } | { ok: false; reason: FailureReason };

type FailureReason = "OUT_OF_BOUNDS" | "TILE_NOT_TILLABLE" | "TILE_NOT_TILLED" | "TILE_OCCUPIED" | "NO_CROP" | "NOT_MATURE" | "ALREADY_WATERED" | "WRONG_SEASON" | "LEVEL_TOO_LOW" | "NO_SEED_IN_INVENTORY" | "INVENTORY_FULL" | "INSUFFICIENT_ENERGY" | "UNKNOWN_CROP";
```

### 5.1 Till

`till(x, y)`

| Item          | Rule                                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| Preconditions | In bounds; tile is `untilled` AND flagged tillable (not rock, water, building). Player has enough energy. |
| Effects       | Tile → `tilled`. Deduct energy cost (default **2**).                                                      |
| Events        | `TileTilled`                                                                                              |
| Failures      | `OUT_OF_BOUNDS`, `TILE_NOT_TILLABLE`, `INSUFFICIENT_ENERGY`                                               |

### 5.2 Plant

`plant(x, y, seedItemId)`

| Item          | Rule                                                                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preconditions | Tile is `tilled` with no crop. Inventory has ≥1 of `seedItemId`. Seed maps to a known crop. Current season ∈ `crop.seasons`. Player level ≥ `requiredFarmingLevel`.          |
| Effects       | Consume 1 seed. Create `CropInstance` at `stageIndex = 0`, `daysInStage = 0`, `consecutiveDryDays = 0`, `withered = false`. Tile → `planted`. Deduct energy (default **1**). |
| Events        | `CropPlanted`                                                                                                                                                                |
| Failures      | `TILE_NOT_TILLED`, `TILE_OCCUPIED`, `NO_SEED_IN_INVENTORY`, `UNKNOWN_CROP`, `WRONG_SEASON`, `LEVEL_TOO_LOW`, `INSUFFICIENT_ENERGY`                                           |

Order of validation (first failure wins): bounds → tile state → seed in inventory → crop known → level → season → energy.

### 5.3 Water

`water(x, y)`

| Item          | Rule                                                                                                                 |
| ------------- | -------------------------------------------------------------------------------------------------------------------- |
| Preconditions | Tile is `planted` (or `tilled`; see note). Not already watered today. Watering can has ≥1 charge. Energy sufficient. |
| Effects       | `plot.watered = true`. Consume 1 watering-can charge. Deduct energy (default **1**).                                 |
| Events        | `PlotWatered`                                                                                                        |
| Failures      | `TILE_NOT_TILLED`, `ALREADY_WATERED`, `INSUFFICIENT_ENERGY`                                                          |

Note: Watering an empty `tilled` plot is allowed (cosmetic, resets at rollover). Rain (future) will set `watered = true` for all plots.

### 5.4 Harvest

`harvest(x, y)`

| Item          | Rule                                                                                                                                                                                                       |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preconditions | Tile is `planted`. Crop is at the last stage. Crop is not withered. Inventory has room for the yield.                                                                                                      |
| Effects       | Roll `quantity = rng.int(yield.min, yield.max)`. Add `quantity` of `harvestItemId` to inventory. Grant `xpOnHarvest` farming XP. If non-regrowing: tile → `tilled`, `crop = null`. If regrowing: see §6.6. |
| Events        | `CropHarvested { quantity, xp }`                                                                                                                                                                           |
| Failures      | `NO_CROP`, `NOT_MATURE`, `INVENTORY_FULL`                                                                                                                                                                  |

Inventory-full behavior: do **not** partially harvest. Fail with `INVENTORY_FULL` and change nothing.

### 5.5 Clear Withered Crop

`clearCrop(x, y)`

| Item          | Rule                                                                                 |
| ------------- | ------------------------------------------------------------------------------------ |
| Preconditions | Tile is `planted` and `crop.withered === true`.                                      |
| Effects       | Remove crop. Tile → `tilled`. No refund. Energy cost default **1**.                  |
| Events        | `CropCleared`                                                                        |
| Failures      | `NO_CROP`, and `NOT_MATURE` is not used here; use `NO_CROP` if crop is not withered. |

---

## 6. Growth Rules

### 6.1 Time model

Growth is **day-based**. Time is advanced by exactly one call: `endDay()` (triggered by sleeping or midnight rollover). Growth logic MUST NOT depend on real-time or frame delta.

### 6.2 Day rollover algorithm

On `endDay()`, process every plot in a deterministic order (row-major: `y` then `x`). For each plot with a crop:

```
for each plot with crop:
    def = definitions[crop.cropId]

    if crop.withered:
        continue                          # withered crops never change

    if season_just_changed AND newSeason not in def.seasons:
        crop.withered = true              # out-of-season death
        emit CropWithered(reason="season")
        continue

    if is_last_stage(crop):
        continue                          # mature crops wait for harvest

    if plot.watered:
        crop.consecutiveDryDays = 0
        crop.daysInStage += 1
        if crop.daysInStage >= def.stages[crop.stageIndex].daysRequired:
            crop.stageIndex += 1
            crop.daysInStage = 0
            emit CropStageAdvanced(newStage=crop.stageIndex)
    else:
        crop.consecutiveDryDays += 1
        if crop.consecutiveDryDays > def.maxWitherDays:
            crop.withered = true
            emit CropWithered(reason="drought")

after loop:
    for every plot: plot.watered = false
    advance game day counter (and season if applicable)
```

### 6.3 Key behaviors

- Growth only progresses on **watered** days. Unwatered days pause growth (they do not reset progress).
- Consecutive dry days beyond `maxWitherDays` kill the crop. Default `maxWitherDays = 3`.
- A single watered day resets `consecutiveDryDays` to 0.
- Mature crops do not wither from dryness (they simply wait), but DO wither on out-of-season rollover.

### 6.4 Seasons

- Season length default: **28 days** (config value).
- A crop can only be planted if the current season ∈ `crop.seasons`.
- When the season changes, crops whose `seasons` do not include the new season wither (§6.2).

### 6.5 Stage visuals

Presentation maps `(cropId, stageIndex, withered)` → sprite. Logic never references sprites except via `spriteKey` strings passed through.

### 6.6 Regrowing crops (optional per crop)

If `def.regrow` is defined, on harvest:

- Increment `harvestsDone`.
- If `maxHarvests` is set and reached → treat as non-regrowing (clear plot).
- Otherwise reset to stage `stages.length - 2` with `daysInStage = 0`, so it takes `daysToRegrow` watered days to mature again. Do not consume a new seed.

---

## 7. Default Content (seed data for MVP)

Provide these as a JSON/data file, not code.

| id        | Seasons        | Stage days (seed / sprout / growing → mature) | Yield | XP  | Level |
| --------- | -------------- | --------------------------------------------- | ----- | --- | ----- |
| `carrot`  | spring         | 1 / 1 / 2 → mature                            | 1–2   | 5   | 1     |
| `potato`  | spring, autumn | 1 / 2 / 2 → mature                            | 1–3   | 6   | 1     |
| `tomato`  | summer         | 1 / 2 / 3 → mature                            | 2–4   | 9   | 2     |
| `pumpkin` | autumn         | 2 / 3 / 3 → mature                            | 1–1   | 15  | 3     |
| `cabbage` | spring, autumn | 1 / 2 / 3 → mature                            | 1–2   | 8   | 2     |

Balance values are placeholders. Keep them in the data file so designers can tune without code changes.

---

## 8. Configuration Constants

Place in a single config module/file.

```ts
const PlantingConfig = {
  tillEnergyCost: 2,
  plantEnergyCost: 1,
  waterEnergyCost: 1,
  clearEnergyCost: 1,
  daysPerSeason: 28,
  defaultMaxWitherDays: 3,
  wateringCanCapacity: 20,
};
```

---

## 9. Events

Use a simple publish/subscribe event bus. Events are plain data.

| Event               | Payload                                           |
| ------------------- | ------------------------------------------------- |
| `TileTilled`        | `{ x, y }`                                        |
| `CropPlanted`       | `{ x, y, cropId }`                                |
| `PlotWatered`       | `{ x, y }`                                        |
| `CropStageAdvanced` | `{ x, y, cropId, newStageIndex }`                 |
| `CropWithered`      | `{ x, y, cropId, reason: "drought" \| "season" }` |
| `CropHarvested`     | `{ x, y, cropId, itemId, quantity, xp }`          |
| `CropCleared`       | `{ x, y, cropId }`                                |
| `DayEnded`          | `{ day, season, seasonChanged }`                  |

Consumers (UI, sound, quests, achievements, tutorials) must subscribe; the planting logic must not import them.

---

## 10. Interfaces to Other Systems

The planting system depends on these through **interfaces** (inject them; do not import concrete implementations):

| Dependency    | Needed capability                                                           |
| ------------- | --------------------------------------------------------------------------- |
| `Inventory`   | `count(itemId)`, `remove(itemId, n)`, `canAdd(itemId, n)`, `add(itemId, n)` |
| `PlayerStats` | `energy`, `spendEnergy(n)`, `farmingLevel`, `addFarmingXp(n)`               |
| `Calendar`    | `currentDay`, `currentSeason`                                               |
| `Rng`         | `int(minInclusive, maxInclusive)` (seedable for tests)                      |
| `EventBus`    | `emit(event)`, `on(eventName, handler)`                                     |
| `WateringCan` | `charges`, `consume(n)`                                                     |

If an interface does not exist yet in the project, create a minimal one plus an in-memory implementation for tests. Do not build the full system.

---

## 11. Persistence

- Save: serialize all `Plot` objects (only non-default plots may be stored for compactness) plus watering-can charges.
- Load: reconstruct state and validate invariants (§4.3). On invalid data, log an error and repair by clearing the offending crop rather than crashing.
- Include a `version: number` field in the save blob; keep a migration hook (no migrations needed for v1).
- Crop definitions are **not** saved; they are loaded from config. If a saved `cropId` no longer exists, clear that crop and log a warning.

---

## 12. Extension Hooks (design for, do not implement)

Structure code so these can be added later **without rewriting core logic**:

- **Growth modifiers:** a pipeline step between "is watered" and "advance" (fertilizer: bonus days; weather: auto-water).
- **Yield modifiers:** a step after rolling quantity (quality tiers, skill bonuses).
- **Plot attributes:** allow adding fields such as `fertility` to `Plot` without breaking saves (optional fields with defaults).
- **Extra withering reasons:** `reason` is a string union; add values without changing consumers' structure.

---

## 13. Edge Cases (each requires a test)

1. Planting on a tile that already has a crop → `TILE_OCCUPIED`, seed not consumed.
2. Planting with energy 0 → `INSUFFICIENT_ENERGY`, seed not consumed.
3. Watering the same plot twice in a day → second call `ALREADY_WATERED`, no charge spent.
4. Harvesting immature crop → `NOT_MATURE`, state unchanged.
5. Harvesting with full inventory → `INVENTORY_FULL`, state unchanged.
6. Crop watered 0 days for `maxWitherDays + 1` consecutive days → withers on that rollover.
7. Crop watered on day 3 of drought → dry counter resets, does not wither.
8. Season changes while an out-of-season crop is mid-growth → withers.
9. Season changes while a mature out-of-season crop is unharvested → withers.
10. Regrowing crop harvested `maxHarvests` times → plot becomes `tilled`.
11. Save/load round-trip preserves every field exactly.
12. Loading a save with an unknown `cropId` → crop cleared, no crash.
13. `endDay()` called with no crops → only resets `watered` flags and advances calendar.
14. Out-of-bounds coordinates (negative, ≥ grid size) → `OUT_OF_BOUNDS`.

---

## 14. Acceptance Criteria

The feature is **done** when:

- [ ] All five actions (till, plant, water, harvest, clear) work per §5 and return `ActionResult`.
- [ ] `endDay()` implements §6.2 exactly and is deterministic given the same RNG seed and inputs.
- [ ] All crop data lives in data files; adding a new crop requires **zero** code changes.
- [ ] All events in §9 are emitted at the correct times.
- [ ] Save/load round-trips pass (§11).
- [ ] All edge cases in §13 have passing automated tests.
- [ ] Core logic has no dependency on rendering/engine/UI code.
- [ ] Unit test coverage of the planting logic ≥ 90% lines.
- [ ] No magic numbers; costs and durations come from config or data.

---

## 15. Suggested File Structure (adapt to project conventions)

```
/src/farming/
  config/PlantingConfig.*
  data/crops.json
  model/ (Plot, CropInstance, CropDefinition, types)
  logic/
    PlantingService.*        # till, plant, water, harvest, clearCrop
    GrowthService.*          # endDay processing (§6.2)
    CropRegistry.*           # loads/validates crop definitions
  persistence/PlantingSave.*
  events/PlantingEvents.*
/tests/farming/
  planting.test.*
  growth.test.*
  persistence.test.*
```

---

## 16. Instructions for the AI Agent

1. **Read first:** Inspect the existing project (language, engine, folder layout, test framework, existing Inventory/Calendar code) before writing anything. Match its conventions.
2. **Implement in this order:** (a) models + config + data, (b) `CropRegistry` with validation, (c) `PlantingService` actions, (d) `GrowthService.endDay`, (e) events, (f) persistence, (g) tests alongside each step.
3. **Validate crop data on load:** reject definitions with fewer than 2 stages, `yield.min > yield.max`, empty `seasons`, or negative numbers. Fail loudly at startup.
4. **No unrequested scope:** do not add fertilizer, weather, pests, UI screens, or rendering. Add extension hooks only as described in §12.
5. **Do not hardcode** crop IDs, costs, or day counts inside logic.
6. **Prefer small, pure functions** and constructor injection of dependencies (§10).
7. **When the spec is ambiguous,** choose the simplest behavior consistent with this document, add a `// TODO(spec): <question>` comment, and mention it in your summary.
8. **Finish by reporting:** files created/changed, how to run tests, any assumptions, and any `TODO(spec)` items.

---

## 17. Open Questions (defaults applied until answered)

| #   | Question                                                    | Default used                                       |
| --- | ----------------------------------------------------------- | -------------------------------------------------- |
| 1   | Target platform/engine and language?                        | Language-agnostic; follow existing project         |
| 2   | Should rain auto-water plots?                               | Not in MVP; hook only                              |
| 3   | Is energy consumption desired for all actions?              | Yes, values in config; set to 0 to disable         |
| 4   | Should tilled-but-empty plots revert to untilled over time? | No                                                 |
| 5   | Is the farm grid fixed-size or expandable?                  | Treat size as a parameter; bounds-check against it |
