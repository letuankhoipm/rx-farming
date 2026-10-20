# Tasks — RXF-004 Apple Tree Graphics

Gate before `/vl:implement`: cleared. Q1–Q4 resolved at `/vl:clarify` (see `research.md`). Run the headless test command after any change under `src/app/farming/`.

## Phase 1: Setup (data + pure core)
- [x] T001 Add tree visual types, extend `CropDefinition`/`RawCropDefinition` with optional `visual`, export from the farming barrel (files: src/app/farming/model/tree-visual.ts, src/app/farming/model/types.ts, src/app/farming/index.ts)
- [x] T002 Validate `visual` in `CropRegistry`: stageStates length, last = `mature`, slots < maxVisible, unknown kind; specs for each rejection + valid case (files: src/app/farming/logic/crop-registry.ts, src/app/farming/logic/crop-registry.spec.ts)
- [x] T003 [P] Emit `CropHarvested` after the crop mutation (Q1) + spec that the handler sees the post-harvest crop for regrow and non-regrow (files: src/app/farming/logic/planting.service.ts, src/app/farming/logic/planting.service.spec.ts)
- [x] T004 [P] Pure `resolveTreeState` + spec (every state, withered precedence, `harvestsDone > 0` never `young`) (files: src/app/render/util/tree-state.func.ts, src/app/render/util/tree-state.func.spec.ts)
- [x] T005 [P] Pure slot helpers: default slots, seeded selection, jitter + spec (determinism, bounds, N > slots, empty slots) (files: src/app/render/util/fruit-slots.func.ts, src/app/render/util/fruit-slots.func.spec.ts)
- [x] T006 [P] Pure texture-key builders (prefix default, split vs composite, season, fruit) + spec (files: src/app/render/util/tree-texture-key.func.ts, src/app/render/util/tree-texture-key.func.spec.ts)
- [x] T007 [P] Add `delayMs` to `TweenManager.start` + spec (delay holds, complete during delay, disabled) (files: src/app/render/core/tween-manager.ts, src/app/render/core/tween-manager.spec.ts)
- [x] T008 [P] Add `tree` section to `RenderConfig` (§8 keys, shadow alpha) (files: src/app/render/config/render.config.ts)
- [x] T009 Add `apple_tree` to crop data with `visual` (keyPrefix `tree_apple`, 8 default slots, colors, sizes as tile fractions); run farming specs (files: src/app/farming/data/crops.json)

## Phase 2: Core (T2–T6 of the brief)
- [x] T010 `TreeTextureFactory`: trunk/canopy/withered/shadow/apple placeholders; wire into `PlaceholderTextureFactory.createAll` and skip `_addCrop` for tree defs (files: src/app/render/assets/tree-texture-factory.ts, src/app/render/assets/placeholder-texture-factory.ts)
- [x] T011 `FruitSprite` (ripeness, pop-in, pick, fall, sway flag; promises settle on cancel) + spec (files: src/app/render/trees/fruit-sprite.ts, src/app/render/trees/fruit-sprite.spec.ts)
- [x] T012 `TreeView` composition, seeded slot placement, pooled apples, split/composite texture choice + spec (files: src/app/render/trees/tree-view.ts, src/app/render/trees/tree-view.spec.ts)
- [x] T013 `TreeRenderer`: map + `TreeView` pool, upsert/remove/syncAll/clear/destroy, state-first updates, y-sort via projection (files: src/app/render/trees/tree-renderer.ts)
- [x] T014 Delegate tree definitions from `CropRenderer` (tile hand-over between normal and tree paths, counts, idle, clear/destroy) (files: src/app/render/layers/crop-renderer.ts)
- [x] T015 Animations: plant pop, stage pulse/cross-fade, staggered apple pop/pick, optional fall, wither, clear fade, idle sway with `maxIdleAnimatedTrees` cap (Q2) (files: src/app/render/trees/tree-renderer.ts, src/app/render/trees/tree-view.ts)
- [x] T016 Wire idle tick and tree exports (files: src/app/render/core/farm-renderer.ts, src/app/render/index.ts)

