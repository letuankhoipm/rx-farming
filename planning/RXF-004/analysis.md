# Analysis — RXF-004 PixiJS Apple Tree Graphics

Source brief: `business/features/RXF-004/requirement.md` (tracker is `none`). Classification: **Complex** (new render sub-module, data-schema extension in `farming/`, `CropRenderer` delegation, `TweenManager` extension).

## Context
- RXF-003 delivered the Pixi v8 renderer in `src/app/render/` (`FarmRenderer`, `CropRenderer`, `TextureProvider`, `PlaceholderTextureFactory`, `TweenManager`, `EffectsRenderer`, dev gallery). `pixi.js` ^8.22.0 is installed and the `@render/*` alias exists.
- The brief was written against a generic layout (`/src/render/...`, `/src/data/...`, `/tests/...`). It maps onto this repo as described in `technical-design.md`.
- No crop in `farming/data/crops.json` uses `regrow` yet; `apple_tree` will be the first.

## Problem
Normal crops render as one 32×32 sprite per stage. A tree needs a tall composite (trunk + canopy + individually placed apples), five visual states, and regrow handling that never shows a harvested mature tree shrinking back to `young`.

## Findings from reading the code (not in the brief)
1. **Harvest event ordering.** `PlantingService.harvest()` emits `CropHarvested` *before* it increments `harvestsDone` and resets/removes the crop (`planting.service.ts:122-137`). The bus is synchronous, so the renderer's handler reconciles against stale state: a regrowing tree still resolves to `fruiting`, and a non-regrow crop is still in the plot. The same latent bug affects `CropRenderer` today (RXF-003's specs call `reconcile` after mutating, so they don't catch it; `FarmCanvasComponent` is not mounted anywhere yet). Harvest visuals for trees cannot work without fixing this. See Q1.
2. **No tween delay.** `TweenManager.start` has no delay parameter, but §8 requires staggered apple animations "via the tween manager (delays), not `setTimeout`". It needs a backwards-compatible `delayMs`.
3. **Depth sort.** The brief says `zIndex = tileY`; the project default is `isometric`, where `projection.depth(x, y) = x + y`. Trees use `projection.depth` like crops.
4. **Mature-without-fruit is only reachable after a harvest.** Domain: the last stage is always harvestable; a regrow cooldown is a lower stage with `harvestsDone > 0`. So resolver rule 2's `mature` branch is effectively unreachable; `mature` shows up through the regrow rule. Keep both per the brief.
5. **JSON typing.** `DEFAULT_CROPS` is typed `RawCropDefinition[]` from a JSON import, where string literals widen to `string`. The raw `visual` type must be loose (`kind: string`, `stageStates: string[]`) and validated at runtime by `CropRegistry`.
6. **Texture collisions.** `PlaceholderTextureFactory._addCrop` would generate a generic 32×32 texture for each apple stage `spriteKey`; tree definitions must skip it.
7. **Brief typo.** `sizeBySate` → implement as `sizeByState` (`TODO(spec)`).
8. **Stale-save edge case (§14.8).** A tree crop whose `visual` was removed from data is indistinguishable from a normal crop, so it renders as a normal crop. Unknown crop ids already warn once and skip (existing behaviour).

## Scope
IN: tree data model + validation, `resolveTreeState`, slot placement helpers, placeholder textures (trees, apples, shadow), `FruitSprite`, `TreeView`, `TreeRenderer`, `CropRenderer` delegation, animations, atlas override, optional seasonal visuals (flag, default off), dev gallery pages, perf/lifecycle checks, `apple_tree` crop data.

OUT: other tree species, physics, wind/lighting, pruning/cutting, inventory UI, sound, fertilizer/pests/weather.

## Complexity
| Factor | Level | Notes |
|---|---|---|
| Technical | High | pooled composites, tween choreography, cancel/complete races |
| Integration points | 4 | `CropRegistry`, `CropRenderer`, `FarmRenderer`, `PlaceholderTextureFactory` |
| Data model change | Yes | optional `visual` on crop definitions (additive) |
| Breaking changes | No | normal crops take the unchanged path |

## Risks
| Risk | P | I | Mitigation |
|---|---|---|---|
| Harvest event order (finding 1) | Certain | High | Q1: emit after mutation + domain spec |
| Cancel/complete races leave half-faded apples | M | M | per-tree tween keys; state-first rendering; rapid-event specs |
| Pool leaks over plant/harvest cycles | M | M | pool-bounded soak spec (1,000 cycles) like RXF-003 |
| 600 apple sprites on phones | L | M | shared textures, no filters, idle cap; manual FPS check (not automatable) |
| Adding `apple_tree` breaks farming specs | L | M | run full suite; specs use `DEFAULT_CROP_DATA` |
| Pixi v8 API misuse | M | L | verify `tint`, `sortableChildren`, `generateTexture` against v8 docs |

## Technical Design
See `technical-design.md`.
