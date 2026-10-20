# Research — RXF-003

## Unresolved

| # | Question | Proposed default | Owner |
|---|----------|------------------|-------|
| Q1 | Code location: spec says `/src/render/`; project convention is `src/app/<domain>/` with an alias. | `src/app/render/` + `@render/*` alias in `tsconfig.json` | user |
| Q2 | Where does the canvas mount? | New `FarmCanvasComponent` (own NgModule) under `src/app/components/farm-canvas/`; mounted in `GardenComponent`'s view only if the user wants it, otherwise reachable via a dev flag | user |
| Q3 | World seed for grass/decor variation (save format has none). | `RenderConfig.worldSeed` constant; `// TODO(spec)` to persist later | user |
| Q4 | Approve adding the `pixi.js` ^8 dependency. | Yes — required by the spec | user |
| Q5 | How is the 60 FPS mobile target verified? | Perf overlay + documented stress scene run manually in Chrome mobile emulation | user |

## Decisions / facts established

- `pixi.js` is absent from `node_modules` and `package.json` (checked); spec §15.1 requires stating this and
  installing v8 rather than writing v7 code.
- `CropStageDefinition.spriteKey` is required (`model/types.ts`), so spec §7.4's `crop_{id}_{stage}` fallback is only
  reached for atlas/placeholder lookups; placeholders are registered under the stage's `spriteKey`.
- `PlantingEvent` has no un-till event; `CropHarvested` on a regrowing crop leaves `plot.crop` set. The renderer
  reconciles a tile from `PlotGrid` state after every event.
- Pixi APIs to verify against v8 docs before use: `Application.init` options (`resizeTo`, `resolution`,
  `autoDensity`, `roundPixels`), `renderer.generateTexture`, `Container.cacheAsTexture`, `Assets.load` /
  `Spritesheet`, `TextureSource.scaleMode = 'nearest'`, `Ticker`.
- Karma specs cover pure logic; Pixi-dependent specs must skip when WebGL/Canvas is unavailable.
