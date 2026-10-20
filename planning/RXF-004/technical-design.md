# Technical Design — RXF-004 Apple Tree Graphics

Defaults for `research.md` Q1–Q4 are assumed. Brief §-numbers in parentheses.

## Overview
Add a tree visual path to the existing renderer. Data (`TreeVisualDefinition`) lives on the crop definition; a pure resolver maps `CropInstance` → visual state; a pooled `TreeView` (shadow, trunk, canopy, blossom, fruits) is driven by `TreeRenderer`, which `CropRenderer` delegates to when `definition.visual?.kind === 'tree'`. Normal crops are untouched.

## Architecture
```mermaid
flowchart LR
  Bus[EventBus] --> FR[FarmRenderer._reconcile]
  FR --> CR[CropRenderer.reconcile]
  CR -- visual.kind !== tree --> Sprite[existing sprite path]
  CR -- visual.kind === tree --> TR[TreeRenderer]
  TR --> RES[resolveTreeState pure]
  TR --> TV[TreeView pooled]
  TV --> FS[FruitSprite pooled]
  TV --> SL[fruit-slots.func pure]
  TR --> TW[TweenManager + delayMs]
  TR --> TP[TextureProvider]
  PTF[PlaceholderTextureFactory] --> TTF[TreeTextureFactory] --> TP
  CD[crops.json visual] --> REG[CropRegistry validation] --> FS2[ReadonlyFarmState] --> TR
```

## Mapping brief → repo
| Brief | This repo |
|---|---|
| `/src/render/trees/*` | `src/app/render/trees/` (`tree-renderer.ts`, `tree-view.ts`, `fruit-sprite.ts`) |
| pure helpers | `src/app/render/util/tree-state.func.ts`, `fruit-slots.func.ts`, `tree-texture-key.func.ts` (inside the existing ≥ 90% coverage glob) |
| `TreeTextureFactory` / `generateTreeTextures` | `src/app/render/assets/tree-texture-factory.ts`, called from `PlaceholderTextureFactory.createAll` |
| `/src/data/schema/treeVisual.*` | types in `src/app/farming/model/tree-visual.ts`; validation in `CropRegistry` |
| `/src/data/crops.json` | `src/app/farming/data/crops.json` |
| `RenderConfig.tree` | `src/app/render/config/render.config.ts` |
| tests | `*.spec.ts` beside the source (project convention) |
| `TreeRenderer.upsert/remove` | `reconcile`-style API matching `CropRenderer`: `upsert(x, y, crop, def, hint?)`, `remove(x, y, hint?)`, `setSeason`, `syncAll`, `clear`, `destroy` |

