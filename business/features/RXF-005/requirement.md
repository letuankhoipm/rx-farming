# RXF-005: Automatic watering and the `env-control` HUD

Replaces manual watering (RXF-001 §5.3) with an automatic one, and adds a HUD for the environment.

## 1. Automatic watering

- Every living crop is watered every 20 seconds (`WATER_INTERVAL_MS`), except while it rains (see Decisions). Withered crops and empty plots are skipped.
- One timer drives everything. It is cleared when the screen is destroyed and while the game is paused.
- Each round sets `plot.watered`, plays falling pixel drops over each crop and restarts the countdown at 20 seconds.

## 2. No manual watering

- No watering button, click action, handler, state or `PlantingService` action. Watering costs no energy.

## 3. `env-control` HUD

Fixed at the top right. Display only; data comes in through inputs (`date`, `weather`, `timeOfDay`, `wateringCountdown`, `wateringInterval`, `wateringPaused`).

- **Date:** `Day 1, I A.D`, `Days 2, I A.D`: day of the year in Arabic numerals, year in Roman numerals. The game starts in year I; a year is four seasons (60 days, RXF-011), then the day starts over at 1. It moves on when the day ends ("Next day").
- **Weather:** pixel icon and label (sunny, cloudy, rainy, stormy, snowy; a sunny sky at night reads "Clear").
- **Day / night:** sun or moon icon and the in-game clock; the panel is light by day and dark by night.
- **Watering countdown:** number and bar; turns red and blinks at 10 seconds or less.
- 16×16 icons at a whole-number scale, pixel font, 3 px frame, labels for assistive tech, smaller on phones.

## 4. Decisions

| Question | Decision |
|---|---|
| Rain | While the weather is `rainy` or `stormy`, the automatic watering is paused (the HUD reads "Paused") and resumes where it stopped. The rain waters at once and then 3 times per automatic interval (every 20 seconds, `rainWateringRate`). Snow does not water |
| Growth on a rainy day | If it rained at any time of the day, every watered crop gains 3 days of growth when the day ends (`rainGrowthDays`); extra days carry over into the next stage, up to maturity. The calendar still moves one day |
| Rain visuals | Each weather has its own look in `RenderConfig.weather`: light rain, a dense slanted storm, snow. Reduced motion keeps only the sky tint |
| Pause | A hidden browser tab is the only pause that exists; hidden time does not count |
| In-game time | One game day is one real hour (`GameClock.msPerGameDay`). The day starts at 06:00, night at 18:00. Midnight does not end the day; "Next day" resets the clock to 06:00 |
| Weather | Random per season, one per day, rolled a day ahead (RXF-011; it used to change every 6 in-game hours). Its effects on crops are the watering and growth by rain |
| Dialogs | The HUD stays above the canvas and toolbar but below dialogs, so it never covers their close button |

## 5. Acceptance

- [x] Crops are watered every 20 seconds and the countdown matches the real watering.
- [x] No manual watering is left.
- [x] The HUD shows the weather, day/night and the countdown.
- [x] All icons are sharp pixel art.
- [x] No console errors and no leaked timer.
