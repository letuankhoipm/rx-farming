# Task Spec: PixiJS Graphics for Grass Field, Soil Plots & Crops (Farm Game)

> **Audience:** AI coding agents (GitHub Copilot Agent, Claude). This document defines a set of implementation tasks for the **rendering layer** of the farm game. Follow it literally. Where something is marked `OPEN QUESTION`, do not guess: use the documented default and leave a `// TODO(spec)` comment.
>
> **Depends on:** `planting-feature-spec.md` (data model, events) and `seed-selection-and-management-spec.md`. Reuse their types (`Plot`, `TileState`, `CropInstance`, `CropDefinition`, `CropStageDefinition.spriteKey`) and their events (`TileTilled`, `CropPlanted`, `PlotWatered`, `CropStageAdvanced`, `CropWithered`, `CropHarvested`, `CropCleared`, `DayEnded`). Do **not** redefine them. **The renderer never mutates game state.**

---

## 1. Goal & Scope

Render the farm in 2D with **PixiJS**:

1. **Grass field** – the background terrain of the farm.
2. **Soil plots** – untilled, tilled, and watered states for each grid tile.
3. **Crops** – one visual per crop type per growth stage, plus withered and mature states, with small feedback animations.

### In scope (MVP)
- Application bootstrap, responsive canvas, layered scene graph
- Grid-based top-down (orthogonal) tile rendering
- Procedurally generated **placeholder textures** so the game looks decent with zero external art
- Optional **texture atlas** loading that overrides placeholders by key
- Pointer → tile hit-testing and hover highlight
- Reactive rendering driven by game events
- Basic animations (plant pop-in, stage-up pulse, harvest pop-out, wither tint)
- Camera pan/zoom (simple)

### Out of scope (do NOT implement now)
- Isometric projection, 3D, shaders beyond what Pixi gives by default
- Weather, day/night lighting, shadows, particles beyond a trivial harvest effect
- Characters, animals, buildings, UI panels (HTML/framework UI is separate)
- Sound
- Multiplayer or network sync

---

## 2. Technical Constraints

| Item | Requirement |
|---|---|
| Library | **PixiJS v8** (latest stable v8 at implementation time). Confirm API details against the official docs; do not rely on v7 patterns. |
| Language | Same as the project; prefer **TypeScript** with `strict` if the project already uses it. |
| Bundler | Follow the existing project setup (Vite recommended if none exists). |
| Init | `const app = new Application(); await app.init({...})`; use `app.canvas` (v8) to attach to the DOM. |
| Rendering | WebGL/WebGPU auto-selected by Pixi; do not hard-force a renderer. |
| Pixel art | Use **nearest-neighbor** scaling (`scaleMode = 'nearest'`) and `roundPixels` so tiles don't blur. If the art style is smooth/vector, make this a config flag. |
| Browser targets | Latest Chrome, Firefox, Safari, Edge; mobile Safari/Chrome. |
| Performance target | 60 FPS on a mid-range phone with a 32×32 grid (1,024 tiles) and ≥ 300 crops. |

---

## 3. Design Principles

1. **Renderer is a view.** It reads game state and listens to events. It never changes `Plot` / `CropInstance`.
2. **One-way data flow:** `GameState → events → RenderSystem → Pixi display objects`.
3. **Data-driven visuals:** Which texture a crop uses comes from `CropStageDefinition.spriteKey` (+ withered rules in §7.4). No crop IDs hardcoded in render code.
4. **Placeholders first:** The game must be fully playable/visible with generated placeholder textures. Real art only replaces textures by key.
5. **Pool & reuse:** Do not create/destroy sprites every frame. Pool crop sprites.
6. **Deterministic visuals:** Any random variation (grass tufts, flower placement) uses a **seeded RNG** keyed by tile coordinates, so the field looks identical on every load.
7. **Separation:** Pure helper functions (coordinate math, autotile mask, variant choice) are engine-free and unit-testable.

---

## 4. Coordinate System & Constants

