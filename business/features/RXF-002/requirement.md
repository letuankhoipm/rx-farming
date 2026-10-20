# Feature Spec: Seed Selection & Seed Management Panel (Farm Game)

> **Audience:** AI coding agents (GitHub Copilot Agent, Claude). This document is the source of truth for the seed selection feature and the seed list management panel. Follow it literally. Where something is marked `OPEN QUESTION`, do not guess: use the documented default and leave a `// TODO(spec)` comment.
>
> **Depends on:** `planting-feature-spec.md` (Planting System). Reuse its types (`CropDefinition`, `Season`, `ActionResult`, `FailureReason`), its interfaces (`Inventory`, `PlayerStats`, `Calendar`, `EventBus`) and its `PlantingService.plant()` action. Do **not** redefine them.

---

## 1. Purpose & Scope

Two connected features:

1. **Seed Selection (in-world):** the player chooses which seed is currently "equipped" for planting. Tapping/clicking a tilled plot then plants that seed.
2. **Seed Management Panel (UI screen):** a list/grid of all seed types the player owns or has unlocked, with search, filter, sort, detail view, favorites, and quick-equip.

### In scope (MVP)
- A single **active seed** concept and a quick-select bar (hotbar) for fast switching
- Seed management panel with list, detail view, filter, sort, search
- Seed states: owned, locked (level), out-of-season, out-of-stock
- Favorites and pinning seeds to the quick-select bar
- Planting using the active seed, with clear feedback on failure
- Persistence of selection, favorites, and bar layout

### Out of scope (do NOT implement now)
- Buying seeds (shop UI), selling seeds
- Seed crafting / breeding / seed maker machine
- Multi-seed batch planting (planting a whole row at once)
- Seed quality tiers
- Cross-device sync, multiplayer

---

## 2. Glossary

| Term | Meaning |
|---|---|
| **Seed entry** | One row in the panel representing a seed type (maps 1:1 to a `CropDefinition`). |
| **Active seed** | The seed type currently selected for planting. At most one, or none. |
| **Quick-select bar** | A fixed row of slots (default 5) holding shortcuts to seed types. |
| **Favorite** | Player-marked seed type, shown first when sorting by "Favorites". |
| **Unlocked** | `farmingLevel >= requiredFarmingLevel`. |
| **Plantable now** | Unlocked AND in season AND count > 0. |

---

## 3. Design Principles for Implementation

1. **Logic/UI separation:** All state and rules live in a UI-agnostic `SeedSelectionService` and `SeedCatalogService`. UI components only render view models and forward user intents.
2. **View-model driven:** UI consumes `SeedEntryViewModel[]` produced by logic. UI must not compute availability itself.
3. **Data-driven:** Seed types come from `CropDefinition` data. Adding a crop must automatically add a seed entry with **zero** UI code changes.
4. **Event-driven:** Selection and list changes emit events (§10). UI re-renders on events.
5. **Deterministic & testable:** Pure functions for filter/sort/search. Inject `Inventory`, `Calendar`, `PlayerStats`, `EventBus`.
6. **Serializable:** All selection state is plain JSON.
7. **Accessible:** Every interactive element reachable by keyboard/controller; state is never conveyed by color alone (§9.6).

> Language/engine is not fixed. Interfaces use TypeScript-style notation. Translate idiomatically to the project's language/UI framework.

---

## 4. Data Model

### 4.1 Static (derived from existing config)

A seed entry is derived from `CropDefinition`; do not duplicate its data. Optional extra static fields may be added to `CropDefinition` (all optional):

```ts
interface CropDefinitionUiExtras {
  seedDescriptionKey?: string;   // i18n key; fallback to generic description
  seedIconKey?: string;          // presentation reference only
  sortOrder?: number;            // default order in the panel; fallback to id
}
```

### 4.2 Runtime state (persisted)

```ts
interface SeedSelectionState {
  activeSeedCropId: string | null;     // cropId of the equipped seed
  favorites: string[];                 // cropIds; unique
  quickBar: (string | null)[];         // length = quickBarSize; cropId or null per slot
  lastSort: SortMode;                  // remembered panel preferences
  lastFilters: SeedFilters;
  seenCropIds: string[];               // cropIds already shown to the player (for "NEW" badge)
}
```

