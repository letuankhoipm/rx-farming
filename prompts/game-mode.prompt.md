/vl:plan RXF-0XX

Task: Add a "Game Mode" layout that behaves like a real player session

Goal

The project already has a dev mode layout (debug/inspection oriented). Add a separate game mode layout that looks and behaves exactly like what a real player would experience: a clean, immersive, player-facing UI with no developer tooling, and with all interaction going through the same paths a player would use.

Dev mode must keep working unchanged. Both layouts must share the same game state and the same farming domain, and differ only in presentation and available controls.

Step 0 — Read before designing (do not skip)

src/app/layouts/ (especially game-layouts and the current dev-mode layout) and how they are routed.

GameLayoutsComponent, GAME_STATE_PROVIDERS, GameSessionService, the FARM token.

src/app/state/ stores: InventoryStore, WarehouseStore, EnvironmentStore, FarmUiStore, PlayerStore.

src/app/components/ (toolbar), src/app/modules/ (farm/maps, warehouse), and src/app/render/ (Pixi renderer, event bus, tileHover).

business/mechanism/ and the relevant business/features/*/requirement.md for what a player can actually do.

List which parts of the dev layout are developer-only (debug panels, time controls, spawn/cheat tools, state inspectors, FPS/grid overlays, etc.) and which are real player features. Put this list in the plan.

Requirements

1. Layout and routing

Create a game-mode layout as its own module/component following project conventions (NgModule, standalone: false, ChangeDetectionStrategy.Eager, separate .html/.scss/.spec.ts, app- selector prefix, rxf-- CSS prefix).

Route it separately from dev mode (e.g. /game for players, /dev for the existing layout). Propose the routing change in the plan; do not break existing routes.

Dev-only layout/routes must be easy to exclude from production (route guard or environment flag). Propose the approach and justify it.

Reuse GAME_STATE_PROVIDERS / the same stores; do not duplicate state or create a second game instance. Extract any shared pieces from the dev layout into shared components instead of copy-pasting.

2. Player-facing UI only

Full-viewport game canvas, responsive on resize, no dev panels, overlays or console-style output.

HUD limited to what a player should see: tool/seed selection (toolbar), inventory/warehouse access, player stats (e.g. energy, money), time/day and weather indicators, and any dialogs the real game uses.

Hover feedback must be player-appropriate (e.g. a tile highlight or crop tooltip), not debug data such as plot coordinates, internal ids or raw state. Subscribe via renderer.on('tileHover') outside the Angular zone; never through a template output.

Include sensible states: loading/initializing, game ready, paused.

3. Real-player behavior (no shortcuts)

All state changes go through the same public actions a player uses (select tool → select seed → act on a tile → harvest → open warehouse). Never mutate stores or PlotGrid directly from the layout.

Time runs only via GameSessionService at normal game speed. No skip-day, speed-up, force-weather, instant-grow, free-items or reset buttons in game mode.

Respect the domain rules: failed actions return ActionResult and change nothing; surface the failure to the player in a friendly way (message/toast/feedback), not as a raw error.

Pause the clock when the tab is hidden or the window loses focus, and resume cleanly afterward. Confirm how GameSessionService supports this; if it does not, propose a minimal addition.

Support the input methods a player expects: mouse, touch, and keyboard shortcuts if the game already defines them. Do not invent new gameplay.

3b. Performance

The Pixi loop, clock and hover stay outside the Angular zone.

Per-frame values, plots and growth never go into signals; PlotGrid stays the single store and the renderer reads it via the event bus.

Derive UI values with computed; do not copy state.

Constraints

Keep changes surgical. Do not refactor unrelated components (e.g. CroplandComponent demo state) and do not change src/app/farming/ unless strictly necessary. If a domain change is needed, call it out in the plan first.

TypeScript strict, 2-space indent, single quotes, path aliases (@core/*, @farming/*, @state/*, @render/*, @layouts/*, @components/*, @modules/*) instead of deep relative imports.

Mark unresolved questions as // TODO(spec): <question> and list them in the plan for /vl:clarify.

Use PowerShell syntax for any shell commands.

Testing and verification

Add specs next to the new source (*.spec.ts). Use the injected SeededRng and InMemoryCalendar from farming/testing/farming-test-kit.ts; no real time or unseeded randomness.

Cover at least: game layout renders without any dev-only elements; dev controls are absent from the DOM; a player action flow (select tool/seed → act → state updates through the stores); a failed action shows player feedback and changes nothing; clock pauses/resumes on visibility change; routing resolves to the right layout.

Run npx ng test --watch=false --browsers=ChromeHeadless --code-coverage and keep it green (NG0303/NG0304 noise is known and not a failure). src/app/farming/** coverage must stay ≥ 90%.

Run npm run build and confirm it succeeds.

Deliverables

planning/RXF-0XX/: analysis, requirements, technical design (layout structure, routing, shared vs. dev-only split, state wiring) and tasks.md as a tickable list.

A short list of open TODO(spec) questions for /vl:clarify.

After approval, implementation via /vl:implement and tests via /vl:test.

Acceptance criteria

Opening the game-mode route shows a clean player UI with zero developer tooling.

A player can complete the core loop (choose tool/seed, plant, wait through real-time growth, harvest, open warehouse) using only visible UI.

No cheat/time-manipulation controls exist in game mode.

Dev mode behaves exactly as before.

Both layouts share one game state and the same domain; no duplicated logic.

Tests and build are green.