# Task Spec: PixiJS Graphics for the Apple Tree (Sapling, Mature Tree, Apple Fruit Model)

> **Audience:** AI coding agents (GitHub Copilot Agent, Claude). This document defines implementation tasks for rendering the **apple tree** in the farm game with **PixiJS**. Follow it literally. Where something is marked `OPEN QUESTION`, do not guess: use the documented default and leave a `// TODO(spec)` comment.
>
> **Depends on:**
> - `planting-feature-spec.md` (data model: `Plot`, `CropInstance`, `CropDefinition`, `regrow`, events)
> - `pixijs-farm-graphics-task.md` (renderer architecture: `TextureProvider`, `PlaceholderTextureFactory`, `CropRenderer`, `TweenManager`, `EffectsRenderer`, layers, `RenderConfig`)
>
> Reuse their types, modules, and events. Do **not** redefine them. **The renderer never mutates game state.**

---

## 1. Goal & Scope

Add a **tree-type visual** to the existing crop renderer and use it for the **apple tree**. The apple tree differs from a normal field crop: it is tall, long-lived, produces fruit repeatedly (regrow), and its fruit should be visible as individual **apple models** on the canopy.

### Visual states to deliver

| State ID | Meaning | Visual |
|---|---|---|
| `sapling` | Young tree, just planted / early stages | Small thin trunk, few leaves, supported by a tiny stake (optional) |
| `young` | Growing tree, intermediate stage | Thicker trunk, small round canopy, no fruit |
| `mature` | Fully grown, no fruit currently | Full trunk, large rounded canopy, rich leaves |
| `fruiting` | Mature and carrying harvestable apples | `mature` visual + visible apples on the canopy |
| `withered` | Dead / withered (drought or out-of-season rule) | Bare grey-brown branches, few dry leaves |

### The apple fruit model

A reusable **Apple** display unit that supports:
- **Ripeness variants:** `unripe` (green), `ripening` (yellow-green/orange-red), `ripe` (red)
- **Placement** on fixed canopy **slots** (anchor points)
- **Animations:** grow-in (pop), idle sway, shake-on-hover (optional), pick (harvest) and fall-to-ground (optional)

### In scope
- Placeholder (procedurally generated) textures for every state and apple variant
- `TreeView` composite display object (trunk + canopy + apples)
- Data-driven configuration (apple slots, sizes, colors) with no hardcoding in render logic
- Mapping from `CropInstance` state to tree visual state
- Animations: stage-up growth, apple appear, apple pick, wither
- Optional atlas override by key (same mechanism as the existing renderer)
- Optional seasonal tint/variant (spring blossom, autumn leaves, winter bare) behind a flag

### Out of scope (do NOT implement now)
- Other tree species (design the system to allow it, do not build them)
- Physics simulation for falling apples (use a simple tween)
- Wind shaders, dynamic shadows, lighting
- Tree cutting, grafting, pruning visuals
- Apple items in inventory UI (only the in-world model)
- Sound

---

## 2. Technical Constraints

| Item | Requirement |
|---|---|
| Library | **PixiJS v8** (same version as the project). Verify API usage in the official docs; do not use v7 patterns. |
| Language | Same as the project; TypeScript `strict` if already used. |
| Rendering style | Same as the farm renderer: top-down 3/4 view, `tileSize = 32`, pixel art, `scaleMode = 'nearest'` when `pixelArt` is true. |
| Footprint | **1×1 tile** logical footprint (the plot). The sprite is **taller than a tile** (see §4). |
| Performance | ≥ 60 FPS with ≥ 100 apple trees each carrying ≥ 6 apples (≥ 600 apple sprites) on a mid-range phone. |
| Assets | Must work with **zero external art** (generated placeholders). |

---

## 3. Design Principles

1. **View only.** Reads `CropInstance` + `CropDefinition`; reacts to events. Never calls game services.
2. **Data-driven.** A tree's look (sizes, colors, apple slots) comes from a `TreeVisualDefinition` in data, referenced by the crop definition. No `"apple"` string literals in render logic.
3. **Composition.** `TreeView = trunk sprite + canopy sprite + apple sprites container`. Each part is replaceable by atlas textures independently.
4. **Pure mapping.** `(CropInstance, CropDefinition) → TreeVisualState` is a pure, unit-tested function.
5. **Pool and reuse.** Pool `TreeView` objects and apple sprites; never allocate per frame.
6. **Deterministic variation.** Slight per-tree variation (canopy tint, apple positions jitter) uses a seeded RNG keyed by tile coordinates.
7. **Cosmetic animation.** The final visual state must be correct even if all animations are skipped.