### 4.3 View model (derived, never persisted)

```ts
type SeedAvailability =
  | "PLANTABLE"        // unlocked, in season, count > 0
  | "OUT_OF_STOCK"     // unlocked, in season, count == 0
  | "OUT_OF_SEASON"    // unlocked, season mismatch
  | "LOCKED";          // level too low

interface SeedEntryViewModel {
  cropId: string;
  displayName: string;
  iconKey: string;
  count: number;                 // seeds in inventory
  availability: SeedAvailability;
  isActive: boolean;
  isFavorite: boolean;
  quickBarSlot: number | null;
  isNew: boolean;                // unlocked but not yet in seenCropIds
  requiredLevel: number;
  seasons: Season[];
  daysToMature: number;          // sum of stage daysRequired (watered days)
  yieldMin: number;
  yieldMax: number;
  isRegrowing: boolean;
  unavailableReason: string | null; // i18n key, e.g. "seed.reason.level", null if plantable
}
```

### 4.4 Filters and sort

```ts
type SortMode = "default" | "name" | "count" | "growthTime" | "favorites" | "level";

interface SeedFilters {
  seasons: Season[];                 // empty = no season filter; entry matches if it shares any season
  availability: SeedAvailability[];  // empty = all
  favoritesOnly: boolean;
  ownedOnly: boolean;                // count > 0
  searchText: string;                // case-insensitive, accent-insensitive substring on displayName
}
```

### 4.5 Invariants (assert in tests)

- `activeSeedCropId` is `null` or references an existing `CropDefinition` that is **unlocked**.
- `favorites` has no duplicates and contains only existing cropIds.
- `quickBar.length === config.quickBarSize`; a cropId appears **at most once** in `quickBar`.
- `count` in view models always equals `Inventory.count(seedItemId)` at the time the model was built.
- Locked seeds can never be active, favorited-to-bar, or planted. (They **may** be favorited; see §6.5.)

---

## 5. Configuration

Single config module/file.

```ts
const SeedSelectionConfig = {
  quickBarSize: 5,
  showLockedSeedsInPanel: true,      // locked seeds appear greyed out with unlock hint
  hideUnseenLockedDetails: false,    // if true, locked seed name shown as "???"
  autoEquipFirstSeed: true,          // equip first plantable seed on first acquisition if none active
  autoSwitchWhenDepleted: true,      // see §6.4
  defaultSort: "default" as SortMode,
};
```

---

## 6. Behavior

### 6.1 Availability computation (pure function)

```
availability(crop, state):
    if farmingLevel < crop.requiredFarmingLevel          -> LOCKED
    if currentSeason not in crop.seasons                 -> OUT_OF_SEASON
    if inventory.count(crop.seedItemId) == 0             -> OUT_OF_STOCK
    else                                                 -> PLANTABLE
```

Precedence is exactly as written (first match wins). `unavailableReason` maps: LOCKED → `seed.reason.level` (with level param), OUT_OF_SEASON → `seed.reason.season`, OUT_OF_STOCK → `seed.reason.stock`.

### 6.2 Selecting a seed

`selectSeed(cropId): ActionResult`

| Rule | Detail |
|---|---|
| Preconditions | `cropId` exists; crop is unlocked. |
| Allowed availabilities | `PLANTABLE`, `OUT_OF_STOCK`, `OUT_OF_SEASON` (selecting is allowed; planting will fail later with a clear reason). |
| Rejected | `LOCKED` → `{ ok:false, reason:"LEVEL_TOO_LOW" }`; unknown → `UNKNOWN_CROP`. |
| Effect | `activeSeedCropId = cropId`. |
| Events | `ActiveSeedChanged { previousCropId, newCropId }` (only if changed). |

Selecting the already-active seed is a no-op that returns `ok:true` and emits nothing.

`clearActiveSeed()` sets `activeSeedCropId = null` and emits `ActiveSeedChanged`.

### 6.3 Planting with the active seed

The in-world plant action is wired as:

