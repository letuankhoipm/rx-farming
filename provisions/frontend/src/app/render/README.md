# Render layer (RXF-003)

PixiJS v8 view over the `@farming/*` planting domain. It reads state and listens to the `EventBus`; it never mutates
state or calls `PlantingService`.

```ts
const renderer = new FarmRenderer({ bus });
await renderer.init(hostElement, createFarmState(grid, registry));
renderer.on('tileClick', ({ x, y, button }) => { /* caller decides the action */ });
renderer.setHoverTile(x, y, 0x00ff00);
```

In Angular use `<app-farm-canvas [grid] [registry] [bus] (tileClick) (tileSelect)>` with `renderer.on('tileHover')` for hover (`FarmCanvasModule`).

## Dev flags

| Flag | How | Effect |
|---|---|---|
| Texture gallery | `?gallery` in the URL, or `[showGallery]="true"` | Shows every texture and its key instead of the farm |
| Perf overlay | `?perf` in the URL, or `[showPerf]="true"` | FPS and display-object count (no public draw-call counter in Pixi v8) |

## Replacing placeholders with an atlas

1. Export a Pixi/TexturePacker spritesheet (`atlas.json` + `atlas.png`) whose **frame names are texture keys**
   (a crop's `spriteKey` such as `apple_tree_sprout`, or `grass_0`, `soil_tilled_5`, `crop_withered_large`, ...).
2. Put both files in `src/assets/atlas/` and list the JSON in `src/assets/manifest.json`:
   `{ "atlases": ["assets/atlas/atlas.json"] }`.
3. No code change: matching frames override placeholders; remove the entry to fall back to generated textures.

## View mode (2.5D)

`RenderConfig.viewMode` is `'isometric'` by default: tiles are 2:1 diamonds (`isoSquash`), and crops and effects stand at
the projected tile centre, sorted by `x + y`. Ground art (`assets/ground-painter.ts`) is drawn for the view mode, on the
trees' texel grid (`tree.pixelDetail`), and is never skewed; only the hover / selection overlay is. Atlas frames for
`grass_*`, `soil_tilled_*`, `soil_wet_*`, `water_flood_*` (the ripple loop on `visual.flooded` crops, and on all soil in a storm; `water_flood_<level>_<joint>_*` lies over the banks
between flooded plots side by side, see `floodJointSize`) and `ground_bank_*` must therefore be diamond art of the same size as the
generated ones (see `tileTextureSize`).
Set `viewMode: 'flat'` for the original top-down view. The maths lives in `util/projection.func.ts`; hit-testing and
the camera use the same projection.

## Weather

`setWeather(weather, rainWaters)` drives everything; looks are in `RenderConfig.weather`, keyed by weather: `precipitation`,
`wind` (sway and lean of all plants, streaks, leaves), `lightning` and `floods`. Each strike emits the view event `lightning`
(`power`, `thunderDelayMs`) for audio. With reduced motion nothing flashes, sways or flies, but the event still comes.

## Tuning

Every tunable (tile size, zoom limits, animation durations, world seed, ...) is in `config/render.config.ts`.

## Layout: code and tests apart

Folders under `render/` (`assets`, `config`, `core`, `layers`, `trees`, `util`) hold code only. Every spec is in
`tests/<same folder>/<name>.spec.ts` (`tests/util/color.func.spec.ts` tests `util/color.func.ts`), and the helpers the
specs share (`createLayerKit`, `createTreeKit`, `climberVisual`, ...) are in `tests/kits/`. Specs import the code through
`@render/...`; nothing outside `tests/` may import from it.
