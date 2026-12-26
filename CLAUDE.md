# RxFarming

Farm game built as an Angular app (`@angular/*` ^22, NgModule-based, zone.js, SCSS, Bootstrap 5), with a NestJS API for accounts and cloud saves (RXF-012). No ESLint/Prettier configured.

## Commands

The Angular app lives in `provisions/frontend/`; run these from there (`cd provisions/frontend`).

```bash
npm start                                   # ng serve → http://localhost:4200
npm run build                               # ng build → dist/
npx ng test --watch=false --browsers=ChromeHeadless --include='src/app/<area>/**/*.spec.ts'   # unit tests of the files touched (Karma + Jasmine)
```

`provisions/` is an npm workspace root (`packages/contracts`, `frontend`, `backend`) with the one `package-lock.json`; run `npm install` there, not in a workspace.

```bash
# from provisions/
npm run build:backend                       # contracts + backend → backend/dist
npm run test:backend                        # Vitest; Postgres is in-memory PGlite, no Docker needed
npm run db:generate -w @rxf/backend         # new Drizzle migration after editing backend/src/db/schema.ts
```

- `npm start` proxies `/api` to the backend on `http://localhost:3000` (`frontend/proxy.conf.json`); start it with `DATABASE_URL`, `AUTH_SECRET`, `APP_ORIGIN` set (`backend/.env.example`).
- After creating or editing code, run only the spec files it affects: the spec next to each changed file, plus the specs of code that uses it, passing one `--include` per file or glob (`--include` can be repeated). They must pass. Skip `--code-coverage` and the full suite to save time and resources; run them only when the user asks.
- `coverage/` and `dist/` are generated output; never commit or hand-edit them.

## Project layout

```
provisions/frontend/                        # the Angular app: package.json, angular.json, tsconfig*, karma.conf.js, scripts/, src/
provisions/backend/                         # NestJS 12 on Fastify, ESM: src/{auth,saves,db,config,health}, drizzle/ migrations, test/ e2e
provisions/packages/contracts/              # @rxf/contracts: API types and limits; `./schema` (Zod) for the backend only
business/features/<TICKET>/requirement.md   # source-of-truth feature specs (read before implementing a ticket)
business/mechanism/                         # game mechanism notes
planning/<TICKET>/                          # /vl:plan output: analysis, requirements, research, technical-design, tasks
prompts/                                    # reusable task prompts
provisions/frontend/src/app/
  components/      shared UI (toolbar)
  core/            reusable components + functions (@core/*)
  modules/         feature modules (auth, farm/maps/..., layouts/{auth,game}-layouts, warehouse)
  farming/         framework-agnostic planting domain (see below)
  audio/           ambience of season and weather, made with WebAudio (@audio/*)
  state/           UI state: Angular Signal stores (@state/*, see below)
```

## Conventions

- **Language/style:** TypeScript strict (`noImplicitReturns`, `noPropertyAccessFromIndexSignature`, `noImplicitOverride`). 2-space indent, single quotes in `.ts`, UTF-8, final newline, no trailing whitespace (`.editorconfig`).
- **Angular:** NgModule per component/feature (`*.module.ts`), components declared with `standalone: false`, `ChangeDetectionStrategy.Eager`, separate `.html` / `.scss` / `.spec.ts` files, selector prefix `app-`. New templates use the built-in control flow (`@for`, `@if`) with `track`.
- **Naming:** files `kebab-case.<kind>.ts` (`planting.service.ts`, `array.func.ts`); private members prefixed `_`; CSS classes use the existing `rxf--` / `rfx--` prefixes.
- **Imports:** use the path aliases in `tsconfig.json` (`@core/*`, `@farming/*`, `@modules/*`, `@components/*`, `@layouts/*`, ...) instead of deep relative paths across features.
- **Assets:** images live in `src/assets/{backgrounds,characters,icons,maps,tree}`.
- **HUD / popup / modal styling:** when a prompt mentions "HUD", "popup", "modal", dialog, banner, toolbar or notice, read `.claude/rules/hud-modal-style.md` first and follow it (two looks: HUD pixel cream vs BoldKit modal, shared tokens, z-index scale, accessibility).
- **Comments:** only for non-obvious intent; mark unresolved spec questions as `// TODO(spec): <question>`.

## UI state (`src/app/state/`)

- UI state lives in Angular Signal stores, not in component fields: `InventoryStore` (implements the `Inventory` port), `WarehouseStore` (seeds and produce, derived from it), `EnvironmentStore`, `FarmUiStore` (tool, selected seed, open dialog), `PlayerStore`. No NgRx or Akita.
- Stores keep their signals private and expose them through methods (`store.weather()`), never as public fields; they change only through their methods. Derive with `computed`, never copy.
- Folders: `state/{farm,player,animals,shop,warehouse}` (`player` also holds the session and cloud save; `animals` holds livestock, Sea Bay and the water regions).
- `FarmUiStore.view()` is one read-only snapshot of the farm UI; an `effect` that follows a single field wraps it in its own `computed`. The livestock, aquaculture and Sea Bay stores take player actions as commands: `store.run({ kind: 'feed', ... })` (`runLivestockAction` / `runAquaAction` / `runSeaAction`).
- `GAME_STATE_PROVIDERS` is provided by `GameLayoutsComponent`: one running game, shared by every screen inside. `FARM` is the injection token of the farming domain; `GameSessionService` runs the clock.
- Plots, growth and per-frame values never go into a signal: `PlotGrid` stays the single store and the renderer reads it through the event bus.
- The Pixi loop, the clock and hover run outside the Angular zone. Subscribe to hover with `renderer.on('tileHover')`, never through a template output, which would schedule change detection.