```ts
const RenderConfig = {
  tileSize: 32,              // logical px per tile at zoom 1
  gridWidth: 24,             // default; real value comes from game state
  gridHeight: 16,
  minZoom: 0.5,
  maxZoom: 3,
  defaultZoom: 1,
  pixelArt: true,            // nearest scaling + roundPixels
  grassVariants: 4,          // number of base grass textures
  cropSpriteAnchor: { x: 0.5, y: 1.0 }, // bottom-center, so crops "stand" on the tile
  hoverColor: 0xffffff,
  hoverAlpha: 0.25,
  animation: {
    plantPopMs: 180,
    stagePulseMs: 220,
    harvestPopMs: 260,
    witherFadeMs: 400,
  },
};
```

- World coordinates: tile `(x, y)` → pixel `(x * tileSize, y * tileSize)` (top-left of tile).
- A crop sprite is positioned at the **bottom-center** of its tile: `(x*tileSize + tileSize/2, (y+1)*tileSize)`.
- Provide pure functions: `tileToWorld(x, y)`, `worldToTile(wx, wy)`, `screenToWorld(sx, sy, camera)`, `isInBounds(x, y, w, h)`.

---

## 5. Scene Graph (Layers)

Create the following containers, in this exact draw order (bottom → top). Each is a `Container` child of `world`, which is a child of `app.stage`.

```
app.stage
└── world                      (camera transform: position + scale)
    ├── groundLayer            grass base (static, cached)
    ├── groundDecorLayer       grass tufts, flowers (static, cached)
    ├── soilLayer              tilled / watered soil (dynamic, per-tile)
    ├── cropLayer              crop sprites (dynamic, y-sorted)
    ├── effectsLayer           short-lived animations (pop, sparkle)
    └── overlayLayer           hover highlight, selection frame, debug grid
```

Rules:
- `groundLayer` and `groundDecorLayer` are **static**; render once and cache (e.g. `cacheAsTexture` in v8; verify the exact API in docs). Re-render only if the grid size changes.
- `cropLayer` uses `sortableChildren = true` and `zIndex = tileY` (plus a small offset) so lower rows draw on top of higher rows.
- `overlayLayer` children have `eventMode = 'none'` so they don't steal pointer events.
- Input is handled on a single transparent hit-area (§9), not on individual tiles.

---

## 6. Asset Pipeline

### 6.1 Texture keys (naming convention)

All textures are looked up through a single **`TextureProvider`** by string key. Keys:

| Key pattern | Meaning |
|---|---|
| `grass_0` … `grass_{n-1}` | Base grass variants |
| `grass_decor_tuft_{i}`, `grass_decor_flower_{i}` | Decorations |
| `soil_untilled` | (optional) bare dirt shown under crops if needed |
| `soil_tilled_{mask}` | Tilled soil, `mask` = autotile bitmask 0–15 (see §8.2) |
| `soil_wet_overlay` | Dark semi-transparent overlay for watered plots |
| `crop_{cropId}_{stageIndex}` | Default crop stage texture, if `spriteKey` not provided |
| `<spriteKey>` | Any `CropStageDefinition.spriteKey` value, takes priority |
| `crop_withered_{size}` | Generic withered visuals: `small` / `large` |
| `fx_sparkle_{i}`, `fx_pop_{i}` | Effects frames |
| `ui_hover_tile` | Hover frame |

### 6.2 Resolution order

`TextureProvider.get(key)`:
1. Atlas texture with that key (if an atlas was loaded)
2. Procedurally generated placeholder for that key (§6.3)
3. A magenta "missing texture" square (log a warning **once** per key)

### 6.3 Placeholder generator (required)

Implement `PlaceholderTextureFactory` using `Graphics` → texture generation (`renderer.generateTexture` in v8; verify). It must produce, at `tileSize` resolution:

- **Grass variants:** base green fill + a few seeded darker/lighter pixels or short strokes, each variant different.
- **Tufts / flowers:** tiny shapes (small triangles/circles) in 2–3 colors.
- **Tilled soil (16 autotile masks):** brown base with horizontal furrow lines; edges darker where the neighbor in that direction is **not** tilled (see §8.2).
- **Wet overlay:** dark blue-brown at ~35% alpha.
- **Crops:** for each `(cropId, stageIndex)` generate a simple shape whose **size grows with stage** and whose color is derived deterministically from `cropId` (hash → HSL). Example: stage 0 = tiny dot/seed mound, stage 1 = small sprout, stage 2 = taller plant, last stage = full plant with a distinct fruit/flower accent.
- **Withered:** desaturated brown version of the matching size.
- **Effects & hover frame.**