```
plantWithActiveSeed(x, y):
    if activeSeedCropId == null -> { ok:false, reason:"NO_ACTIVE_SEED" }
    seedItemId = definitions[activeSeedCropId].seedItemId
    return PlantingService.plant(x, y, seedItemId)
```

- Add `"NO_ACTIVE_SEED"` to `FailureReason` (extend the union from the planting spec).
- All other failures come from `PlantingService.plant()` unchanged (`WRONG_SEASON`, `NO_SEED_IN_INVENTORY`, `TILE_OCCUPIED`, ...).
- On any failure, the UI shows a short toast using the mapped message (§9.5). No state changes on failure.
- On success, the seed count updates, and the quick-select bar/panel refresh via events.

### 6.4 Depletion handling

When planting consumes the last seed of the active type:

- If `autoSwitchWhenDepleted` is true: switch to the next **PLANTABLE** seed using this priority: (1) the next occupied quick-bar slot to the right (wrapping), (2) the first PLANTABLE favorite, (3) the first PLANTABLE seed in default order. If none exist, set `activeSeedCropId = null`.
- If false: keep the active seed (it becomes `OUT_OF_STOCK`).
- Emit `ActiveSeedChanged` with `reason: "depleted"`.

### 6.5 Favorites

`toggleFavorite(cropId): ActionResult<boolean>` (returns new favorite state)

- Allowed for any existing crop, including locked ones (lets players plan ahead).
- Emits `FavoritesChanged { favorites }`.

### 6.6 Quick-select bar

- `assignToQuickBar(cropId, slotIndex)`: requires crop **unlocked** and `0 <= slotIndex < quickBarSize`. If the cropId already sits in another slot, **move** it (the old slot becomes `null`). If the target slot is occupied, **swap** or replace: replace (the previous occupant is simply removed from the bar).
- `removeFromQuickBar(slotIndex)`: sets slot to `null`.
- `selectQuickBarSlot(slotIndex)`: if slot has a cropId, calls `selectSeed(cropId)`; empty slot → `ok:true`, no change.
- Cycling: `cycleQuickBar(direction: 1 | -1)` moves to the next/previous **non-empty** slot, wrapping; no-op if the bar is empty.
- Emits `QuickBarChanged { quickBar }`.
- Default bar layout on a new game: all `null`; if `autoEquipFirstSeed` is true, the first acquired plantable seed is placed in slot 0 and equipped.

### 6.7 Seed list building

`SeedCatalogService.getEntries(filters, sort): SeedEntryViewModel[]`

1. Build one view model per `CropDefinition`.
2. If `showLockedSeedsInPanel` is false, drop `LOCKED` entries.
3. Apply filters (§6.8).
4. Apply sort (§6.9).
5. Return. Must be a pure function of (definitions, inventory, calendar, level, persisted state, filters, sort).

### 6.8 Filtering and search

- All active filter groups combine with **AND**; values inside one group combine with **OR**.
- `searchText`: trim, lowercase, remove diacritics (e.g. "cà rốt" matches "ca rot"). Match as a substring against the localized `displayName`. Empty/whitespace text = no search.
- `ownedOnly`: `count > 0`.
- Result set may be empty → UI shows an empty state (§9.4).

### 6.9 Sorting

All sorts are **stable** with a final tiebreaker of `displayName` ascending, then `cropId`.

| Mode | Order |
|---|---|
| `default` | `sortOrder` asc (missing → after defined), then `cropId` |
| `name` | `displayName` asc (locale-aware collation) |
| `count` | `count` desc |
| `growthTime` | `daysToMature` asc |
| `favorites` | favorites first, then by `default` |
| `level` | `requiredLevel` asc |

Additionally, regardless of sort mode, `LOCKED` entries always appear **after** all unlocked entries.

### 6.10 "NEW" badge

An unlocked seed whose cropId is not in `seenCropIds` has `isNew = true`. When the player opens the detail view of that seed, or closes the panel, add all currently visible new seeds to `seenCropIds` and emit `SeedsMarkedSeen`.

### 6.11 Reacting to game events