## Farming domain (`src/app/farming/`, ticket RXF-001)

Pure TypeScript, no Angular/DOM/time/`Math.random`. Rules to keep:

1. **Data-driven:** crop values live in `data/crops.json` and `config/planting.config.ts`. Never hardcode crop ids, costs or day counts in logic; adding a crop must need zero code changes. Trees reuse `data/crop-prototypes.json` (`tree`, `fruit_tree`, `herbaceous_plant`, `banana_plant`, `coconut_plant`, `rice_plant`, `sugarcane_plant`, `climbing_plant`, `tomato_plant`): a new tree is a `crops.json` entry with `"prototype": "<form>"` plus only what differs (ids, `visual.keyPrefix`, `visual.fruit.fruitId` and `ripeness`); objects deep-merge, arrays replace, and stage `spriteKey`s default to `<keyPrefix>_<stageName>`. Real-plant looks come from species traits (`visual.trunk.style` woody|stem|vine|cane, `visual.canopy.shape` round|oval|fronds|bush|blades|vines, `visual.fruit.shape` round|pear|crescent|bunch|coconut|panicle|stalk), drawn in `render/assets/tree/tree-texture-factory.ts` (herbaceous stem/fronds/bunch parts in `render/assets/plant/herbaceous-painter.ts`; climbing plants, described by `visual.support`, `vine`, `leaf` and `flower`, in `render/assets/plant/vine-painter.ts`, `vine-leaf-painter.ts`, `vine-fruit-painter.ts` and `cactus-painter.ts`); see `.claude/rules/fruit-tree.md`, `.claude/rules/herbaceous-plant.md` and `.claude/rules/climbing-plant.md`.
2. **Ports + injection:** logic depends on `Inventory`, `PlayerStats`, `Calendar`, `Rng`, `EventBus` interfaces (`ports/ports.ts`) via constructor injection; in-memory implementations live in `ports/in-memory.ts`.
3. **Single store:** `PlotGrid` owns plot state; views read, services mutate.
4. **Results, not exceptions:** player actions return `ActionResult`; validate everything first, mutate only after all checks pass (a failed action changes nothing).
5. **Events:** logic emits `PlantingEvent`s on the bus and never imports UI/audio/quests.
6. **Time:** growth advances only through `GrowthService.endDay()`, which calls `Calendar.advanceDay()` once. Plots are processed row-major (y, then x).
7. **Serializable:** all state is plain JSON; saves go through `persistence/planting-save.ts` (versioned, repaired on load, never crash on bad data).
8. **Decisions already made (RXF-001):** watering is automatic only (RXF-005): `EnvironmentService` runs `WateringService.waterAll()` every `WATER_INTERVAL_MS`, free of energy, skipping withered crops; rain (`rainWeathers`) pauses that countdown and waters `rainWateringRate` (3) times as often instead, and a day on which it rained is worth `rainGrowthDays` (3) days of growth for watered crops, times the rate of the season (`WeatherSource.growthDays`), and there is no player watering action; storms (RXF-009): `stormy` starts only when a day starts and lasts `StormConfig.durationDays` whole days, floods all soil (counts as watered), and once, when it starts, `StormService` (`weather/storm.service.ts`) picks `round(n × rate)` living crops of each type (`StormConfig.deathRate`, or a crop's optional `stormDeathRate`), which wither one at a time in real time (`firstDeathMs`, then `deathGapMs` apart, through `EnvironmentService.advance`; the rest at the end of the day); regrow uses `daysToRegrow` via `requiredDaysOverride`; grid size and tillable flags are `PlotGrid` constructor params.
9. **Seasons (RXF-011):** `SeasonManager` (`season/season-manager.ts`) is the `Calendar`: 15 days per season, `DayChanged` / `SeasonChanged` on the bus. All rule numbers per season are in `config/season.config.ts`, pests in `config/pest.config.ts`; the look is `render/config/season-look.config.ts`, the sound `audio/ambience.config.ts`. Weather is one per day, rolled a day ahead (`forecast`). Growth of a day = season × weather × `preferredSeasons` × pests, in fractions of a day. Nets (`StormCoverService`) save crops from the storm of the next day. Save version is 4 (adds the unlocked land blocks; each unlocked 8×8 block is a field of tilled soil, see `land/plot-block.service.ts`).
10. **Out of scope until a new ticket:** fertilizer, greenhouse, other weather effects on crops other than rain (watering and growth, RXF-005), storms (RXF-009) and the fruit set (a crop's optional `fruitSet`: clusters such as banana bunches, `min`..`max` rolled by `crops/fruit-set.ts` when the crop ripens, shifted by season and weather, stored as `CropInstance.fruitCount`; harvest yields `fruitCount * perFruit` instead of `yield`), UI screens/rendering, crafting. Extension hooks (`GrowthModifier`, `YieldModifier`) exist; do not implement features through them yet.

## Sea Bay farm (`src/app/aquaculture/sea-farm/`, ticket RXF-016)

- Pure TypeScript like the farming domain, on the aquaculture clock of RXF-015 (5 s ticks, hashed randomness, offline catch-up). Species are data: `data/seafood.json` over `data/seafood-prototypes.json`, merged like the crops; numbers in `config/sea-farm.config.ts`.
- Models are stateless, one per species, from `SeafoodFactory.create(speciesId)`: Seafood > Crustacean > Shrimp / Crab, plus Fish, Cephalopod, Shellfish. A species with behaviour of its own registers a subclass under its `model` name; others need data only.
- `SeaFarmStore` (`@state/animals/sea-farm.store`) runs it and is saved as the `sea` field of the shop save; `SeaUiStore` (tool, dialog, Underwater View) is provided by the Sea Bay page. Its art is in `aqua-shared/art/seafood-painter.ts`; the Underwater View is a canvas scene (`sea-bay/underwater/underwater-scene.ts`) run outside the zone.

## Aqua Store (`src/app/aquaculture/store/`, ticket RXF-017)

- One store for every water region, buying and selling only: `buildGoods` / `planCheckout` / `buildSellRows` are pure; `AquaShopStore` (`@state/animals/aqua-shop.store`) holds the cart and runs each line through `SeaFarmStore` or `AquacultureStore`. Checkout is all or nothing. Numbers in `store/aqua-store.config.ts` (sell-back 50%).
- `app-aqua-store` (`AquaSharedModule`) reuses the farm Store's dialog and `rxf--shop-*` styles. Pond / Offshore seed stock is `AquaState.juveniles`, used before paying when a plot is stocked.

## Player level (`src/app/player/`, ticket RXF-019)

- Pure TypeScript: the curve (`xpToNextLevel`, `addXp`, `clampProgress`) and `unlocksBetween`. Bands, highest level (200) and start level are data in `player/config/level.config.ts`; never hardcode them.
- `PlayerStore` owns level and XP; every part awards XP through `gainXp`. Unlock checks read `PlayerStore.unlockLevel()`, never `state().level` (the demo farm, `GameModeConfig.unlockAll`, opens everything). The farming domain gets it through `PlayerStoreStats` (`@state/player/player-stats.adapter`).
- `LevelUnlockService` lists what each level opens from the content; `app-hud-level-up` announces level-ups.

## Backend and cloud save (RXF-012)

- The backend stores saves but does not trust them: it checks size, schema and version only. Server checks of money, items and crops are RXF-013; never make game logic depend on the server before then.
- Better Auth owns `/api/auth/*` (httpOnly cookie session); other routes are Nest controllers under `/api`, guarded by `SessionGuard`.
- Writes use the revision: `If-Match: "<n>"` to update, `If-None-Match: *` to create; a stale one gets `409` with the current save.
- The frontend talks to it through `ApiClient` (`@core/api`, on `fetch`), never `HttpClient`. `CloudSaveService` follows the local saves (`LOCAL_SAVE_LISTENER`); local saving must keep working with the server down.
- Imports inside `backend/src` end in `.js` (NodeNext).

## Testing

- Jasmine specs sit next to the source as `*.spec.ts`; shared fixture is `farming/testing/farming-test-kit.ts`. Exception: `src/app/render/` keeps code and tests apart: specs live in `render/tests/<area>/` (same area names as the code: `assets`, `core`, `layers`, `trees`, `util`) and shared kits in `render/tests/kits/`; import code through `@render/*`.
- Use the injected `SeededRng` and `InMemoryCalendar`; no real time or unseeded randomness in tests.
- Every spec edge case in `business/features/<TICKET>/requirement.md` needs its own named `it`.
- `src/app/farming/**` must keep ≥ 90% line coverage (configured in `karma.conf.js`); it is checked only when the user asks for a coverage run.
- Existing component specs print NG0303/NG0304 console noise; that is known and not a failure.

## Workflow

- Feature work follows `/vl:plan` → `/vl:clarify` → `/vl:implement` → `/vl:test` → `/vl:review` → `/vl:verify`, with artifacts in `planning/<TICKET>/`. `tasks.md` is the execution list; tick tasks as they finish.
- Tracker is `none`: the brief is `business/features/<TICKET>/requirement.md`, not Jira.
- Read the existing code and match its conventions before adding files; keep changes surgical and don't refactor unrelated components (`CroplandComponent` still holds hardcoded demo state).
- This is a Windows machine; use PowerShell syntax for shell commands.