Generated textures are created **once at startup** and cached; never per frame.

### 6.4 Optional atlas

- Support loading one or more spritesheet atlases (JSON + PNG) via `Assets`; register frames into `TextureProvider` by their frame name = key from §6.1.
- Atlas path and presence are configured in `assets/manifest.json`. If the file or atlas is missing, silently fall back to placeholders.
- Apply `scaleMode = 'nearest'` when `pixelArt` is true.

---

## 7. Rendering Specifications

### 7.1 Grass field

- Fill the whole grid with grass tiles; each tile's variant index = `hash(seed, x, y) % grassVariants`, using a fixed world seed from config/save.
- Build once in `groundLayer` (e.g., batch tile sprites, then cache the container as a texture).
- Add sparse decorations in `groundDecorLayer`: ~8% of tiles get a tuft, ~2% a flower; position inside the tile with a seeded offset. **Never** place decor on a tile that is currently tilled/planted; if a tile becomes tilled, that tile's decor must be hidden (so decor needs to be removable per tile: keep a `Map<tileKey, Sprite>` and do not bake decor into the cached texture, **or** use a separate small cached layer that is re-baked on change; choose the simpler, document it in the code).
- Provide an optional border (darker grass or fence placeholder) around the grid edge; off by default.

### 7.2 Soil plots

| `TileState` | Visual |
|---|---|
| `untilled` | Nothing in `soilLayer` (grass shows through). |
| `tilled` | Autotiled tilled-soil sprite (§8.2). |
| `planted` | Same tilled-soil sprite; crop sprite shown in `cropLayer`. |
| watered (`plot.watered === true`) | Add `soil_wet_overlay` above the soil sprite; remove at day rollover. |

- Each tile in `soilLayer` has at most 2 display objects: `soilSprite`, `wetOverlay`. Create lazily and **pool/reuse**.
- Changing a plot's state must update **only that tile and its 4 neighbors** (neighbors may need a different autotile mask).

### 7.3 Autotiling for tilled soil

Compute a 4-bit mask from neighbors that are **tilled or planted**:

```
bit 0 (1)  = north neighbor is tilled/planted
bit 1 (2)  = east
bit 2 (4)  = south
bit 3 (8)  = west
mask = N*1 + E*2 + S*4 + W*8        // 0..15
texture key = `soil_tilled_${mask}`
```

Edges (borders/shading) are drawn on sides where the neighbor bit is **0**. Out-of-bounds neighbors count as **0**. Implement the mask function as a **pure, unit-tested** function.

### 7.4 Crops

For a plot with `crop !== null`, choose the texture:

```
if crop.withered:
    key = size(stage) == "small" ? "crop_withered_small" : "crop_withered_large"
    (size = "small" if stageIndex < lastStage/2, else "large"; document the rule)
else:
    key = definition.stages[crop.stageIndex].spriteKey ?? `crop_${cropId}_${stageIndex}`
```

Additional visuals:
- **Mature state:** subtle idle animation (gentle scale bob ±2% over ~1.2 s, per-crop phase offset). Optional tiny sparkle every few seconds. Must be cheap (driven by one shared ticker callback, not one ticker per crop).
- **Withered:** apply a desaturated tint (e.g. `0x8a7a5a`) in addition to withered texture if available.
- **Dry-warning (optional flag `showDryWarning`, default `false`):** small droplet icon over crops with `consecutiveDryDays >= maxWitherDays - 1`.
- Crop sprites anchored per `cropSpriteAnchor`. Sprite pool keyed by tile; reuse on replant.

### 7.5 Hover & selection

- On pointer move over a valid tile, show `ui_hover_tile` (or a semi-transparent rect using `hoverColor`/`hoverAlpha`) in `overlayLayer` at that tile.
- Hover tint color is computed by the **caller** (see §9): e.g. green = action possible, red = not possible. The renderer exposes `setHoverTile(x, y, tint)` and `clearHover()`; it does **not** contain game rules.

---

## 8. Animations

Use a single lightweight tween helper driven by `app.ticker` (no heavy dependency; a small internal `TweenManager`, or a library only if already in the project).