---

## 4. Geometry & Layout

All numbers are at `tileSize = 32`. Derive them from `tileSize` (scale proportionally); do not hardcode pixel values inline: put them in `TreeVisualDefinition` / config.

```
Tree sprite bounding boxes (width × height), anchored bottom-center on the tile bottom edge:

sapling   : 16 × 28   (thin trunk, ~6 leaves)
young     : 28 × 44   (trunk + small canopy)
mature    : 48 × 64   (trunk + large canopy)  ← overflows tile horizontally and upward
withered  : 40 × 52   (bare branches)
apple     : 6 × 6  (unripe)  →  8 × 8 (ripe)
```

- **Anchor:** bottom-center `(0.5, 1.0)` at world position `(x*tileSize + tileSize/2, (y+1)*tileSize)`.
- **Y-sorting:** the whole `TreeView` uses `zIndex = tileY` in the existing `cropLayer` so lower rows draw in front. A tall canopy must visually overlap tiles behind it (higher rows) but not those in front.
- **Pointer hit-testing stays on the tile**, not on the tall sprite. The sprite must have `eventMode = 'none'`.
- **Canopy anchor point:** the canopy is positioned so its center sits above the trunk top. Define `canopyOffset` (relative to trunk top) in data.

---

## 5. Data Definitions

Extend (do not replace) the existing crop data with an **optional** visual descriptor. The existing `CropStageDefinition.spriteKey` keeps working for normal crops.

```ts
interface TreeVisualDefinition {
  kind: "tree";
  // Stage → visual state mapping, by stageIndex (see §6)
  stageStates: ("sapling" | "young" | "mature")[]; // length === definition.stages.length, last = "mature"
  trunk: { width: number; height: number; color: number }; // placeholder generation params
  canopy: {
    sizeBySate: { sapling: Size; young: Size; mature: Size; withered: Size };
    baseColor: number;
    variantColors: number[];     // 2–3 hues for subtle per-tree variation
    shape: "round" | "oval";
  };
  fruit?: {
    fruitId: string;             // e.g. "apple" – used only to build texture keys
    maxVisible: number;          // cap of apples drawn per tree (default 6)
    slots: { x: number; y: number }[]; // anchor points relative to the canopy center, in tile-size units (−1..1)
    ripeness: { unripe: number; ripening: number; ripe: number }; // hex colors for placeholders
  };
  seasonal?: {                   // optional (§10)
    spring?: { tint?: number; blossom?: boolean };
    summer?: { tint?: number };
    autumn?: { tint?: number };
    winter?: { tint?: number; bare?: boolean };
  };
}

interface CropDefinitionVisualExtras {
  visual?: TreeVisualDefinition;   // if absent → render as a normal crop (existing behavior)
}
```

Example `crops.json` entry (illustrative; keep values in data, tune freely):

```json
{
  "id": "apple_tree",
  "displayName": "crop.apple_tree",
  "seedItemId": "apple_sapling",
  "harvestItemId": "apple",
  "seasons": ["spring", "summer", "autumn"],
  "stages": [
    { "name": "sapling", "daysRequired": 3, "spriteKey": "tree_apple_sapling" },
    { "name": "young",   "daysRequired": 5, "spriteKey": "tree_apple_young" },
    { "name": "mature",  "daysRequired": 0, "spriteKey": "tree_apple_mature" }
  ],
  "yield": { "min": 3, "max": 6 },
  "xpOnHarvest": 20,
  "requiredFarmingLevel": 4,
  "regrow": { "daysToRegrow": 4 },
  "maxWitherDays": 5,
  "visual": {
    "kind": "tree",
    "stageStates": ["sapling", "young", "mature"],
    "fruit": { "fruitId": "apple", "maxVisible": 6, "slots": [] }
  }
}
```

