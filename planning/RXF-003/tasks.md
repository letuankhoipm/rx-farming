# Tasks — RXF-003 PixiJS Farm Rendering

Gate before `/vl:implement`: resolve Q1–Q5 in `research.md` (`/vl:clarify RXF-003`).

## Phase 1: Setup
- [x] T001 Install `pixi.js` ^8 and confirm version/API against v8 docs (files: package.json)
- [x] T002 [P] Add `@render/*` alias (files: tsconfig.json)
- [x] T003 [P] Define `RenderConfig` + defaults incl. `worldSeed`, `animationsEnabled`, `showDryWarning` (files: src/app/render/config/render.config.ts)
- [x] T004 [P] Define `FarmViewEvents`, `ReadonlyFarmState` + adapter over `PlotGrid`/`CropRegistry` (files: src/app/render/core/farm-state.ts)

## Phase 2: Core (G1–G10)
- [x] T005 [P] G2 Implement coords helpers (files: src/app/render/util/coords.func.ts)
- [x] T006 [P] G5 Implement `computeSoilMask` (files: src/app/render/util/autotile.func.ts)
- [x] T007 [P] G4 Implement seeded `hash(seed,x,y)` and generator (files: src/app/render/util/seeded-random.func.ts)
- [x] T008 [P] G6 Implement crop/withered texture-key resolution (files: src/app/render/util/crop-texture-key.func.ts)
- [x] T009 [P] G7 Implement `TweenManager` with easing, cancel/complete, reduced-motion (files: src/app/render/core/tween-manager.ts)
- [x] T010 G3 Implement `PlaceholderTextureFactory` for all texture families (files: src/app/render/assets/placeholder-texture-factory.ts)
- [x] T011 G9 Implement `AtlasLoader` + sample manifest (files: src/app/render/assets/atlas-loader.ts, src/assets/manifest.json)
- [x] T012 G3 Implement `TextureProvider` (atlas → placeholder → magenta, warn once) (files: src/app/render/assets/texture-provider.ts)
- [x] T013 G1 Implement `FarmRenderer` bootstrap: Application init, resize/DPR, layers in spec order (files: src/app/render/core/farm-renderer.ts)
- [x] T014 G4 Implement `GroundRenderer` (cached grass, removable decor) (files: src/app/render/layers/ground-renderer.ts)
- [x] T015 G5 Implement `SoilRenderer` (pooled soil + wet overlay, tile + 4 neighbours) (files: src/app/render/layers/soil-renderer.ts)
- [x] T016 G6 Implement `CropRenderer` (pool, texture selection, idle bob, wither tint, dry warning) (files: src/app/render/layers/crop-renderer.ts)
- [x] T017 G7 Implement `EffectsRenderer` (sparkles, 64 cap) (files: src/app/render/layers/effects-renderer.ts)
- [x] T018 G7 Wire `EventBus` + `reconcileTile` + animations for all §8 events, `syncAll`, `visibilitychange` (files: src/app/render/core/farm-renderer.ts)
- [x] T019 [P] G8 Implement `CameraController` (pan/zoom/clamp/focus/reset, pixel snap) (files: src/app/render/core/camera-controller.ts)
- [x] T020 G8 Implement `InputAdapter` + hover API (files: src/app/render/core/input-adapter.ts, src/app/render/core/farm-renderer.ts)
- [x] T021 [P] G3 Dev texture gallery behind a flag (files: src/app/render/dev/texture-gallery.ts)
- [x] T022 [P] G10 Dev FPS/draw-call overlay behind a flag (files: src/app/render/dev/perf-overlay.ts)
- [x] T023 G10 Public barrel + `destroy()` releasing textures, tickers, listeners (files: src/app/render/index.ts, src/app/render/core/farm-renderer.ts)
- [x] T024 G10 Angular host component + module, outside-zone init, destroy on teardown (files: src/app/components/farm-canvas/farm-canvas.component.ts, src/app/components/farm-canvas/farm-canvas.component.html, src/app/components/farm-canvas/farm-canvas.component.scss, src/app/components/farm-canvas/farm-canvas.module.ts)