| Trigger event | Animation |
|---|---|
| `CropPlanted` | Crop sprite scales 0 → 1.15 → 1.0 over `plantPopMs`, easeOutBack. |
| `CropStageAdvanced` | Texture swap + quick scale pulse 1.0 → 1.12 → 1.0 over `stagePulseMs`. |
| `PlotWatered` | Wet overlay alpha fades 0 → target over ~150 ms. |
| `CropWithered` | Cross-fade/tint to withered over `witherFadeMs`. |
| `CropHarvested` | Crop pops up (y −8 px) while alpha 1 → 0 over `harvestPopMs`, spawn 3–5 tiny sparkle sprites in `effectsLayer`, then return the crop sprite to the pool. |
| `CropCleared` | Fade out 150 ms, return to pool. |
| `TileTilled` | Soil sprite fades/scale-in 0.9 → 1.0 over ~120 ms. |
| `DayEnded` | Remove all wet overlays (fade 200 ms). |

Rules:
- Animations are **purely cosmetic**; the final visual state must be correct even if animations are skipped. Provide `config.animationsEnabled` (also honor `prefers-reduced-motion`).
- If a new event arrives for a tile while its animation is running, **complete or cancel** the old tween and start the new one; never leave sprites in a half-scaled state.
- Maximum concurrent effect sprites: 64 (drop the oldest beyond that).

---

## 9. Input & Camera

### 9.1 Pointer → tile

- A single full-world hit area (transparent `Graphics`/`Sprite`, `eventMode = 'static'`) receives `pointermove`, `pointerdown`, `pointerup`, `pointerleave`.
- Convert pointer position through the camera inverse to world coords, then `worldToTile`. Ignore out-of-bounds.
- The renderer emits **render-level input events** (not game actions):

```ts
interface FarmViewEvents {
  tileHover: { x: number; y: number } | null;
  tileClick: { x: number; y: number; button: number };
}
```

The game/input controller subscribes, decides the action (till/plant/water/harvest), calls the game services, and may call `setHoverTile(x, y, tint)`. **The renderer must not call `PlantingService`.**

### 9.2 Camera

- Drag to pan (middle mouse, right mouse, or two-finger drag; a short click must still register as `tileClick`: use a ~5 px drag threshold).
- Wheel / pinch to zoom between `minZoom` and `maxZoom`, zooming around the cursor/pinch center.
- Clamp the camera so the farm never leaves the viewport entirely.
- Expose `camera.focusTile(x, y)` and `camera.reset()`.
- With `pixelArt = true`, snap the world position to whole pixels (or use integer zoom steps) to avoid shimmering.

### 9.3 Resize & DPR

- Canvas fills its container; handle window resize and orientation change.
- Use `resolution = Math.min(window.devicePixelRatio, 2)` and `autoDensity = true` (verify v8 option names).
- On resize, keep the camera center stable.

---

## 10. Architecture & Interfaces

```ts
interface FarmRenderer {
  init(container: HTMLElement, state: ReadonlyFarmState): Promise<void>;
  destroy(): void;

  // Full re-sync from state (used on load / grid change)
  syncAll(): void;

  // Hover API (caller supplies tint; renderer has no game rules)
  setHoverTile(x: number, y: number, tint?: number): void;
  clearHover(): void;

  // Camera
  camera: {
    focusTile(x: number, y: number): void;
    setZoom(z: number): void;
    reset(): void;
  };

  // View events (see §9.1)
  on<K extends keyof FarmViewEvents>(e: K, fn: (p: FarmViewEvents[K]) => void): () => void;
}

interface ReadonlyFarmState {
  width: number;
  height: number;
  getPlot(x: number, y: number): Readonly<Plot>;
  getCropDefinition(cropId: string): Readonly<CropDefinition> | undefined;
}
```

Internal modules (single responsibility each):

| Module | Responsibility |
|---|---|
| `TextureProvider` | Key → texture resolution (§6.2) |
| `PlaceholderTextureFactory` | Generate placeholders (§6.3) |
| `AtlasLoader` | Load optional atlases (§6.4) |
| `GroundRenderer` | Grass + decor (§7.1) |
| `SoilRenderer` | Tilled/wet soil + autotile (§7.2–7.3) |
| `CropRenderer` | Crop sprites + pooling (§7.4) |
| `EffectsRenderer` | Harvest sparkles, pops |
| `TweenManager` | Lightweight animations (§8) |
| `CameraController` | Pan/zoom/clamp (§9.2) |
| `InputAdapter` | Pointer → tile events (§9.1) |
| `FarmRenderer` | Facade composing all of the above, subscribes to the `EventBus` |