The catalog service must refresh (re-emit `SeedCatalogChanged`) when:
- inventory seed counts change (add/remove)
- the season changes (`DayEnded` with `seasonChanged`)
- the farming level changes
- a crop becomes unlocked (also trigger the "NEW" badge)

After a level-up or season change, **revalidate** `activeSeedCropId` and `quickBar`: entries that are no longer unlocked are removed (should not normally happen; be defensive). `OUT_OF_SEASON` seeds stay selected.

---

## 7. UI Specification

Implement with the project's existing UI framework. Keep presentation components dumb.

### 7.1 Quick-select bar (HUD)

- Always visible during farming, anchored bottom-center (or per existing HUD).
- Shows `quickBarSize` slots. Each slot: seed icon, count badge, hotkey label (1–5), and an "active" highlight.
- Slot states: empty, plantable, out-of-stock (dimmed + "0"), out-of-season (dimmed + season icon).
- Interactions: click/tap slot → `selectQuickBarSlot`; keys `1`–`5` → same; mouse wheel / shoulder buttons → `cycleQuickBar`; long-press / right-click → opens the management panel focused on that slot's seed.

### 7.2 Seed management panel

**Layout (desktop):** left = filter/search/sort controls; center = seed list/grid; right = detail view. **Mobile:** list full-screen; detail as a bottom sheet.

**Header controls:**
- Search input (debounce 150 ms)
- Season chips (Spring/Summer/Autumn/Winter), multi-select
- Availability dropdown (All / Plantable / Out of stock / Out of season / Locked)
- Toggles: "Favorites only", "Owned only"
- Sort dropdown (§6.9)
- "Reset filters" button (visible only when any filter is active)

**List row/card content:** icon, name, count, availability badge, favorite star, quick-bar slot indicator, `NEW` badge, current-season marker.

**Row actions:**
- Primary action: **Equip** (calls `selectSeed`); disabled for `LOCKED`. Shows "Equipped" when active.
- Star toggle: favorite.
- "Assign to slot…": choose slot 1–N (disabled for `LOCKED`).

### 7.3 Detail view

Shows: large icon, name, description, count, availability with reason text, required level, usable seasons (current season highlighted), days to mature, yield range, regrow info (if any), and the action buttons from §7.2. For `LOCKED` seeds with `hideUnseenLockedDetails = true`, show name as `???` and only the unlock requirement.

### 7.4 Empty & error states

| Situation | Message key |
|---|---|
| No seeds match filters | `seed.empty.filtered` + "Reset filters" button |
| Player owns no seeds at all (and filters clear) | `seed.empty.none` |
| Catalog failed to load | `seed.error.catalog` + retry |

### 7.5 Feedback messages (planting failures)

Map `FailureReason` → i18n key. Examples: `NO_ACTIVE_SEED` → `seed.toast.noActive`; `WRONG_SEASON` → `seed.toast.wrongSeason`; `NO_SEED_IN_INVENTORY` → `seed.toast.noStock`; `LEVEL_TOO_LOW` → `seed.toast.level`. Toasts last ~2 s, do not stack more than 1 (replace the current).

### 7.6 Accessibility

- Every control focusable; logical tab order; visible focus ring.
- Controller support: D-pad/stick navigates list, A = equip, Y = favorite, bumpers cycle sort.
- Availability conveyed by **icon + text + color**, never color alone.
- Provide accessible names/labels; announce active seed changes via a live region.

---

## 8. Interfaces

Public API of the new services (inject dependencies via constructor).

```ts
interface SeedSelectionService {
  getState(): Readonly<SeedSelectionState>;
  selectSeed(cropId: string): ActionResult;
  clearActiveSeed(): void;
  plantWithActiveSeed(x: number, y: number): ActionResult;
  toggleFavorite(cropId: string): ActionResult<boolean>;
  assignToQuickBar(cropId: string, slotIndex: number): ActionResult;
  removeFromQuickBar(slotIndex: number): ActionResult;
  selectQuickBarSlot(slotIndex: number): ActionResult;
  cycleQuickBar(direction: 1 | -1): void;
  markSeedsSeen(cropIds: string[]): void;
  setPreferences(sort: SortMode, filters: SeedFilters): void;
  serialize(): SeedSelectionSave;
  load(save: SeedSelectionSave): void;
}

interface SeedCatalogService {
  getEntries(filters: SeedFilters, sort: SortMode): SeedEntryViewModel[];
  getEntry(cropId: string): SeedEntryViewModel | null;
}
```

