# RXF-010 tasks

Run the unit tests after each step; they must stay green.

## 0. Before code

- [ ] T0 Answer Q1 to Q4, then write `business/features/RXF-010/requirement.md` and update RXF-005 §4

## 1. Extract, no change in behaviour

- [ ] T1 `FarmActionsService` with spec; `GardenComponent` uses it and keeps the dev cheats
- [ ] T2 `FarmCanvasComponent`: `ready` and `failed` outputs, dev flags off by default, `hasQueryFlag` in `@core`
- [ ] T3 `FarmStageComponent` with spec; `GardenComponent` becomes stage plus dev tools

## 2. Routes and shared state

- [ ] T4 `FARM_START` and `FarmUiStore.reset()`, with specs
- [ ] T5 `GameShellComponent` with the shared providers; the existing layout moves to `/dev`
- [ ] T6 `dev.routes.ts`, `dev.routes.prod.ts` and the replacement in `angular.json`

## 3. Session

- [ ] T7 Pause reasons, `status`, `viewReady()` and `viewFailed()`, with specs (edge cases 1 to 4, 10)
- [ ] T8 End of day, with specs (edge cases 5 and 6)

## 4. Game mode

- [ ] T9 `NoticeStore`, `actionMessage` and `GameNoticeComponent`, with specs (edge cases 8 and 9)
- [ ] T10 `cropHint` and the crop tooltip, with spec: no change detection while hovering
- [ ] T11 `PlayerFarmComponent`, with spec (edge case 7)
- [ ] T12 `GameModeLayoutsComponent`: HUD and the loading, paused and failed states, with spec
- [ ] T13 `ToolbarComponent.storeEnabled`, with spec

## 5. Verify

- [ ] T14 Integration specs:
  - [ ] Each route opens the right layout, and `/dev` redirects in the production routes
  - [ ] `/game` has no dev element in the DOM, also with `?gallery&perf`
  - [ ] Choose a seed, till, plant, let days pass on a fake clock, harvest, see it in the warehouse
  - [ ] A failed action shows a message and leaves plots and stock as they were
  - [ ] Moving between `/game` and `/dev` keeps the farm
- [ ] T15 `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage` is green, `src/app/farming/**` at 90% or more
- [ ] T16 `npm run build` succeeds, and `dist/` contains none of "Dev: plant mature", "Dev: start storm", "Next day" or the `'gallery'` URL flag
- [ ] T17 Check both modes in the browser: desktop, phone size, touch, resize, hidden tab, lost focus
- [ ] T18 Update `CLAUDE.md`: layouts, who provides the state, `/dev`