> Note: `slots: []` above is shortened. The task requires a real default slot set (§7.2) provided in the data file or generated by a default-slot function when empty.

---

## 6. State Mapping (Game State → Visual State)

Implement as a **pure function**, unit-tested:

```ts
type TreeVisualState = "sapling" | "young" | "mature" | "fruiting" | "withered";

function resolveTreeState(
  crop: Readonly<CropInstance>,
  def: Readonly<CropDefinition>
): TreeVisualState;
```

Rules (first match wins):

1. `crop.withered === true` → `withered`.
2. `stageIndex` is the **last** stage (mature growth reached):
   - If the crop is **harvestable now** (mature and not in a regrow cooldown) → `fruiting`.
   - Else (regrow cooldown, no fruit currently) → `mature`.
3. Otherwise → `def.visual.stageStates[crop.stageIndex]` (`sapling` or `young`).

**Regrow handling** (from the planting spec §6.6): after harvest, a regrowing crop is reset to stage `stages.length - 2`. For the apple tree this would normally render as `young`, which looks wrong (a mature tree shrinking). Therefore:

- If `crop.harvestsDone > 0` and the crop is **not** at the last stage, render `mature` (no fruit), **not** `young`.
- Rule 3 applies only when `crop.harvestsDone === 0`.

Add this rule to the pure function and cover it in tests.

**Fruit count & ripeness while `fruiting`:**
- Number of visible apples = `min(fruit.maxVisible, expectedYieldHint)` where `expectedYieldHint` defaults to `fruit.maxVisible`. (The actual harvested quantity is rolled by game logic; the visual is only indicative.) `OPEN QUESTION` handled by this default.
- All visible apples render as `ripe` when the crop is harvestable.
- During the final growth stage before harvestable (if the design has such a stage), apples may appear as `unripe`/`ripening`; support the three ripeness variants but only the `ripe` look is required to be reachable from default data.

---

## 7. Rendering Specification

### 7.1 TreeView composition

```
TreeView (Container)  ← zIndex = tileY, anchored bottom-center at tile
├── shadow   (Sprite)      flat ellipse under the tree, alpha ~0.25
├── trunk    (Sprite)      per state
├── canopy   (Sprite)      per state (hidden for 'withered' if bare branches are baked into trunk)
├── blossom  (Container)   optional, seasonal (spring)
└── fruits   (Container)   child apple sprites, sortableChildren = true
```

- Layer order inside the tree: shadow → trunk → canopy → blossom → fruits (apples draw in front of leaves).
- `TreeView.setState(state, season?, fruitCount?)` updates textures/visibility **without allocation** beyond pooled sprites.
- `TreeView.destroy()`/`release()` returns sprites to pools; no leaks.

### 7.2 Apple slots

- Apples are placed at **slots** (anchor points relative to the canopy center, in tile-size units). The default slot set must be defined in data/config with ≥ 8 slots, spread across the front/lower half of the canopy so apples are visible, e.g. `(-0.35,-0.05), (0.10,-0.30), (0.30,0.05), (-0.10,0.20), (0.40,-0.20), (-0.30,-0.35), (0.00,0.00), (0.20,0.30)`.
- Per-tree jitter: `±0.04` tile units using a seeded RNG `hash(seed, tileX, tileY, slotIndex)` so positions are stable across reloads.
- Which slots are used for N apples: take the first N slots after a **seeded shuffle** (stable per tree). Keep selection deterministic.
- Apple sprites: anchor center `(0.5, 0.5)`; size from `fruit.ripeness` placeholder or atlas texture.
- Apples that would overlap the trunk area are acceptable only if the slot set is designed so they do not; verify visually in the gallery.

### 7.3 Apple fruit model (reusable)

Implement `AppleSprite` (or generic `FruitSprite` keyed by `fruitId`) with:

```ts
type Ripeness = "unripe" | "ripening" | "ripe";

interface FruitSprite extends Sprite {
  ripeness: Ripeness;
  setRipeness(r: Ripeness): void;   // swaps texture (+ optional color cross-fade)
  playPopIn(): void;                // scale 0 → 1.2 → 1.0
  playPick(): Promise<void>;        // quick lift + fade out, then resolves
  playFall(groundY: number): Promise<void>; // optional: tween down with small bounce
  idleSway(enabled: boolean): void; // optional tiny rotation/scale loop
}
```