**Dependencies (inject):** `CropRegistry` (planting spec), `Inventory`, `PlayerStats`, `Calendar`, `PlantingService`, `EventBus`, `Localizer` (name collation + i18n, with in-memory fake for tests).

Failure reasons added by this feature: `"NO_ACTIVE_SEED"`, `"INVALID_SLOT"`.

---

## 9. Edge Cases (each requires a test)

1. Select a `LOCKED` seed → `LEVEL_TOO_LOW`, state unchanged.
2. Select an `OUT_OF_SEASON` seed → success; planting then fails with `WRONG_SEASON`; seed not consumed.
3. Select an `OUT_OF_STOCK` seed → success; planting fails with `NO_SEED_IN_INVENTORY`.
4. `plantWithActiveSeed` with no active seed → `NO_ACTIVE_SEED`.
5. Plant the last seed with auto-switch on → switches by priority in §6.4; with none left → `null`.
6. Plant the last seed with auto-switch off → seed stays active, becomes `OUT_OF_STOCK`.
7. Assigning a crop already on the bar to another slot **moves** it (no duplicates).
8. Assigning to an out-of-range slot → `INVALID_SLOT`.
9. Assigning a `LOCKED` crop to the bar → `LEVEL_TOO_LOW`.
10. Cycling an empty quick bar → no-op, no event.
11. Cycling skips empty slots and wraps.
12. Favorite a locked seed → allowed; unfavorite → allowed.
13. Search with diacritics and mixed case matches as specified; whitespace-only search = no filter.
14. Filters combine AND between groups, OR within a group.
15. Sort stability: equal keys keep deterministic order via tiebreakers; `LOCKED` always last.
16. Season change makes the active seed `OUT_OF_SEASON` → it stays active; UI shows the reason.
17. Level-up unlocks a seed → entry flips from `LOCKED` to unlocked and `isNew = true`.
18. Opening a NEW seed's detail marks it seen; reopening shows no badge.
19. Save/load round-trip preserves active seed, favorites, quick bar, preferences, seen set.
20. Loading a save with unknown cropIds → those ids are dropped (and logged); no crash; invariants hold.
21. Loading a save where `activeSeedCropId` is now locked → cleared.
22. Adding a new `CropDefinition` to data → appears in the panel with no code change.

---

## 10. Events

| Event | Payload |
|---|---|
| `ActiveSeedChanged` | `{ previousCropId, newCropId, reason: "user" \| "depleted" \| "revalidated" }` |
| `FavoritesChanged` | `{ favorites: string[] }` |
| `QuickBarChanged` | `{ quickBar: (string\|null)[] }` |
| `SeedCatalogChanged` | `{}` (UI should re-query) |
| `SeedsMarkedSeen` | `{ cropIds: string[] }` |

UI subscribes; services never import UI code.

---

## 11. Persistence

```ts
interface SeedSelectionSave {
  version: number;                  // start at 1
  activeSeedCropId: string | null;
  favorites: string[];
  quickBar: (string | null)[];
  lastSort: SortMode;
  lastFilters: SeedFilters;
  seenCropIds: string[];
}
```

- Save as part of the global save blob; keep a `version` and migration hook.
- On load: drop unknown cropIds, dedupe favorites and bar entries, resize `quickBar` to `quickBarSize` (truncate or pad with `null`), clear invalid active seed, then assert invariants. Never crash on bad data; log a warning.
- Seed **counts** are owned by `Inventory`, not saved here.

---

## 12. Extension Hooks (design for, do not implement)

- **Shop integration:** expose `getEntry(cropId)` so a future shop can show the same view model and a "Buy" action.
- **Seed quality:** keep `count` abstract so a later `(cropId, quality)` key can replace it.
- **Batch planting:** `plantWithActiveSeed` stays single-tile; a future area-planting tool can call it in a loop.
- **New availability states:** `SeedAvailability` is a union; UI must handle unknown values with a generic fallback.
- **Custom sort/filter:** register sort comparators in a map keyed by `SortMode` so adding one does not require editing the core function.