## Design decisions
1. **Data types** (`farming/model/tree-visual.ts`): `TreeVisualDefinition` per §5 with these changes: `sizeByState` (brief typo), sizes expressed as **tile fractions** (px = `round(f × tileSize)`, equals §4 at 32 px), new optional `keyPrefix` (Q3). `RawCropDefinition.visual?` uses loose types (`kind: string`, `stageStates: string[]`) because the JSON import widens literals; `CropRegistry._normalize` validates and narrows. `CropDefinition.visual?: TreeVisualDefinition`.
2. **Validation** in `CropRegistry` collects `problems` like existing checks (`apple_tree: visual.stageStates length …`).
3. **`resolveTreeState`** is pure and takes `Pick`s of `CropInstance`/`CropDefinition`. Order: withered → last stage `fruiting` → `harvestsDone > 0` ⇒ `mature` → `stageStates[stageIndex]` (fallback `young` if missing, can't happen after validation).
4. **Slots** (`fruit-slots.func.ts`): `defaultSlots()` (≥ 8, the brief's example set); `selectSlots(def.fruit, seed, x, y, count)` → seeded Fisher–Yates over indices with `createSeededRandom(hash(seed, x, y))`, take first `min(count, maxVisible, slots.length)`; `jitter(seed, x, y, slotIndex)` = `(hashUnit(seed, x, y, slotIndex+1) − 0.5) × 2 × 0.04`. If `maxVisible > slots.length`, use what exists and warn once (§14.5); empty slots → `defaultSlots()` (§14.6).
5. **Texture keys** (`tree-texture-key.func.ts`): `treeKeyPrefix(def)`, `treeStateKey`, `treeTrunkKey`, `treeCanopyKey`, `treeCanopySeasonKey`, `fruitKey(fruitId, ripeness)`, `shadowKey`. `fruiting` uses `mature` textures. TreeView prefers split trunk/canopy keys when `provider.has(...)`, else the composite key (canopy hidden).
6. **Placeholders** (`TreeTextureFactory`): reuse `PlaceholderTextureFactory._draw` (pass a draw callback in). Generates composites and split parts per state, withered, `tree_shadow`, `fruit_{id}_{ripeness}` + `fruit_{id}_fallen`. `createAll` skips `_addCrop` for tree definitions (avoids key collisions). Seeded detail via `createSeededRandom(hashString(...))`.
7. **`FruitSprite extends Sprite`**: constructed with the `TweenManager` + config; tween keys `fruit:<id>` where `<id>` is a per-instance counter; `playPopIn(delayMs)`, `playPick(delayMs)`, `playFall(groundY, delayMs)` return `Promise<void>` that **settles on completion or cancel** (`reset()` resolves pending). `idleSway` only sets a flag + phase; the swaying itself is applied from the shared `TreeRenderer.updateIdle` (no per-apple tickers).
8. **`TweenManager.start` gains `delayMs = 0`** (6th param, backwards compatible): the tween holds at `easing(0)`'s *initial* state until the delay elapses; `complete(key)` during a delay applies the final state; `enabled = false` applies final state immediately.
9. **`TreeView`**: pooled `Container` with the §7.1 children; owns up to `maxVisible` `FruitSprite`s acquired from the renderer's shared pool. `setState(state, season?, fruitCount?)` sets textures/visibility/tint/apples **state-first** (final visuals), and animations are layered on top by `TreeRenderer` through tween keys `tree:<x>,<y>`, `tree-fade:<x>,<y>`, `tree-tint:<x>,<y>`, `fruit:<x>,<y>:<i>` so a new event can `complete()` them all first.
10. **`TreeRenderer`** mirrors `CropRenderer`: `Map<tileKey, TreeEntry>`, pool of `TreeView`, `_leaving` set for fade-outs, `activeViews` count for specs. Transitions: plant → pop; stage change (state changed) → cross-fade + pulse; →`fruiting` → apples pop in staggered; `fruiting`→`mature` with hint `harvest` → apples pick staggered + (if `enableAppleFall`) fall; →`withered` → tint tween then texture swap, apples drop/fade; remove with `clear` → fade then release. No hint (syncAll) → no animation.
11. **`CropRenderer`** changes only: construct `TreeRenderer` with the same layer/ctx; in `reconcile`, if the definition is a tree → release any normal-crop entry on that tile, `_trees.upsert`, return; otherwise `_trees.remove(x, y)` first (replant with a different crop on the same tile in one frame must not leave an orphan). `activeSprites`, `updateIdle`, `syncAll`, `clear`, `destroy` delegate.
12. **Depth/anchor**: position = `projection.standPoint(x, y)`, `zIndex = projection.depth(x, y)` (brief says `tileY`; project projection rule wins in isometric mode — `TODO(spec)`).
13. **Seasonal** (`enableSeasonalVisuals`, default false): `ReadonlyFarmState.getSeason?()` + `DayEnded.season` → `TreeRenderer.setSeason`; all season code short-circuits when the flag is off. Spring: blossom decals, apples hidden; autumn tint; winter bare/hidden apples; 600 ms tint cross-fade via tween.
14. **Harvest ordering (Q1)**: move `bus.emit(CropHarvested)` in `PlantingService.harvest` to after the crop mutation; add a farming spec asserting the handler sees the post-harvest crop. No other domain change.
15. **`RenderConfig.tree`** per §8 (with `treeStagePulseMs` etc.) plus `maxVisibleDefaultApples`-style values only where the brief names them; shadow alpha, stagger and sway numbers live there, not inline.
16. **Gallery**: extend `createTextureGallery` so cells size to each texture (tall trees fit) and add an apple row at 1× and 4×.

## Files to Create/Modify
| File | Change |
|---|---|
| `src/app/farming/model/tree-visual.ts` | new: `TreeVisualDefinition`, `RawTreeVisualDefinition`, `TreeVisualState`, `Ripeness`, `defaultSlots` data |
| `src/app/farming/model/types.ts` | add `visual?` to `CropDefinition` / `RawCropDefinition` |
| `src/app/farming/logic/crop-registry.ts` (+ spec) | validate `visual` |
| `src/app/farming/logic/planting.service.ts` (+ spec) | emit `CropHarvested` after mutation (Q1) |
| `src/app/farming/data/crops.json` | add `apple_tree` |
| `src/app/farming/index.ts` | export `tree-visual` |
| `src/app/render/util/tree-state.func.ts` (+ spec) | `resolveTreeState` |
| `src/app/render/util/fruit-slots.func.ts` (+ spec) | default slots, seeded select, jitter |
| `src/app/render/util/tree-texture-key.func.ts` (+ spec) | key builders |
| `src/app/render/core/tween-manager.ts` (+ spec) | `delayMs` |
| `src/app/render/config/render.config.ts` | `tree` section |
| `src/app/render/assets/tree-texture-factory.ts` | new |
| `src/app/render/assets/placeholder-texture-factory.ts` | delegate tree defs, skip `_addCrop` |
| `src/app/render/trees/fruit-sprite.ts` (+ spec) | new |
| `src/app/render/trees/tree-view.ts` (+ spec) | new |
| `src/app/render/trees/tree-renderer.ts` (+ spec) | new |
| `src/app/render/layers/crop-renderer.ts` (+ spec) | delegate |
| `src/app/render/core/farm-state.ts`, `farm-renderer.ts` | optional season, `DayEnded` → `setSeason`, tick → tree idle |
| `src/app/render/dev/texture-gallery.ts` | tree + apple pages |
| `src/app/render/index.ts` | exports |
| `karma.conf.js` | only if new pure files need explicit coverage entries (glob already covers `render/util/**`) |

## Testing strategy
- **Pure (Jasmine, no Pixi):** resolver (all states, withered precedence, regrow never `young`, every `stageStates` entry), slots (determinism for same `(seed,x,y)`, different tiles differ, jitter bounds, N > slots, empty slots), keys, registry validation (3 rejection cases + valid), `TweenManager` delay.
- **Pixi smoke (`createLayerKit`, `Texture.WHITE`):** `FruitSprite` ripeness swap; `TreeView` apple counts 0..max and no apple overlaps trunk rect for default slots; `TreeRenderer` / `CropRenderer` for §14 edge cases #1–#7, #9, #10, #13; pool bounded after 1,000 cycles; `destroy()` releases views/sprites/tweens; normal-crop regression via the existing `crop-renderer.spec.ts` unchanged.
- **Domain:** harvest event sees post-mutation state; run full farming suite (≥ 90% coverage).
- **Manual (document in `tasks.md`):** gallery visuals at 1×/4×, 100 trees × 6 apples at 60 FPS, resize/zoom drift (#11), hidden tab (#12), real-flow growth sequence.
- Command: `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage`, then `npm run build`.

## Open questions
`research.md` Q1–Q4.