- Placeholder apple: filled circle in ripeness color, a darker lower-edge crescent for volume, a small white/light highlight dot top-left, and a tiny brown stem pixel on top. Optionally a tiny green leaf for `ripe`.
- Provide texture keys: `fruit_apple_unripe`, `fruit_apple_ripening`, `fruit_apple_ripe`, plus optional `fruit_apple_fallen` (a ripe apple lying on the ground, slightly flattened).
- Idle sway is driven by the **shared ticker/tween manager**, not one ticker per apple, with a per-apple phase offset; disable automatically when `animationsEnabled = false`, off-screen, or tree count is large (see §11 perf rules).

### 7.4 Texture keys (extend the existing table)

| Key | Meaning |
|---|---|
| `tree_apple_sapling` | Sapling trunk+leaves (single composite or trunk only) |
| `tree_apple_young` | Young tree composite |
| `tree_apple_mature` | Mature tree composite |
| `tree_apple_withered` | Withered tree |
| `tree_apple_trunk_{state}` / `tree_apple_canopy_{state}` | Split-part variants (optional, take priority if present) |
| `tree_apple_canopy_{state}_{season}` | Optional seasonal canopy variants |
| `tree_shadow` | Ground shadow ellipse |
| `tree_blossom_{i}` | Spring blossom decals (optional) |
| `fruit_apple_{ripeness}` | Apple model textures |
| `fx_leaf_{i}` | Falling leaf particle frames (optional effect) |

Resolution order is the same as the existing `TextureProvider`: atlas → generated placeholder → magenta fallback with a single warning per key.

### 7.5 Placeholder generation (required)

Extend `PlaceholderTextureFactory` with `generateTreeTextures(def: TreeVisualDefinition)`:

- **Trunk:** brown rect with slightly darker right edge and 2–3 bark lines; thickness grows by state (sapling thin, mature thick); roots/flare at base for mature.
- **Canopy:** layered overlapping circles/ellipses (3–5 per state) in `baseColor` with lighter highlights top-left and darker shade bottom-right; mature canopy larger and denser; a tiny set of seeded leaf-detail pixels.
- **Sapling:** thin trunk + 4–6 small leaves + optional stake line.
- **Withered:** greyish-brown branches (simple forked lines), 3–5 dry leaf dots, no canopy mass.
- **Shadow:** soft ellipse (single fill with low alpha).
- **Apples:** per §7.3.
- Generate **once at startup**, cache, and register in `TextureProvider`. No per-frame generation. Per-tree color variation is achieved by **tinting** the canopy sprite with one of `variantColors` (seeded), not by generating extra textures.

---

## 8. Animations

Use the existing `TweenManager`. Durations come from `RenderConfig.animation` (add the new keys below).

| Trigger | Animation |
|---|---|
| `CropPlanted` (sapling appears) | Sapling scales 0 → 1.15 → 1.0, easeOutBack, `plantPopMs`; small dirt/leaf puff (optional). |
| `CropStageAdvanced` (sapling→young, young→mature) | Cross-fade to new state texture over ~200 ms while scaling 1.0 → 1.08 → 1.0 (`stagePulseMs`). Tree must **not** jump in size without a transition. |
| Tree becomes `fruiting` | Apples pop in one by one with a stagger of ~60 ms, each `playPopIn()`. |
| Idle (`fruiting`) | Very subtle canopy sway (±1°, ~3 s loop, per-tree phase) and optional apple sway. Never stops because of the number of trees: above `maxSwayedTreesPerFrame` they take turns, a part of them in each frame. |
| `CropHarvested` | Apples are picked one by one (`playPick()` staggered ~50 ms), a short sparkle in `effectsLayer`, tree switches to `mature` (no fruit). With `playFall` enabled, apples fall to the ground and fade instead of lifting. |
| `CropWithered` | Canopy tint tweens toward grey-brown while leaves fade over `witherFadeMs`; swap to `withered` texture at the end; apples (if any) drop and fade. |
| `CropCleared` | Tree fades out 200 ms, then returns to the pool. |
| Season change (optional) | Canopy tint cross-fade over ~600 ms (see §10). |

