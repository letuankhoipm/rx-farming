# Requirements — RXF-003 PixiJS Farm Rendering

Source: `business/features/RXF-003/requirement.md`. `[NEEDS CLARIFICATION]` items are tracked in `research.md`.

## Functional

- **FR-001** Application bootstrap: `new Application(); await app.init(...)`, canvas fills its container, handles
  resize/orientation, `resolution = min(devicePixelRatio, 2)`, `autoDensity`. (spec §2, §9.3)
- **FR-002** Scene graph `world → groundLayer, groundDecorLayer, soilLayer, cropLayer, effectsLayer, overlayLayer`
  in that order; `cropLayer` y-sorted; overlay children `eventMode = 'none'`. (§5)
- **FR-003** Pure coordinate helpers: `tileToWorld`, `worldToTile`, `screenToWorld`, `isInBounds`. (§4)
- **FR-004** `TextureProvider.get(key)` resolves atlas → placeholder → magenta fallback, warning once per key. (§6.2)
- **FR-005** `PlaceholderTextureFactory` generates at startup: grass variants, tufts/flowers, 16 soil masks, wet
  overlay, per-crop per-stage textures (colour from `hash(cropId)`), withered small/large, fx, hover. (§6.3)
- **FR-006** Optional atlas loading from `manifest.json`; frames registered by key; silent fallback if missing.
  (§6.4)
- **FR-007** Grass field: variant = `hash(seed,x,y) % grassVariants`; static cached layer; decor (~8% tuft, ~2%
  flower) removable per tile; hidden on tilled tiles; optional border off by default. (§7.1)
- **FR-008** Soil: `untilled` nothing; `tilled`/`planted` autotiled sprite; `watered` adds wet overlay; a state
  change updates only that tile + 4 neighbours; sprites pooled. (§7.2)
- **FR-009** `computeSoilMask` pure function, N=1/E=2/S=4/W=8, out-of-bounds = 0. (§7.3)
- **FR-010** Crops: texture from `stages[stageIndex].spriteKey`, withered rule by size, mature idle bob, withered
  tint, optional dry-warning (`showDryWarning=false`), sprite pool keyed by tile. (§7.4)
- **FR-011** Hover API `setHoverTile(x,y,tint?)` / `clearHover()`; caller supplies tint; no game rules. (§7.5)
- **FR-012** Animations for all 8 events in §8 via a single `TweenManager` on `app.ticker`; cancel/complete on
  superseding event; effect sprites capped at 64; `animationsEnabled` + `prefers-reduced-motion` give identical
  final state instantly.
- **FR-013** Input: single transparent hit area; `tileHover` / `tileClick` view events (5 px drag threshold); the
  renderer never calls `PlantingService`. (§9.1)
- **FR-014** Camera: drag/two-finger pan, wheel/pinch zoom around pointer between `minZoom`..`maxZoom`, clamp,
  `focusTile`, `reset`, pixel-snapped when `pixelArt`. (§9.2)
- **FR-015** `FarmRenderer` facade: `init / destroy / syncAll / setHoverTile / clearHover / camera / on`, subscribes
  to `EventBus` and updates only affected tiles. (§10)
- **FR-016** Dev tooling behind flags: texture gallery (all textures incl. every crop stage) and FPS/draw-call
  overlay. (G3, G10)
- **FR-017** Angular host component mounts the renderer outside the Angular zone and destroys it on teardown.

## Non-functional

- **NFR-001** 60 FPS on mid-range phone, 32×32 grid, ≥300 crops. (§2)
- **NFR-002** No render code hardcodes crop ids, sprite names, costs or day counts; adding a crop to
  `crops.json` needs zero render changes. (§3, §15.5)
- **NFR-003** Renderer is a view: no state mutation, no `PlantingService` import under `src/app/render/`.
- **NFR-004** Deterministic visuals (seeded by tile coords); identical across reloads.
- **NFR-005** No per-frame allocation; pools bounded; `destroy()` releases textures, tickers, listeners; no
  memory growth over a 5-minute soak.
- **NFR-006** All tunables in `RenderConfig`; no inline magic numbers.
- **NFR-007** Pure helpers (coords, autotile, seeded random, key resolution) ≥ 90% line coverage.
- **NFR-008** Missing textures never crash; one warning per key.
- **NFR-009** Project conventions: strict TS, 2-space/single quotes, `_private`, kebab-case files, `@render/*` alias.

## Success criteria

- **SC-001** Farm renders with placeholders only. **SC-002** New crop in data renders with no code change.
- **SC-003** Atlas frame `crop_carrot_2`/`<spriteKey>` overrides a placeholder; removing it falls back cleanly.
- **SC-004** Pointer→tile mapping correct at all zoom/pan/DPR, mouse and touch.
- **SC-005** Perf target met in the G10 stress scene; no leaks after soak and `destroy()`.
- **SC-006** All 12 edge cases (spec §13) have a named spec or a documented manual check.

## Edge cases (spec §13) → verification

| # | Case | Verification |
|---|------|--------------|
| 1 | Corner/edge autotile | `autotile.func.spec.ts` |
| 2 | Tile between two tilled | `autotile.func.spec.ts` + SoilRenderer neighbour-update spec |
| 3 | Un-till/clear recompute | SoilRenderer spec (state → untilled) |
| 4 | `spriteKey` missing in atlas | `texture-provider.spec.ts` |
| 5 | Crop definition missing | CropRenderer spec (no sprite, warn) |
| 6 | Harvest + plant same frame | CropRenderer spec (no duplicate/orphan) |
| 7 | Tab hidden | `syncAll()` on `visibilitychange`; manual check |
| 8 | Resize during animation | Manual check |
| 9 | Zoom limits + hit-testing | `coords.func.spec.ts` |
| 10 | DPR change | Manual check |
| 11 | Grid size change | Renderer rebuild spec / manual |
| 12 | Reduced motion | `tween-manager.spec.ts` |

## Open items

- **[NEEDS CLARIFICATION]** Q1–Q5 in `research.md` (code location, mount point, world seed, dependency approval,
  mobile perf check).
