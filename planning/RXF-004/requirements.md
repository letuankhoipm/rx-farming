# Requirements — RXF-004

Source of truth: `business/features/RXF-004/requirement.md` (section numbers below refer to it).

## Functional
- **FR-001** (§5) Optional `visual: TreeVisualDefinition` on crop definitions; absent → existing normal-crop path, unchanged.
- **FR-002** (§5, T1) `CropRegistry` rejects: `stageStates` length ≠ `stages.length`; last `stageStates` entry ≠ `mature`; non-empty `slots` with fewer entries than `fruit.maxVisible`; unknown `kind`.
- **FR-003** (§6) Pure `resolveTreeState(crop, def)` → `sapling | young | mature | fruiting | withered`: withered first; last stage → `fruiting`; `harvestsDone > 0` below last stage → `mature`; else `stageStates[stageIndex]`.
- **FR-004** (§7.1) `TreeView` = shadow, trunk, canopy, blossom, fruits; `setState(state, season?, fruitCount?)`; bottom-center anchor at `projection.standPoint`; depth via `projection.depth`; `eventMode = 'none'`.
- **FR-005** (§7.2) Apple slots: default set of ≥ 8 in data/config; used when `slots` is empty; seeded shuffle picks the first N; jitter ±0.04 tile via seeded hash of `(seed, x, y, slotIndex)`.
- **FR-006** (§7.3) `FruitSprite`: `ripeness`, `setRipeness`, `playPopIn`, `playPick`, `playFall` (optional), `idleSway` (optional); no per-apple tickers.
- **FR-007** (§7.4) Texture keys per §7.4 with resolution atlas → placeholder → magenta (warn once per key); split `trunk`/`canopy` keys take priority when present.
- **FR-008** (§7.5) Placeholder textures generated once at startup for every state, the shadow and apples (`unripe`, `ripening`, `ripe`, `fallen`); per-tree variation by tint only.
- **FR-009** (§8) Animations: plant pop, stage pulse/cross-fade, staggered apple pop-in, staggered pick on harvest, wither fade, clear fade; optional apple fall; idle canopy sway.
- **FR-010** (§8) `animationsEnabled = false` / reduced motion yields identical final visuals instantly; a new event completes or cancels running tweens first.
- **FR-011** (§9) `CropRenderer` delegates tree definitions to `TreeRenderer`; `syncAll()` rebuilds trees without animation; reuses existing event wiring.
- **FR-012** (§10) Seasonal visuals behind `enableSeasonalVisuals` (default false); none of that code runs when off.
- **FR-013** (§5) `apple_tree` entry in `farming/data/crops.json` (regrowing, level 4).
- **FR-014** (T3/T2) Dev texture gallery shows tree states, shadow and apples (1× and 4×).
- **FR-015** (§8) `RenderConfig.tree` section with the §8 keys.

## Non-functional
- **NFR-001** (§2) ≥ 60 FPS with ≥ 100 trees × ≥ 6 apples (manual check — needs a device).
- **NFR-002** (§11) Pooled `TreeView`/`FruitSprite`; no per-frame allocation; no `Graphics` at runtime; no filters; one shared ticker.
- **NFR-003** (§3) Renderer is a view: no `PlantingService` import, no state mutation. No `"apple"`, colors, sizes or slot literals in render logic.
- **NFR-004** (§13) No pool growth or leaks after 1,000 plant→grow→fruit→harvest→clear cycles; `destroy()` releases everything.
- **NFR-005** (§13) Pure helpers (`resolveTreeState`, slots/jitter, texture-key resolution) ≥ 90% line coverage (`karma.conf.js` check on `render/util`).
- **NFR-006** CLAUDE.md: `src/app/farming/**` stays ≥ 90% coverage and green.

## Edge cases (each needs a named `it` or a documented manual check) — §14 #1–14
Mapped to tests in `tasks.md`. #11 (resize/zoom drift), #12 (hidden tab) and #13 (y-sort) are partly manual; #8 is documented as "renders as a normal crop" (see `analysis.md` finding 8).

## Success criteria
- **SC-001** Planting `apple_tree` through the real flow shows sapling → young → mature → fruiting, harvest → fruit-less mature → fruiting again, never `young` after the first harvest.
- **SC-002** Normal crops render exactly as before (existing `crop-renderer` specs unchanged and green).
- **SC-003** Adding an atlas frame `fruit_apple_ripe` replaces the placeholder with no code change.
- **SC-004** A new species needs only a `visual` descriptor + textures.

## Clarified decisions (resolved with the user at /vl:clarify)
- **FR-016** (Q1) `PlantingService.harvest()` emits `CropHarvested` **after** the crop is mutated (`harvestsDone++` and regrow reset / removal). A farming spec asserts the handler sees the post-harvest crop for both regrow and non-regrow crops. No other domain change.
- **FR-017** (Q2) Idle canopy sway is capped by count only: it stops when more than `RenderConfig.tree.maxIdleAnimatedTrees` tree views exist. No viewport culling this ticket (`// TODO(spec): cull idle sway to the camera viewport`).
- **FR-018** (Q3) `TreeVisualDefinition.keyPrefix` is optional and defaults to `tree_${cropId}`; the `apple_tree` data sets `"tree_apple"` so atlas keys match §7.4.
- **FR-019** (Q4) `ReadonlyFarmState` gains optional `getSeason?()` (`createFarmState(grid, registry, calendar?)`); `TreeRenderer.setSeason` is also updated from `DayEnded.season`. Used only when `enableSeasonalVisuals` is true.

No `[NEEDS CLARIFICATION]` items remain.