Rules:
- Animations are cosmetic; `animationsEnabled = false` or `prefers-reduced-motion` produces the **final state instantly**.
- A new event on a tree cancels or completes its running tweens first; never leave sprites half-scaled or half-faded.
- Staggered apple animations are scheduled via the tween manager (delays), not `setTimeout`.
- Max concurrent effect sprites remains 64 (existing rule).

Add to `RenderConfig`:

```ts
tree: {
  treeStagePulseMs: 220,
  appleStaggerMs: 60,
  applePopMs: 160,
  applePickMs: 180,
  appleFallMs: 350,
  idleSwayDegrees: 1,
  idleSwayPeriodMs: 3000,
  maxSwayedTreesPerFrame: 400,
  enableAppleFall: false,
  enableSeasonalVisuals: false,
}
```

---

## 9. Integration with the Existing Renderer

- `CropRenderer` must dispatch by `def.visual?.kind`:
  - `undefined` → existing normal-crop path (unchanged).
  - `"tree"` → new `TreeRenderer` path (create/update a pooled `TreeView`).
- Add `TreeRenderer` as a sibling module; `CropRenderer` delegates to it. Do **not** copy-paste crop logic.
- Event wiring: reuse the same subscriptions (`CropPlanted`, `CropStageAdvanced`, `CropWithered`, `CropHarvested`, `CropCleared`, `DayEnded`). Update only the affected tile's `TreeView`.
- `syncAll()` must rebuild all tree views from state with correct states and **no animations**.
- **Regrow cooldown visuals:** detect "harvestable now" through the state data (stage index + `harvestsDone`) via the pure resolver; do **not** query game services.

```ts
interface TreeRenderer {
  upsert(plot: Readonly<Plot>, def: Readonly<CropDefinition>, opts?: { animate: boolean }): void;
  remove(x: number, y: number, opts?: { animate: boolean }): void;
  setSeason(season: Season): void;     // only used when enableSeasonalVisuals
  syncAll(): void;
  destroy(): void;
}
```

---

## 10. Optional Seasonal Visuals (behind `enableSeasonalVisuals`, default `false`)

If enabled, apply a per-season treatment to `mature`/`fruiting` trees only:

| Season | Treatment |
|---|---|
| Spring | Light pink/white blossom decals on the canopy (few small dots/stars); apples hidden. |
| Summer | Default rich green canopy. |
| Autumn | Canopy tint shifts toward yellow-orange; apples visible (fruit season). |
| Winter | Bare look: canopy mostly hidden, branch silhouette shown; apples hidden. |

Rules: purely cosmetic, tied to `Calendar.currentSeason` read through the state interface, never altering game logic. If disabled, none of this code runs. The apple tree's `seasons` rule in game data (planting restrictions) is unrelated to this visual option.

---

## 11. Performance Rules

- Pool `TreeView` and `FruitSprite` instances; target zero allocations during steady-state play.
- Apples and canopy are **sprites from shared textures** (batchable). Avoid `Graphics` objects at runtime; use `Graphics` only in the placeholder factory.
- Cap visible apples per tree at `fruit.maxVisible` (default 6).
- Idle animations: one shared ticker callback; only animate trees within the camera viewport; move at most `maxSwayedTreesPerFrame` trees per frame and let the others take their turn in the next ones.
- Avoid filters (blur/glow) for the tree or apples.
- Release textures/listeners/tweens in `destroy()`; no growth in memory after 1,000 plant → grow → fruit → harvest → clear cycles.

---

## 12. Implementation Tasks

Complete in order. Each task must include the tests/verification listed.

### Task T1 – Data model & state resolver
- Add `TreeVisualDefinition` types, extend crop data schema with the optional `visual` field, add validation (reject `stageStates` length mismatch, last stage not `mature`, `slots` with fewer entries than `maxVisible` when non-empty).
- Implement the pure `resolveTreeState` including the regrow rule (§6).
- **Done when:** unit tests cover all states, the regrow case (`harvestsDone > 0` never shows `young`), withered precedence, and invalid data rejection.