## Phase 3: Tests
- [x] T025 [P] Coords specs incl. round-trips, negatives, boundaries, zoom/pan (files: src/app/render/util/coords.func.spec.ts)
- [x] T026 [P] Autotile specs for all 16 masks + out-of-bounds + neighbour-update cases (files: src/app/render/util/autotile.func.spec.ts)
- [x] T027 [P] Seeded random determinism specs (files: src/app/render/util/seeded-random.func.spec.ts)
- [x] T028 [P] Crop key resolution + withered size specs (files: src/app/render/util/crop-texture-key.func.spec.ts)
- [x] T029 [P] `TextureProvider` order + warn-once + missing `spriteKey` specs (files: src/app/render/assets/texture-provider.spec.ts)
- [x] T030 [P] `TweenManager` cancel/complete/reduced-motion specs (files: src/app/render/core/tween-manager.spec.ts)
- [x] T031 Guarded Pixi smoke specs: pool bounded after 1,000 plant/harvest cycles, harvest+plant same frame, missing crop definition, destroy releases listeners (files: src/app/render/layers/crop-renderer.spec.ts, src/app/render/core/farm-renderer.spec.ts)
- [x] T032 Host component spec (files: src/app/components/farm-canvas/farm-canvas.component.spec.ts)
- [x] T033 Enforce ≥90% line coverage for render pure helpers (files: karma.conf.js)

## Phase 4: Polish
- [x] T034 Verify no `PlantingService`/state-mutation imports and no hardcoded crop ids/magic numbers in `src/app/render/**` (files: src/app/render/**)
- [ ] T035 Manual checks: touch pan/pinch, DPR switch, resize mid-animation, hidden tab, 60 FPS stress scene (full grid tilled, ≥300 crops), 5-minute soak (files: planning/RXF-003/tasks.md)
- [x] T036 Run `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage` and `npm run build`; summarise files, flags, assumptions and `TODO(spec)` items (files: planning/RXF-003/tasks.md)

## Dependencies
- T001 blocks T010–T018, T020–T024 (Pixi imports). T002 blocks every `@render/*` import.
- T003, T004 block T010–T024. T005–T008 block their consumers: T005 → T019, T020; T006 → T015; T007 → T010, T014; T008 → T016.
- T010 + T011 block T012. T012 blocks T014–T017. T013 blocks T014–T020 and T018 follows T014–T017.
- T009 blocks T015–T018. T023 follows T013–T022; T024 follows T023.
- T025–T030 each follow their implementation task (T005–T009, T012); T031 follows T016/T018; T033 follows T025–T030.
- T034–T036 last.
- Q1–Q5 (`research.md`) must be answered before T001; Q1 changes every path above.

## Notes
- `src/app/farming/**` is read-only for this ticket; no change there, so the farming coverage gate stays untouched.
- Q1–Q5 resolved at /vl:implement (2026-10-19): `src/app/render/` + `@render/*`; `FarmCanvasComponent` only (not mounted in any screen); install `pixi.js` ^8 (8.22.0); world seed = `RenderConfig.worldSeed`; perf check is manual.
- T035 (manual device checks) is **not done**: touch pan/pinch, DPR switch, resize mid-animation, hidden tab, 60 FPS stress scene, 5-minute soak need a browser/device. Use `?perf` and `?gallery`.
- Extra files: `util/color.func.ts`, `util/decor.func.ts`, `util/object-pool.ts` (+ specs), `layers/render-context.ts`, `layers/layers-test-kit.ts`, `src/app/render/README.md`.
- `TODO(spec)`: perf overlay shows FPS and object count (no public draw-call counter in Pixi v8); pan uses left/middle/right drag past the 5 px threshold; input listens on a stage-wide hit area instead of a world-sized one so drags outside the farm still pan; world seed is not persisted in saves; FarmCanvasComponent is not mounted anywhere yet.
- Verification: 178 specs green (`ng test`, ChromeHeadless, WebGL available so Pixi smoke specs ran); `npm run build` OK; render code is only type-checked through the specs until a module imports `FarmCanvasModule`.
