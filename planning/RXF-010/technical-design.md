# RXF-010 technical design

Assumes the defaults in [requirements.md](requirements.md) §6. Nothing in `src/app/farming/` changes.

## 1. Structure

```
AppRoutingModule
└─ '' GameShellComponent              NEW  GAME_STATE_PROVIDERS, PlayerStore, <router-outlet>
   ├─ game  GameModeLayoutsComponent  NEW  HUD, status overlay, messages
   │        └─ grass-land  PlayerFarmComponent  NEW  stage + crop tooltip
   └─ dev   GameLayoutsComponent      existing
            └─ grass-land  GardenComponent      existing: stage + dev tools

FarmStageComponent   NEW, shared: canvas, env-control, toolbar, dialogs, hover highlight, weather
FarmActionsService   NEW, shared: what a click on a plot does
```

| Part | Location |
|---|---|
| Shell, dev routes | `layouts/game-shell/` |
| Game-mode layout | `layouts/game-mode-layouts/` |
| Player screen | `modules/farm/views/maps/player-farm/` |
| Shared stage | `modules/farm/components/farm-stage/` |
| Message component | `components/game-notice/` |
| `FarmActionsService`, `NoticeStore` | `state/` |
| `actionMessage()`, `cropHint()`, `hasQueryFlag()` | `core/functions/` |

## 2. Keeping dev mode out of production

`dev.routes.ts` holds the lazy `/dev` route. `angular.json` replaces it in production with `dev.routes.prod.ts`, which only redirects to `/game`, next to the existing `environment.ts` replacement.

| Option | Verdict |
|---|---|
| **File replacement** | Chosen. Nothing imports the dev module, so it is not built. Can be checked by searching `dist/` |
| `canMatch` guard with `isDevMode()` | Hides the route but still ships the code |
| `environment.production ? [] : [...]` | Depends on the bundler removing the branch |

This removes every dev control and the URL flags. A little code that nothing can reach still ships, because shared files import it: the gallery and FPS overlay (`FarmRenderer`), the crop samples (`farm.token.ts`) and `startStorm()`. Removing it would mean changing the renderer and the stores, so it stays.

## 3. State

- **Shared game:** `GAME_STATE_PROVIDERS` moves from `GameLayoutsComponent` to `GameShellComponent`, and `PlayerStore` from `GameLayoutsModule` to the shell. The stores stay as they are.
- **How the farm starts:** a new optional token `FARM_START` (`'samples' | 'empty'`). The shell sets it from the data of the opened route. Without it `createFarm()` behaves as now, so existing specs keep working. `'empty'` is `createDemoFarm({ withExampleTrees: false })`.
- **`FarmUiStore.reset()`:** puts everything away when game mode opens, so no dev switch carries over. The player starts without the cursor tool, as production does today, so a click tills.
- **`NoticeStore`:** the latest message as `{ id, text }`. The id lets the same message show twice.

## 4. `GameSessionService`

```ts
start(options?: { endDayAtMidnight?: boolean; pauseOnBlur?: boolean; waitForView?: boolean }): void
viewReady(): void
viewFailed(): void
readonly status: Signal<'loading' | 'running' | 'paused' | 'failed'>
```

- `GameLayoutsComponent` still calls `start()` without options, so dev mode behaves as before. Calling `start` again replaces the options.
- The service keeps a set of pause reasons (`loading`, `hidden`, `blur`). The clock runs only while the set is empty.
- `blur` and `focus` are listened to on `window`, outside the zone. `document.hasFocus()` gives the first value.
- **End of day:** on the first tick at which the clock reads 23:59, or has wrapped past midnight, the service calls its own `endDay()`, which resets the clock to 06:00. It does not wait for midnight because the weather also changes there, one tick earlier. Rain starting in that tick would mark the whole day as rainy and triple its growth.

## 5. Actions

`FarmActionsService.act(x, y)` holds the rules now in `GardenComponent.onTileClick`, without the cheats. It returns the `ActionResult`, or `null` when there was nothing to do. It adds one UI-only reason, `NO_SEED_SELECTED`. `harvestAll()` and `confirmRemoval()` move there too.

| Screen | On a click |
|---|---|
| Player | `act()`, then `NoticeStore.show(actionMessage(...))` if it failed |
| Dev | Dev planting or the free seed first, then `act()`; failures stay silent as today |

`actionMessage` is a `Record` over every reason, so a new `FailureReason` does not compile until it has a text.

## 6. View

- `FarmCanvasComponent` gets `ready` and `failed` outputs. Its `showGallery` and `showPerf` default to `false`; `GardenComponent` passes the URL flags in.
- `FarmStageComponent` has no dev code. `GardenComponent` places its dev buttons next to it.
- The tooltip subscribes with `renderer.on('tileHover')` outside the zone and writes to its element directly: no signal, no change detection. It reads the plot at that moment and copies nothing.
- `ToolbarComponent` gets `storeEnabled = true`; game mode passes `false`.
- The Pixi view keeps moving while the window is unfocused; only the game clock stops.

## 7. Changed existing files

`app-routing.module.ts`, `angular.json`, `game-layouts.{component,module}.ts`, `garden.component.{ts,html}`, `garden.module.ts`, `farm-canvas.component.ts`, `toolbar.component.{ts,html}`, `state/{index,farm.token,farm-ui.store,game-session.service}.ts`.

Some specs move with their code: remove, harvest-all and canvas tests go from `garden.component.spec.ts` to the action and stage specs, with the same assertions. `game-layouts.component.spec.ts` gets its session from the shell.

## 8. Risks

| Risk | Answer |
|---|---|
| Splitting `GardenComponent` changes dev mode | Extract first, with green tests, before adding game mode |
| `/game` now shows the player screen in development | Intended; bookmarks for the dev tools change to `/dev` |
| Nobody can wait hours to test the loop | Specs move a fake clock. The manual check plays the start and the end of a day, then the rest is covered by specs |