### Task T2 – Placeholder textures for tree states
- Implement `generateTreeTextures` (trunk, canopy per state, withered, shadow).
- **Done when:** the dev texture gallery shows `sapling`, `young`, `mature`, `withered` and the shadow, correctly sized per §4, with nearest-neighbor scaling.

### Task T3 – Apple fruit model
- Implement placeholder apple textures (3 ripeness + fallen) and `FruitSprite` with `setRipeness`, `playPopIn`, `playPick`, optional `playFall`, optional `idleSway`.
- **Done when:** gallery shows all apple variants at 1× and 4× zoom; unit tests for ripeness swapping; no per-apple tickers exist.

### Task T4 – TreeView composition & slots
- Implement `TreeView` (§7.1), slot placement with seeded jitter and seeded slot selection (§7.2), pooling.
- **Done when:** unit tests confirm deterministic apple positions for the same `(seed, x, y)`; a dev scene renders trees with 0..maxVisible apples; no overlap with the trunk area using the default slots.

### Task T5 – TreeRenderer & CropRenderer integration
- Add `TreeRenderer`, dispatch by `visual.kind`, wire events, implement `syncAll()` without animation.
- **Done when:** planting `apple_tree` through the real game flow shows sapling → young → mature → fruiting; normal crops still render exactly as before (regression check); harvest returns the tree to a fruit-less `mature`.

### Task T6 – Animations
- Implement §8 animations using `TweenManager` including staggered apples, stage transition cross-fade, wither, clear.
- **Done when:** each trigger produces its animation; rapid repeated events never leave a bad state; `animationsEnabled = false` and reduced motion produce identical final visuals instantly.

### Task T7 – Atlas override & seasonal visuals (optional parts)
- Verify atlas keys from §7.4 override placeholders without code changes (including split trunk/canopy variants).
- Implement §10 behind `enableSeasonalVisuals`.
- **Done when:** adding an atlas frame `fruit_apple_ripe` replaces the placeholder with no code change; toggling the seasonal flag changes only visuals; disabling leaves zero seasonal code paths active.

### Task T8 – Performance & lifecycle pass
- Stress test: ≥ 100 trees, ≥ 600 apples, rapid day rollovers and harvests.
- **Done when:** the §2 performance target is met; pool sizes stay bounded; no leaks after the soak cycle in §11; `destroy()` releases everything.

---

## 13. Acceptance Criteria

The apple tree graphics are **done** when:

- [ ] The tree renders in all states: `sapling`, `young`, `mature`, `fruiting`, `withered`, using only generated placeholders.
- [ ] Apples render with ripeness variants, sit on stable seeded canopy slots, and appear/disappear with the right animations.
- [ ] A harvested regrowing tree never visually regresses to `young`; it shows `mature` without fruit until fruiting again.
- [ ] Visual state is derived only from `CropInstance` + `CropDefinition` via the pure resolver; the renderer never mutates state or calls game services.
- [ ] A new tree species can be added with data only (new `visual` descriptor + textures), with no changes to resolver or `TreeView` logic.
- [ ] Atlas frames with the documented keys override placeholders with no code changes.
- [ ] Normal (non-tree) crops are unaffected (no regressions).
- [ ] Animations are cosmetic, cancellable, and respect `animationsEnabled` / reduced-motion.
- [ ] The performance target in §2 is met; no leaks after soak and after `destroy()`.
- [ ] Pure helpers (state resolver, slot selection/jitter, texture key resolution) have unit tests with ≥ 90% line coverage.
- [ ] Missing textures log one warning per key and show a visible fallback, never crash.

---

## 14. Edge Cases (each requires a test or documented manual check)

