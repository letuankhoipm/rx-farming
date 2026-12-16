# RxFarming

A farm game built with Angular 22 (NgModules, SCSS, Bootstrap 5). The core planting loop — **till → plant → (automatic watering) → harvest** — is implemented as a framework-agnostic domain module in `src/app/farming/` (ticket RXF-001). The UI is still a prototype and is not wired to that module yet.

## Requirements

- Node.js `^22.22.3`, `^24.15.0`, or `>=26.0.0`
- npm `^6.11.0`, `^7.5.6`, or `>=8.0.0`
- Google Chrome (only needed to run the tests)

## Start the game

```sh
npm ci          # first time only: installs from the lockfile
npm start       # same as: ng serve
```

Open <http://localhost:4200/>. The page reloads when you change a source file. Stop the server with `Ctrl+C`.

### What you will see

| URL | Screen |
|-----|--------|
| `/` | Redirects to `/game`, then `/game/grass-land` |
| `/game/grass-land` | The garden map: a field of crops with a toolbar (keys 1-9 press the tool with that number). Crops are watered automatically every 60 seconds; the `env-control` HUD (top right) shows the weather, the in-game time and the countdown. |
| `/auth` | Placeholder login/register pages |

The garden currently runs on demo data kept inside its components. The planting rules (seasons, growth, withering, harvesting, saving) live in `src/app/farming/` and are covered by unit tests, but nothing in the UI calls them yet.

## Scripts

| Command | What it does |
|---------|--------------|
| `npm start` | Dev server at `http://localhost:4200/` |
| `npm run build` | Production build into `dist/rx-farming/browser` |
| `npm run watch` | Development build that rebuilds on change |
| `npm test` | Unit tests in Chrome, watching for changes |
| `npm test -- --watch=false --browsers=ChromeHeadless` | One-off headless run |
| `npm test -- --watch=false --browsers=ChromeHeadless --code-coverage` | Headless run with a coverage report in `coverage/rx-farming/index.html` |

## Project layout

```
business/features/<TICKET>/   feature specs (requirement.md) — the source of truth
planning/<TICKET>/            analysis, requirements, design and task list per ticket
prompts/                      reusable task prompts
src/app/
  components/                 shared UI (toolbar)
  core/                       reusable components and helpers (@core/*)
  layouts/                    auth and game layouts
  modules/                    feature modules (auth, farm maps)
  farming/                    planting domain: model, logic, events, persistence, data
```

## The planting module

`src/app/farming/` is plain TypeScript with no Angular, DOM or clock dependencies, so it can be tested and reused anywhere.

- **Actions** (`PlantingService`): `till`, `plant`, `harvest`, `clearCrop` (withered only), `removeCrop` (any crop). Each returns `{ ok: true, value }` or `{ ok: false, reason }`.
- **Time** (`GrowthService.endDay()`): advances the calendar one day, grows watered crops, withers neglected or out-of-season ones and resets watering.
- **Watering** (`WateringService.waterAll()`): waters every living crop for free. The player cannot water by hand.
- **Environment** (`EnvironmentService.advance(ms)`): weather, time of day and the automatic watering countdown (`WATER_INTERVAL_MS` in `config/environment.config.ts`), which rain pauses while it waters 3 times as often. A day with rain is worth 3 days of growth. It holds no timer; the host drives it.
- **Data:** crops are defined in `src/app/farming/data/crops.json` (carrot, potato, tomato, cabbage, plus trees and vines). Add a crop by adding an entry; no code change is needed. Costs and season length are in `config/planting.config.ts`.
- **Events:** subscribe to the `EventBus` (`TileTilled`, `CropPlanted`, `PlotWatered`, `CropStageAdvanced`, `CropWithered`, `CropHarvested`, `CropCleared`, `DayEnded`).
- **Saving:** `serialize(grid)` and `load(data, grid, registry)` in `persistence/planting-save.ts`.

Minimal example:

```ts
import {
  CropRegistry, DEFAULT_CROPS, GrowthService, InMemoryCalendar, InMemoryInventory,
  InMemoryPlayerStats, PlantingService, PlotGrid, SeededRng, SimpleEventBus, WateringService,
} from '@farming/index';

const grid = new PlotGrid(8, 8);
const registry = new CropRegistry(DEFAULT_CROPS);
const inventory = new InMemoryInventory();
const stats = new InMemoryPlayerStats(100, 1);
const calendar = new InMemoryCalendar();
const bus = new SimpleEventBus();

const planting = new PlantingService({ grid, registry, inventory, stats, calendar, rng: new SeededRng(1), bus });
const growth = new GrowthService({ grid, registry, calendar, bus });

inventory.add('carrot_seed', 1);
planting.till(0, 0);
planting.plant(0, 0, 'carrot_seed');
new WateringService({ grid, bus }).waterAll();
growth.endDay();
```

## Troubleshooting

- **`ng` not found:** run `npm ci` first, and use the `npm` scripts or `npx ng ...`.
- **Port 4200 is busy:** `npx ng serve --port 4300`.
- **Tests cannot find Chrome:** install Google Chrome, or pick another browser with `--browsers=<name>`.
- **Console shows `NG0303`/`NG0304` during tests:** known noise from the existing component specs; it does not fail the run.

More on the Angular CLI: [Angular CLI documentation](https://angular.dev/tools/cli).
