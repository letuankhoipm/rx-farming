# RXF-008 technical design

## Domain (`src/app/farming`)

- `config/weather.config.ts`: `StormConfig` (`durationDays`, `deathRate`) and `STORM_WEATHER`.
- `weather/storm.service.ts`: `StormService` owns the storm (`start`, `passDay`, `restore`) and the deaths. It has its own `Rng`, so storms never shift other rolls.
- `EnvironmentService` decides when: it rolls the weather, starts and ends the storm, and exposes `startStorm(): ActionResult`, `weatherState` and `restoreWeather`.
- `WateringService.waterAll(flooded)`: with `flooded`, all soil gets wet.
- Events: `WeatherChanged`, `StormStarted`, `StormEnded`; `CropWithered` gains reason `storm`.
- `persistence/planting-save.ts` v2: `serialize(grid, weather?)`; `load` returns the repaired weather in its report for `restoreWeather`. Rolling stays in the service, so a broken field falls back to its own roll.
- `GrowthModifier` / `YieldModifier` are not used: a storm changes neither growth rules nor yield.

### Picking the dead

Group living crops by `cropId` in row-major order. Per type: roll the rate, take `round(n × rate)` plots with a partial Fisher-Yates shuffle. Then wither all picks in one row-major pass.

## Render (`src/app/render`)

Looks are in `RenderConfig.weather`, keyed by weather like `precipitation`: `wind`, `lightning`, `floods`. These are presentation values, so they are not in the domain config.

- `core/wind.ts`: eases the strength in and out and keeps its own clock, so a change of speed never makes plants jump.
- `TreeRenderer` / `CropRenderer.updateIdle(time, gust)`: sway and lean for all living plants.
- `layers/wind-renderer.ts`: streaks and leaves. `layers/lightning-renderer.ts`: bolt, flash, `lightning` event.
- `FloodRenderer.setFlooded`: adds the level `storm` on every soil plot.
- All randomness comes from `createSeededRandom`, never the domain `Rng`.

## Screen

`GardenComponent` gets a dev button that calls `startStorm()`. Nothing else changes there.