1. Crop withers while apples are visible → apples drop/fade; final state is `withered` with no apples.
2. Harvest while apples are mid pop-in animation → pop-in tweens cancelled, picks proceed, no orphan sprites.
3. `CropHarvested` then immediate `DayEnded`/`CropStageAdvanced` events → no duplicated or stuck apples.
4. Regrow with `maxHarvests` reached → plot cleared; tree removed cleanly (`CropCleared` path).
5. `maxVisible` larger than the number of defined slots → use available slots only, log a warning once.
6. Empty `slots` array → fall back to the default slot set function.
7. Tree definition missing `fruit` → tree renders without any apple logic and never crashes.
8. Stale save contains a tree crop whose `visual` was removed from data → render as a normal crop or skip with a single warning (document choice; default: skip + warn).
9. Season changes while `enableSeasonalVisuals` is true and a tween is running → previous tween completed/cancelled, final tint correct.
10. Many trees at once (> `maxSwayedTreesPerFrame`, e.g. after planting a whole field) → they take turns, every tree keeps swaying in every weather, static visuals remain correct.
11. Window resize/zoom during animations → no position drift of apples relative to the canopy.
12. Tab hidden while events occur → on return, `syncAll()` (or fast-forward tweens) restores the correct final visuals.
13. Two trees in adjacent rows → correct y-sorting; the front tree overlaps the back tree canopy, not vice versa.
14. Texture key missing from atlas → falls back to placeholder, then magenta fallback.

---

## 15. Suggested File Structure (adapt to project conventions)

```
/src/render/
  trees/
    TreeRenderer.*
    TreeView.*
    FruitSprite.*
    resolveTreeState.*          # pure
    fruitSlots.*                # default slots + seeded selection/jitter (pure)
    TreeTextureFactory.*        # generateTreeTextures, apple placeholders
  config/RenderConfig.*         # add `tree` section (§8)
/src/data/
  crops.json                    # add apple_tree entry
  schema/treeVisual.*           # types + validation
/src/render/dev/
  TextureGallery.*              # extend with tree + apple pages
/tests/render/trees/
  resolveTreeState.test.*
  fruitSlots.test.*
  treeVisualSchema.test.*
  fruitSprite.test.*
```

---

## 16. Instructions for the AI Agent

1. **Read first:** Inspect the project (language, Pixi version, existing `CropRenderer`, `TextureProvider`, `TweenManager`, crop data schema, test framework). Match its conventions. If Pixi is not v8, state it in your summary and propose the upgrade rather than writing v7 code.
2. **Verify Pixi API usage** against the official PixiJS v8 documentation for anything you are not 100% sure about (texture generation, containers, sortable children, tint). Do not invent API names.
3. **Implement T1 → T8 in order.** Write pure helpers and their tests before the code that uses them.
4. **Extend, don't fork.** Reuse `TextureProvider`, `PlaceholderTextureFactory`, `TweenManager`, `EffectsRenderer`. Delegate from `CropRenderer` to `TreeRenderer`; do not duplicate crop logic.
5. **Keep the renderer a view.** No imports of `PlantingService` or anything that mutates state inside `/src/render/`.
6. **Never hardcode** `"apple"`, colors, sizes, or slot positions inside render logic. Everything comes from `TreeVisualDefinition` / `RenderConfig` / data.
7. **Pool and reuse** display objects; no per-frame allocation; clean up tweens, tickers, and listeners in `destroy()`.
8. **No unrequested scope:** no other tree species, physics, lighting, wind shaders, pruning/cutting visuals, or inventory UI.
9. **When the spec is ambiguous,** choose the simplest behavior consistent with this document, add `// TODO(spec): <question>`, and mention it in your summary.
10. **Finish by reporting:** files created/changed, how to run the app/tests, how to open the texture gallery pages for trees and apples, assumptions, and all `TODO(spec)` items.

---

## 17. Open Questions (defaults applied until answered)

| # | Question | Default used |
|---|---|---|
| 1 | Is the tree a multi-tile footprint? | No: 1×1 tile footprint, taller sprite |
| 2 | Visible apple count vs. real harvest quantity? | Indicative only; show `maxVisible` (default 6) when harvestable |
| 3 | Do apples fall to the ground on harvest? | No (`enableAppleFall = false`); picked and faded |
| 4 | Seasonal visuals (blossom, autumn tint, bare winter)? | Off by default (`enableSeasonalVisuals = false`) |
| 5 | Does the sapling need a visible stake? | Optional cosmetic, off by default |
| 6 | Is external art available now? | No; placeholders only, atlas override supported |
| 7 | Withered tree with stale save but no `visual` data? | Skip rendering + one warning |
| 8 | Art style / tile size? | Pixel art, 32 px tiles, top-down 3/4 view (same as the farm renderer) |