# Technical Design — RXF-003 PixiJS Farm Rendering

Defaults assume the proposed answers to Q1–Q5 in `research.md`.

## Overview

`src/app/render/` is a framework-agnostic view over the RXF-001 domain. Data flows one way:
`PlotGrid + EventBus → FarmRenderer → Pixi display objects`; user input flows out only as render-level
`FarmViewEvents`. An Angular host component mounts it outside the zone.

## Architecture

```mermaid
flowchart LR
  Bus[EventBus] --> FR[FarmRenderer]
  Grid[PlotGrid via FarmState adapter] --> FR
  Reg[CropRegistry] --> Grid
  FR --> GR[GroundRenderer]
  FR --> SR[SoilRenderer]
  FR --> CR[CropRenderer]
  FR --> ER[EffectsRenderer]
  FR --> CC[CameraController]
  FR --> IA[InputAdapter]
  GR & SR & CR & ER --> TP[TextureProvider]
  TP --> AL[AtlasLoader]
  TP --> PF[PlaceholderTextureFactory]
  CR & ER & SR --> TM[TweenManager]
  IA -- tileHover/tileClick --> Ctl[Game input controller]
  Ctl --> PS[PlantingService]
  Ctl -- setHoverTile --> FR
  Host[FarmCanvasComponent] --> FR
```

Rules: nothing under `src/app/render/` imports `PlantingService`/`GrowthService`; it may import types, events and
read-only `PlotGrid`/`CropRegistry` from `@farming/*`.

## Key design decisions

- **Tile reconcile:** every event handler calls `reconcileTile(x, y)` which reads `PlotGrid` and brings soil, wet
  overlay, decor and crop in line (idempotent), then plays the event's animation. This covers the missing un-till
  event and regrow-after-harvest, and makes edge cases 6 and 7 safe. `syncAll()` is `reconcileTile` for every tile.
- **Placeholders keyed by spriteKey:** `PlaceholderTextureFactory` iterates `CropRegistry.all()` and, for each stage,
  generates a texture registered under `stage.spriteKey` (also aliased `crop_{id}_{i}`). Colour = hash(cropId)→HSL,
  size grows with `stageIndex / lastStage`.
- **Withered size rule:** `small` if `stageIndex < lastStage / 2` else `large` (documented in `crop-texture-key.func.ts`).
- **Decor strategy:** decor kept as a `Map<tileKey, Sprite>` outside the cached layer; only grass base is cached
  (`cacheAsTexture`). Simpler than re-baking.
- **Pools:** soil sprite, wet overlay and crop sprites come from small `ObjectPool<T>`; effect sprites capped at 64
  (ring buffer, oldest dropped).
- **Tweens:** one `TweenManager` ticker callback; each tile has at most one active tween per target; a new event
  completes the old tween (sets final values) before starting a new one. `animationsEnabled=false` or
  `prefers-reduced-motion` applies the final value synchronously.
- **Mature idle bob:** one shared ticker callback iterates the set of mature crop sprites.
- **Angular host:** `FarmCanvasComponent` receives `PlotGrid`, `CropRegistry`, `EventBus` (via inputs or an
  `InjectionToken` provided by the consumer), creates the renderer in `NgZone.runOutsideAngular`, destroys it in
  `ngOnDestroy`. No game-state provider is invented in this ticket beyond the tokens.

## Files to Create/Modify

| Path | Action | Purpose |
|------|--------|---------|
| `package.json` | Modify | add `pixi.js` ^8 |
| `tsconfig.json` | Modify | `@render/*` alias |
| `karma.conf.js` | Modify | ≥90% line gate for `src/app/render/util/**` |
| `src/app/render/config/render.config.ts` | Create | `RenderConfig` + defaults |
| `src/app/render/util/coords.func.ts` | Create | tile/world/screen math, bounds |
| `src/app/render/util/autotile.func.ts` | Create | `computeSoilMask` |
| `src/app/render/util/seeded-random.func.ts` | Create | `hash(seed,x,y)`, seeded generator |
| `src/app/render/util/crop-texture-key.func.ts` | Create | stage/withered key resolution |
| `src/app/render/core/farm-state.ts` | Create | `ReadonlyFarmState` + adapter over `PlotGrid`/`CropRegistry` |
| `src/app/render/core/tween-manager.ts` | Create | tweens, easing, reduced-motion |
| `src/app/render/core/camera-controller.ts` | Create | pan/zoom/clamp/focus/reset |
| `src/app/render/core/input-adapter.ts` | Create | pointer → `FarmViewEvents` |
| `src/app/render/core/farm-renderer.ts` | Create | facade, event wiring, `reconcileTile` |
| `src/app/render/assets/texture-provider.ts` | Create | key resolution + warn-once |
| `src/app/render/assets/placeholder-texture-factory.ts` | Create | generated textures |
| `src/app/render/assets/atlas-loader.ts` | Create | manifest + spritesheet registration |
| `src/app/render/layers/ground-renderer.ts` | Create | grass + decor |
| `src/app/render/layers/soil-renderer.ts` | Create | soil, wet overlay, neighbour updates |
| `src/app/render/layers/crop-renderer.ts` | Create | crop sprites, pool, idle bob, wither |
| `src/app/render/layers/effects-renderer.ts` | Create | sparkles/pops, 64 cap |
| `src/app/render/dev/texture-gallery.ts` | Create | dev gallery of all textures |
| `src/app/render/dev/perf-overlay.ts` | Create | FPS/draw-call overlay |
| `src/app/render/index.ts` | Create | public barrel |
| `src/app/components/farm-canvas/farm-canvas.component.{ts,html,scss,spec.ts}` | Create | Angular host |
| `src/app/components/farm-canvas/farm-canvas.module.ts` | Create | NgModule (`standalone: false` pattern) |
| `src/assets/manifest.json` | Create | sample manifest (atlas optional) |
| `src/app/render/**/*.spec.ts` | Create | specs next to sources |

## Testing strategy

- **Pure (Karma, must be green + ≥90% lines):** coords round-trips/negatives/limits, all 16 autotile masks +
  out-of-bounds, seeded hash determinism, crop key resolution incl. withered size, `TextureProvider` order and
  warn-once (with a fake atlas/factory), `TweenManager` (cancel/complete/reduced-motion) with a fake clock.
- **Pixi-dependent:** smoke specs that skip when no WebGL/Canvas; pool-bound spec (1,000 plant/harvest cycles).
- **Manual (documented in tasks):** touch pan/pinch, DPR switch, resize mid-animation, hidden tab, 60 FPS stress scene,
  5-minute soak.
- Run `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage` after any change under
  `src/app/farming/` (this ticket should not touch it).

## Open questions

See `research.md` Q1–Q5.
