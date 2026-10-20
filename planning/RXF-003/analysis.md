# Analysis — RXF-003 PixiJS Farm Rendering

- **Source:** `business/features/RXF-003/requirement.md` (tracker = none)
- **Type:** Story · **Classification:** Complex · **Bug verification:** N/A

## Context

RXF-001 delivered a pure-TS planting domain in `src/app/farming/` (`PlotGrid`, `CropRegistry`, `PlantingService`,
`GrowthService`, `SimpleEventBus`, typed `PlantingEvent`s). Nothing renders it: `CroplandComponent` /
`GardenComponent` still hold hardcoded demo state. RXF-003 adds a PixiJS v8 view that reads `PlotGrid` and reacts to
the event bus, with generated placeholder art, optional atlas override, animations, hover, pan/zoom.

Project: Angular `^22.2.3`, NgModule-based (`standalone: false`), strict TS (~6.0), Karma/Jasmine, path aliases in
`tsconfig.json`, not a git repo. `pixi.js` is **not installed**.

## Problem statement

Build a framework-agnostic renderer (`FarmRenderer`) that mounts into any `HTMLElement`, draws grass / soil
(autotiled) / crops, animates domain events, and emits render-level input events — without ever mutating game state
or importing `PlantingService`. Then mount it inside the Angular app.

## Impact

- New: `src/app/render/**` (renderer, pure helpers, assets, dev tools), `src/app/components/farm-canvas/**`
  (Angular host), `src/assets/manifest.json` sample (+ optional atlas).
- Modified: `package.json` (+`pixi.js`), `tsconfig.json` (`@render/*` alias), `karma.conf.js` (coverage gate for
  render pure helpers), one module/layout to mount the host (per Q2).
- Untouched: `src/app/farming/**` (read + events only), `CroplandComponent`, `GardenComponent`.

## Gaps between spec and codebase

| Spec assumption | Reality | Handling |
|---|---|---|
| `/src/render/`, `/tests/render/` | Specs sit next to source; aliases | `src/app/render/` + `@render/*` (Q1) |
| `ReadonlyFarmState.getPlot / getCropDefinition` | `PlotGrid.get()` → `Plot \| undefined`; `CropRegistry.get()` | Adapter `farm-state.ts` |
| Texture key `crop_{id}_{stage}` when `spriteKey` absent | `spriteKey` is required on every stage | Placeholder factory registers under `spriteKey`, generated from `(cropId, stageIndex)` |
| Events carry full visual delta | No un-till event; `CropHarvested` on regrowing crop leaves plot planted at a lower stage | Renderer re-reads plot state per event (`reconcileTile`); `syncAll()` is the safety net |
| Vite + unit tests | Angular CLI + Karma | Pure helpers unit-tested; Pixi objects covered by manual/gallery checks + guarded smoke spec |
| World seed "from config/save" | Save has none | Constant in `RenderConfig` (Q3) |

## Scope

**In:** G1–G10 of the spec: bootstrap/layers, coords, `TextureProvider` + placeholders, grass + decor, soil +
autotile, crops + pooling, `TweenManager` + effects + event wiring, input + camera, atlas, integration + perf.

**Out (per spec):** isometric, lighting/weather/shadows, particles beyond harvest sparkle, characters, UI panels,
sound, multiplayer.

## Risks

| Risk | Prob. | Impact | Mitigation |
|------|-------|--------|------------|
| Pixi v8 API drift (`generateTexture`, `cacheAsTexture`, `Assets`) | Med | Med | Verify each API against v8 docs before use (spec §15.2); isolate behind small wrappers |
| Karma headless Chrome may lack WebGL | Med | Low | Keep logic in pure functions; guard Pixi smoke specs with a capability check |
| Pixi render loop triggers Angular change detection | High | Med | Create the app inside `NgZone.runOutsideAngular` |
| 60 FPS on mid-range phone can't be measured in CI | High | Med | Perf overlay + documented manual stress scene (G10) |
| Sprite leaks / listener leaks on `destroy()` | Med | Med | Bounded pools, leak spec (1,000 cycles), single teardown path |
| Event/state desync (tab hidden, rapid events) | Med | Med | Reconcile from state; `syncAll()` on `visibilitychange` |
| New dependency size | Low | Low | Import from `pixi.js` only the needed classes (tree-shaking) |

## Technical Design

See `technical-design.md`.