## Phase 3: Optional parts
- [x] T017 Atlas-override check: split trunk/canopy and `fruit_*_ripe` frames replace placeholders with no code change; spec using `registerAtlas` (files: src/app/render/trees/tree-view.spec.ts)
- [x] T018 Seasonal visuals behind `enableSeasonalVisuals` (Q4): optional `getSeason`, `DayEnded` → `setSeason`, blossom/tint/bare, tint cross-fade; spec flag-off = no change (files: src/app/render/core/farm-state.ts, src/app/render/core/farm-renderer.ts, src/app/render/trees/tree-renderer.ts, src/app/render/trees/tree-view.ts)
- [x] T019 Dev gallery: size cells to textures; tree states, shadow, apples at 1× and 4× (files: src/app/render/dev/texture-gallery.ts)

## Phase 4: Tests
- [x] T020 `TreeRenderer`/`CropRenderer` specs for edge cases §14 #1–#7, #9, #10, #13 (named `it` per case) incl. real-flow sapling → young → mature → fruiting → harvest → mature → fruiting (files: src/app/render/trees/tree-renderer.spec.ts, src/app/render/layers/crop-renderer.spec.ts)
- [x] T021 Lifecycle specs: pools bounded after 1,000 plant/grow/fruit/harvest/clear cycles (animations on and off), rapid repeated events end in a correct state, `destroy()` releases views, sprites and tweens (files: src/app/render/trees/tree-renderer.spec.ts)
- [x] T022 Confirm coverage gates: render pure helpers ≥ 90%, `farming/**` ≥ 90% (files: karma.conf.js)

## Phase 5: Polish
- [x] T023 Verify no `PlantingService` import / state mutation and no hardcoded `"apple"`, colors, sizes or slots in `src/app/render/trees/**` (files: src/app/render/**)
- [x] T024 Run `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage` and `npm run build`; summarise files, flags, assumptions, `TODO(spec)` items (files: planning/RXF-004/tasks.md)
- [ ] T025 Manual checks (need a browser/device): gallery pages, 100 trees × 6 apples at 60 FPS, resize/zoom drift (#11), hidden tab (#12), y-sort in isometric mode (files: planning/RXF-004/tasks.md)

## Dependencies
- T001 blocks T002, T004–T006, T009–T013. T002 blocks T009 (registry must accept `visual` first).
- T003 is independent but must land before T020's real-flow spec.
- T007 blocks T011, T015. T008 blocks T011–T015.
- T004–T006 block T012, T013. T010 blocks T012 specs that rely on generated keys (specs may use `Texture.WHITE`).
- T011 blocks T012; T012 blocks T013; T013 blocks T014–T016, T020.
- T017–T019 follow T013; T018 needs Q4.
- T022–T025 last.

## Notes
- Brief typo `sizeBySate` is implemented as `sizeByState` (`TODO(spec)`).
- `mature` (no fruit) is only reachable after a harvest in the current domain (see `analysis.md`, finding 4).
- The `TreeRenderer` API follows the existing `CropRenderer.reconcile` style instead of the brief's `upsert(plot, def, opts)` signature. It has no own `syncAll`: `CropRenderer.syncAll` reconciles every tile and delegates.
- Implemented (2026-10-20), 286 specs green (`ng test`, ChromeHeadless, coverage gates pass) and `npm run build` OK. T025 (manual device checks) is **not done**.
- Extra files: `farming/logic/tree-visual-validation.ts`, `render/util/tree-geometry.func.ts` (+ spec), `render/trees/trees-test-kit.ts`, `TextureProvider.hasAtlas`.
- Design deviations: tree data sizes are tile fractions; `canopy.offset` (data) is the brief's `canopyOffset`; the crown (canopy + blossom + fruits) is one container that sways around the canopy base; the stage cross-fade is a fade-in of the new look plus the scale pulse (no ghost of the old texture); `FarmCanvasComponent` still calls `createFarmState(grid, registry)` without a calendar, so the initial season only arrives with the first `DayEnded`.
- `TODO(spec)` items: `sizeBySate` typo in the brief implemented as `sizeByState`; fruit-less `mature` only reachable after a harvest; idle sway is count-capped, no viewport culling (Q2); per-apple idle sway not driven; seeded depth uses `projection.depth`, not `tileY`; winter "bare" hides the canopy (no branch silhouette art); edge case 8 (tree visual removed from data) renders as a normal crop because the two are indistinguishable.
- Domain change (Q1): `PlantingService.harvest()` now emits `CropHarvested` after the plot is updated; this also fixes the latent stale-state bug for `CropRenderer`.
- Not independently reviewed (`doubt-driven` / `/vl:review` not run).
