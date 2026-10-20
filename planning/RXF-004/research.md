# Research — RXF-004

## Unresolved
None. Q1–Q4 were resolved with the user at `/vl:clarify` (2026-10-20); every answer matched the default below.

## Decisions (Q1–Q4)

| # | Question | Decision | Why it matters |
|---|---|---|---|
| Q1 | `PlantingService.harvest()` emits `CropHarvested` *before* mutating the crop, so the renderer reads stale state. Fix by moving the emit after the mutation (domain change + spec), or have the renderer defer harvest reconciles to the next tick? | **Move the emit after the mutation.** The payload only uses locals (`quantity`, `xp`, ids), and it is the root-cause fix that also repairs `CropRenderer`. Touches `src/app/farming/logic/planting.service.ts`; farming specs must stay green. | Without it, harvest visuals never fire for trees (or for regrowing crops today). |
| Q2 | Idle sway "only for trees in the viewport; stop above `maxIdleAnimatedTrees` on screen". `RenderContext` has no viewport info. | **Count-based cap over all tree views** (no viewport culling), `TODO(spec)`. Viewport culling is a follow-up. | Avoids new plumbing between `CameraController` and layers. |
| Q3 | Texture-key prefix: the brief uses `tree_apple_*` but forbids `"apple"` in render logic, and the crop id is `apple_tree`. | **Optional `visual.keyPrefix`**, default `tree_${cropId}`; `apple_tree` data sets `"tree_apple"` so the §7.4 keys match. | Keeps keys data-driven and matches the brief's atlas names. |
| Q4 | Current season for §10 is not in `ReadonlyFarmState`. | **Add optional `getSeason?()` to `ReadonlyFarmState`** (`createFarmState(grid, registry, calendar?)`) and update on `DayEnded.season`. Only used when `enableSeasonalVisuals`. | Seasonal visuals need an initial season at `syncAll`. |

## Resolved by reading the code
- Pixi v8 installed (^8.22.0) — no upgrade needed.
- `@render/*` alias exists; render code lives in `src/app/render/`, not `/src/render/`.
- `TextureProvider` already implements atlas → placeholder → magenta with warn-once; reuse as is.
- `ObjectPool` and `hashUnit`/`createSeededRandom` exist and are reused.

## API to verify against Pixi v8 docs during implementation
`Container.sortableChildren`, `Sprite.tint`, `Renderer.generateTexture({ target, frame, resolution })` (already used by the factory), `texture.source.scaleMode = 'nearest'`, `Container.removeChildren`/`destroy`.