---

## 13. Acceptance Criteria

The feature is **done** when:

- [ ] Player can equip a seed from the panel and from the quick-select bar; planting uses the active seed.
- [ ] Availability states (§6.1) are computed in one pure function and rendered consistently in bar, list, and detail.
- [ ] Filter, search (accent-insensitive), and all sort modes work per §6.8–6.9 and are unit-tested.
- [ ] Favorites, quick-bar assignment, and cycling behave per §6.5–6.6.
- [ ] Depletion auto-switch follows the priority order in §6.4 and is configurable.
- [ ] NEW badges appear and clear per §6.10.
- [ ] State persists and restores safely (§11), including malformed saves.
- [ ] All edge cases in §9 have passing automated tests.
- [ ] Adding a crop in data adds a seed entry with zero code changes.
- [ ] Services contain no UI/engine dependencies; UI contains no availability/filter/sort logic.
- [ ] All user-visible strings use i18n keys; no hardcoded text.
- [ ] Keyboard and controller navigation work; availability is not color-only.
- [ ] Unit test coverage of the services ≥ 90% lines.

---

## 14. Suggested File Structure (adapt to project conventions)

```
/src/farming/seeds/
  config/SeedSelectionConfig.*
  model/ (SeedSelectionState, SeedEntryViewModel, filters, sort types)
  logic/
    SeedAvailability.*          # pure availability function (§6.1)
    SeedFilterSort.*            # pure filter/search/sort (§6.8–6.9)
    SeedCatalogService.*
    SeedSelectionService.*
  persistence/SeedSelectionSave.*
  events/SeedEvents.*
/src/ui/seeds/
  QuickSeedBar.*
  SeedPanel.*
  SeedList.* / SeedListItem.*
  SeedDetail.*
  SeedFilters.*
  SeedToast.*
/tests/farming/seeds/
  availability.test.*
  filterSort.test.*
  selection.test.*
  quickbar.test.*
  persistence.test.*
```

---

## 15. Instructions for the AI Agent

1. **Read first:** Inspect the existing project (language, UI framework, i18n setup, test framework) and the existing planting code before writing anything. Match conventions.
2. **Implement in this order:** (a) config + models, (b) `SeedAvailability` pure function + tests, (c) `SeedFilterSort` pure functions + tests, (d) `SeedCatalogService`, (e) `SeedSelectionService` + `plantWithActiveSeed` wiring + new failure reasons, (f) events, (g) persistence, (h) UI components, (i) integration tests.
3. **Do not duplicate planting data:** derive everything from `CropDefinition`; never copy crop numbers into seed code.
4. **Keep UI dumb:** components render view models and forward intents. No availability, filter, or sort logic in UI code.
5. **No unrequested scope:** no shop, no seed crafting, no batch planting, no quality tiers.
6. **No hardcoded strings or numbers:** use i18n keys and `SeedSelectionConfig`.
7. **Be defensive on load:** repair bad save data; never crash.
8. **When the spec is ambiguous,** choose the simplest behavior consistent with this document, add `// TODO(spec): <question>`, and mention it in your summary.
9. **Finish by reporting:** files created/changed, how to run tests, assumptions, and all `TODO(spec)` items.

---

## 16. Open Questions (defaults applied until answered)

| # | Question | Default used |
|---|---|---|
| 1 | Target UI framework / engine? | Follow existing project; keep logic framework-free |
| 2 | Should locked seeds be visible in the panel? | Yes, greyed out (`showLockedSeedsInPanel = true`) |
| 3 | Should seeds be sold/bought from this panel? | No (shop is separate) |
| 4 | Quick-bar size on mobile? | Same default (5); configurable |
| 5 | Should out-of-season seeds be equippable? | Yes, with a clear warning on planting |
| 6 | Is a separate hotkey needed to open the panel? | Yes, bind to `B` (configurable); long-press on bar slot also opens it |