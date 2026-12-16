# RXF-010 analysis

Source brief: [game-mode.prompt.md](../../prompts/game-mode.prompt.md). RXF-010 is the next free number.

## 1. Where the brief and the code differ

| Brief | Code today | Consequence |
|---|---|---|
| A dev-mode layout exists | There is one layout, `GameLayoutsComponent` at `/game`. Dev tools are `isDevMode()` branches inside it and its screen | `/dev` takes over the existing layout; `/game` gets the new one |
| Crops grow in real time | Only the "Next day" button calls `GrowthService.endDay()`. Midnight just wraps the clock (RXF-005 §4) | Without that button nothing ever grows. Game mode needs a day rollover (**Q1**) |
| Both layouts share one game state | `GameLayoutsComponent` provides the state, so a second layout would get a second game | The providers move up to a common parent |
| The clock pauses on blur | `GameSessionService` pauses on a hidden tab only, and exposes no paused state | Small addition to the service |
| The HUD shows energy and money | `PlayerHudState` has money but no energy; its values are fixed samples. The domain has 1,000,000 energy and never refills it | Energy is not shown for now (**Q5**, **Q6**) |
| Failed actions are shown | `GardenComponent` drops every `ActionResult` | New message component |
| Dev tools stay out of production | The production bundle contains the dev switch, the storm button and the `?gallery` / `?perf` flags, and shows "Next day" | The dev screen moves behind a route that production does not build |

`GrowthService.tick()` looks like the real-time growth we need, but must not be used: nothing calls it, it breaks the rule that growth advances only through `endDay()`, and it counts a dry *day* per call, so an unwatered crop would die after four calls.

## 2. How long the core loop takes

One game day is 60 real minutes. A day starts at 06:00, so it ends after 45 real minutes if it ends at midnight.

| Crop | Growth days | Real time, at most |
|---|---|---|
| Carrot (fastest) | 4 | 3 h |
| Potato, tomato plant | 5 | 3 h 45 |
| Tomato, cabbage | 6 | 4 h 30 |
| The other 20 crops | 8 | 6 h |

A rainy day counts as three, so it can be faster. Only time with the tab visible and the window focused counts, and a reload loses the farm because no screen calls the save code. This is the main risk of the ticket (**Q1**, **Q2**).

## 3. Developer-only and player features

### Developer-only

| What | Where |
|---|---|
| "Next day" | `garden.component.html`. Not behind `isDev` today, but it skips time |
| "Dev: start storm" | `garden.component.html`, `GameSessionService.startStorm()` |
| "Dev: plant mature" and drag to select | `garden.component.*`, `FarmUiStore.devPlantMature`, `isSelecting` |
| Free seed when a tilled plot is clicked without one | `GardenComponent.onTileClick`. Not behind `isDev` |
| Field filled with crop samples, with names on the ground | `createDevFarm`, `crop-samples.ts` |
| Example trees, planted fully grown or at a set stage | `createDemoFarm({ withExampleTrees: true })`, the production default today |
| Texture gallery and FPS overlay (`?gallery`, `?perf`) | `farm-canvas.component.ts`, `render/dev/` |

There is no speed-up, reset, state inspector or debug grid.

### Player features

- Tools: seeding, harvest all, remove (with confirmation), warehouse, cursor, and keys 1 to 6.
- A click tills, plants, harvests a ripe crop or clears a dead one.
- Seed picker, warehouse, harvest note.
- Player HUD, `env-control` HUD, weather visuals.
- Mouse and touch: tap, drag to pan, wheel or pinch to zoom.
- The STORE button is visible but does nothing (**Q7**).

## 4. Baseline

Measured on commit 09a0c65: 872 of 872 tests pass, `npm run build` succeeds. The initial bundle is 513.95 kB, already over the 500 kB warning (the error limit is 1 MB).
