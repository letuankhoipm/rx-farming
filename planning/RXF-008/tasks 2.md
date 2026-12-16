# RXF-008: Tasks

- [x] T1 Pure functions `formatNumber`, `formatShortNumber`, `percentOf` in `@core/functions/number.func.ts`, with spec
- [x] T2 Coin icons, 16x16 pixel art, in `assets/icons/currency`
- [x] T3 `PlayerHudState`, `PlayerHudService`, `DemoPlayerHudService`, `currency.config.ts`
- [x] T4 `HudCurrencyComponent` and `HudXpBarComponent`, with specs
- [x] T5 `HudResourcesComponent` and module, with spec
- [x] T6 Mount in `GameLayoutsComponent`; move "Next day" below the HUD
- [x] T7 Build and unit tests
- [x] T8 Check in the browser: desktop, tablet, mobile

Verified on 2026-12-15 on a copy of commit 3422fb3 plus the RXF-008 files, because unfinished, unrelated edits in `farming/` and `render/` kept the working tree from compiling. Two specs fail with and without this change: `PlantingService plant plants a seed on a tilled tile` and `FloodRenderer recedes from the growing level to a puddle once the rice can be harvested`.
