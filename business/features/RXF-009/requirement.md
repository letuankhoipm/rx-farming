# RXF-009: Storm weather

Turns the `stormy` weather of RXF-005 into a real storm: it lasts whole days, floods the soil, kills part of the crops and looks the part. Source brief: `prompts/storm.prompt.md`.

## 1. Life of a storm

- Storms keep their chance in `EnvironmentConfig.weatherBySeason`, but a storm only **starts when a day starts**. The 6-hour weather change never brings one.
- A storm lasts a random 1 to 2 whole days (`StormConfig.durationDays`). The 6-hour weather change is off meanwhile. Its days are counted inside `GrowthService.endDay()` (through `DayEnded`).
- The day after a storm is never stormy, so two storms never run together.
- The game never opens with a storm.

## 2. Rain and flooding

- The rain is denser than normal rain (look from RXF-005) and still waters 3 times per automatic interval.
- Every tilled or planted plot is under rippling water with rain rings. A flooded plot counts as watered, also when it is empty or its crop is dead.
- Flooded plots side by side have no bank between them: their water runs together, and only the outside of the field keeps a bank. The same goes for growing rice outside a storm.
- Flooding locks nothing: tilling, planting and harvesting work as usual.

## 3. Dead crops

- Once per storm, when it starts, each crop type rolls its own death rate between **10% and 15%** (`StormConfig.deathRate`).
- `round(n × rate)` crops of that type die, where `n` is its number of living crops. Which ones is random.
- They become withered and stay on the grid. `CropWithered` is emitted with reason `storm`.
- Crops already dead are neither counted nor hit. Seeds are not immune.
- A crop may set its own range with the optional `stormDeathRate: { "min", "max" }` (0..1) in `crops.json` or a prototype.

## 4. Look and sound

- Plants of every kind sway wider and faster and lean with the wind. Plants tied to a support move less and stay on it.
- Wind streaks and torn leaves cross the screen.
- Lightning: a bolt, a flash of the view and a `lightning` view event (power, delay until the thunder) for the audio.
- Everything fades in and out with the weather.
- `prefers-reduced-motion`: no flash, bolt, sway, streaks, leaves or ripples. Standing water, the sky tint and the `lightning` event stay.

## 5. Saving

- Save version 2 adds the weather: `{ weather, storm: { startedOnDay, daysLeft } | null }`. Version 1 saves still load.
- Loading a storm goes on with it and does not hit the crops again.
- Missing or broken weather data is dropped, and the farm keeps the weather it rolled itself.

## 6. Decisions

| Question | Decision |
|---|---|
| 10–15% | Each type rolls one rate, then `round(n × rate)` crops die |
| Few crops | Plain rounding: with 3 crops nothing dies; 1 death becomes possible from 4 crops |
| Start and length | At the start of a day, 1 to 2 days; a dev button starts one by hand |
| When crops die | Once, when the storm starts. Crops planted during it are safe |
| Does flooding affect play | Looks only, plus counting as watered |
| Dead crops | Never hit again |
| Seeds | Not immune |
| Storm-proof crops | Through `stormDeathRate` in the data; no crop uses it yet |

## 7. Edge cases

1. The rolled rate always lies within [min, max].
2. The same seed gives the same storm.
3. An empty field: no error, nothing dies.
4. Very few crops of a type: nothing dies.
5. Dead crops are neither counted nor hit.
6. Only living crops are hit, and they stay on the grid.
7. A crop's own `stormDeathRate` replaces the default.
8. Events come in order: `DayEnded`, `StormEnded`, `WeatherChanged`, `StormStarted`, then `CropWithered` row by row.
9. Saving and loading keeps the storm and its days left.
10. A broken or missing weather field is repaired.
11. A storm ends after exactly its number of days.
12. Starting a storm by hand during a storm fails and changes nothing.

## 8. Out of scope

Audio playback, storm forecasts, protecting crops, a death report for the player.