**Event wiring:** `FarmRenderer` subscribes to the planting events from the `EventBus` and updates only the affected tile(s). On `load`, call `syncAll()`.

---

## 11. Implementation Tasks

Complete in order. Each task is independently reviewable and must include tests/verification as listed.

### Task G1 – Project bootstrap & scene graph
- Create the Pixi `Application`, attach the canvas, handle resize/DPR.
- Create `world` and all layers from §5 in the right order.
- **Done when:** a colored debug rect renders in each layer in correct stacking; resize works.

### Task G2 – Coordinate utilities & config
- Implement `RenderConfig`, `tileToWorld`, `worldToTile`, `screenToWorld`, `isInBounds`.
- **Done when:** unit tests cover round-trips, negatives, boundaries, and camera zoom/pan transforms.

### Task G3 – TextureProvider + PlaceholderTextureFactory
- Implement §6.1–6.3 with all texture families.
- **Done when:** a debug "texture gallery" screen (dev-only route/flag) shows every generated texture, including 16 soil masks and each crop's stages for all crops in `crops.json`.

### Task G4 – Grass field
- Implement §7.1 with seeded variation and decor.
- **Done when:** grass renders for the whole grid, identical across reloads with the same seed, with no visible seams at any zoom; cached layer is not re-rendered per frame.

### Task G5 – Soil plots + autotiling
- Implement §7.2–7.3 including the pure `computeSoilMask` function.
- **Done when:** unit tests for all 16 masks and out-of-bounds; manually tilling tiles updates the tile and its 4 neighbors only; watered overlay toggles correctly.

### Task G6 – Crop rendering
- Implement §7.4 with sprite pooling, texture selection, mature idle animation, withered look.
- **Done when:** every stage of every crop renders with the right texture; replanting reuses pooled sprites; no sprite leaks after 1,000 plant/harvest cycles (verify pool size stays bounded).

### Task G7 – Event wiring & animations
- Implement `TweenManager`, `EffectsRenderer` and all animations in §8; subscribe to planting events.
- **Done when:** every event in §8 produces its animation; rapid repeated events never leave a bad state; `animationsEnabled = false` produces identical final visuals instantly.

### Task G8 – Input & camera
- Implement `InputAdapter`, `CameraController`, hover API per §9.
- **Done when:** hover highlight follows the pointer; click vs. drag distinguished; zoom around cursor; clamp works; touch pan/pinch works on a mobile emulator.

### Task G9 – Atlas support
- Implement §6.4 and a sample `manifest.json`. Provide a tiny sample atlas (or document how to produce one) to prove key override works.
- **Done when:** adding an atlas frame named `crop_carrot_2` replaces the placeholder with no code change; removing the atlas falls back cleanly.

### Task G10 – Integration & performance pass
- Wire the renderer to the real game state/EventBus; add a dev FPS/draw-call overlay (behind a flag).
- **Done when:** performance target in §2 is met with a stress scene (full grid tilled, ≥ 300 crops, rapid day rollovers); no memory growth over a 5-minute soak; destroying the renderer releases all textures, tickers, and listeners.

---

## 12. Acceptance Criteria

The graphics feature is **done** when:

- [ ] The farm renders with only generated placeholders (zero external art required).
- [ ] Grass, soil (with autotiling), watered overlay, and all crop stages/withered states render correctly and follow state **only through events/state reads**.
- [ ] Adding a new crop to the data file renders correctly with **zero render-code changes**.
- [ ] Dropping an atlas with matching keys overrides placeholders without code changes.
- [ ] No game-rule logic exists in rendering code; the renderer never mutates game state or calls game services.
- [ ] Animations are cosmetic, cancellable, and respect `animationsEnabled` / reduced-motion.
- [ ] Pointer → tile mapping is correct at all zoom/pan levels and DPRs, on desktop and touch.
- [ ] Performance target in §2 is met; no leaks after soak and after `destroy()`.
- [ ] Pure helpers (coordinates, autotile mask, variant selection, key resolution) have unit tests with ≥ 90% line coverage.
- [ ] Missing textures log one warning per key and show a visible fallback, never crash.

---

## 13. Edge Cases (each requires a test or documented manual check)

1. Plot at grid corner/edge → autotile treats out-of-bounds as not tilled.
2. Tilling a tile between two tilled tiles → all three update correct masks.
3. Un-tilling/clearing (if ever) → neighbors recompute.
4. Crop whose `spriteKey` is missing from the atlas → falls back to generated placeholder, then magenta fallback.
5. Crop definition missing at render time (stale save) → render nothing for that tile, log a warning.
6. `CropHarvested` and `CropPlanted` on the same tile in the same frame → no sprite duplication or orphan.
7. Events arriving while the tab is hidden → on return, call `syncAll()` or fast-forward tweens so the final state is correct.
8. Window resize during an animation → no sprite displacement.
9. Zoom at limits → clamped; tile hit-testing still accurate.
10. DPR change (monitor switch) → crisp output, correct hit-testing.
11. Grid size change on load → layers rebuilt, old display objects destroyed.
12. Reduced-motion preference on → no animations, instant final state.

---

## 14. Suggested File Structure (adapt to project conventions)

```
/src/render/
  config/RenderConfig.*
  core/
    FarmRenderer.*
    CameraController.*
    InputAdapter.*
    TweenManager.*
  assets/
    TextureProvider.*
    PlaceholderTextureFactory.*
    AtlasLoader.*
  layers/
    GroundRenderer.*
    SoilRenderer.*
    CropRenderer.*
    EffectsRenderer.*
  util/
    coords.*            # tileToWorld, worldToTile, screenToWorld
    autotile.*          # computeSoilMask
    seededRandom.*      # hash(seed, x, y)
  dev/
    TextureGallery.*
    PerfOverlay.*
/public/assets/
  manifest.json
  atlas/ (optional)
/tests/render/
  coords.test.*
  autotile.test.*
  seededRandom.test.*
  textureProvider.test.*
```

---

## 15. Instructions for the AI Agent

1. **Read first:** Inspect the project (language, bundler, existing `Plot`/`CropDefinition` types, `EventBus`, test framework). Match its conventions. Check the installed PixiJS version; if it is not v8, state this in your summary and propose the upgrade instead of silently writing v7 code.
2. **Verify Pixi API usage** against the official PixiJS v8 documentation before using any API you are not 100% sure about (texture generation, cache-as-texture, `Assets`, spritesheets, resolution options). Do not invent API names.
3. **Implement in order G1 → G10.** Commit-sized, reviewable steps; write the pure helpers and their tests before the code that uses them.
4. **Keep the renderer a view.** No imports of `PlantingService` or any code that mutates state inside `/src/render/`. Use the `ReadonlyFarmState` interface and the `EventBus`.
5. **Never hardcode crop IDs, sprite names, costs, or day counts** in render code. Textures come from keys (§6.1) and `spriteKey`.
6. **Pool and reuse** display objects. Never allocate per frame. Clean up tickers, listeners, and textures in `destroy()`.
7. **No unrequested scope:** no isometric mode, lighting, weather, characters, or UI panels.
8. **Make everything tunable via `RenderConfig`;** no magic numbers inline.
9. **When the spec is ambiguous,** choose the simplest behavior consistent with this document, add `// TODO(spec): <question>`, and mention it in your summary.
10. **Finish by reporting:** files created/changed, how to run the app and tests, the texture-gallery/perf-overlay flags, assumptions, and all `TODO(spec)` items.

---

## 16. Open Questions (defaults applied until answered)

| # | Question | Default used |
|---|---|---|
| 1 | Art style: pixel art or smooth/vector? | Pixel art (`pixelArt = true`), 32 px tiles |
| 2 | Projection? | Top-down orthogonal (no isometric) |
| 3 | Is an external art pack available now? | No; use placeholders, atlas optional |
| 4 | Do tilled tiles revert to grass over time? | No (matches planting spec) |
| 5 | Should decor (tufts/flowers) be hidden on tilled tiles? | Yes |
| 6 | UI framework for panels (React/Vue/vanilla)? | Unspecified; renderer is framework-agnostic and mounts into any `HTMLElement` |
| 7 | Show dry-warning icon on thirsty crops? | Off by default (`showDryWarning = false`) |