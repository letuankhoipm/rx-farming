# Task: Catalogue (in-game encyclopedia)

Follow the project workflow, starting with `/vl:plan`, and save the artifacts in `planning/RXF-014/`.
The new ticket is RXF-014 (RXF-013 is taken by server-side checks; change it if needed). Tracker is `none`, so write the brief `business/features/RXF-014/requirement.md` first if it does not exist.

## 1. Goal

Add a **Catalogue**: a read-only book that explains everything in the game to the player. It opens from a new **Catalogue** tool in the toolbar and has four tabs:

1. **Plants**: every crop in `crops.json`, split into the same sub-tabs as the seed picker (Tree, Vine, Plant, Decor). Each item opens a detail page.
2. **Items**: every fertilizer and pesticide in the shop catalogue, in Fertilizer / Pesticide sub-tabs. Same list + detail pattern as Plants.
3. **Weather**: the four seasons and the five weather types, and how each one affects crops.
4. **Animals**: pests (worms, bugs) now; livestock (cattle) later, with an empty "coming soon" section until then.

The catalogue only shows information. It never changes game state, and it lists everything in the game, not only what the player owns.

## 2. Read first

- `CLAUDE.md` and `.claude/rules/hud-modal-style.md` (modal look, tab bar, z-index, accessibility). The book is a **modal**, so it follows the modal rules.
- Toolbar: `src/app/components/toolbar/toolbar.component.ts` (`ToolId`, `TOOLS`, `run()`, `isActive()`), its spec, and `src/assets/icons/toolbar/`.
- Hotkeys: `src/app/settings/hotkey.config.ts` (`tool.*` actions, `Digit1`..`Digit7` are taken) and `hotkey.store.spec.ts`.
- Dialog state: `src/app/state/farm-ui.store.ts` (`FarmDialog`, `openDialog`, `toggleInventory`, `shortcutsEnabled`).
- Where dialogs are mounted and wired to the toolbar: `src/app/modules/farm/views/maps/garden/garden.component.{html,ts}` and `garden.module.ts`.
- Patterns to copy, not reinvent:
  - Tabbed modal with grid of cards: `src/app/components/seed-picker-modal/` and `src/app/modules/inventory/` (tablist keyboard handling, `crop-card` mixins, fixed panel height).
  - Plant grouping: `src/app/core/functions/seed-group.func.ts` (`SEED_GROUPS`, `seedGroupOf`). Reuse it so Plants matches the seed picker exactly, including its open `TODO(spec)` about banana/coconut/tomato.
  - Plant picture: `src/app/components/seed-icon/` and `src/assets/icons/crops/<cropId>.png`.
  - Supplies: `src/app/modules/shop/shop-catalog.json` + `shop-catalog.func.ts` (`SHOP_CATALOG`, `growDaysOf`), `src/assets/icons/supplies/`.
  - Sell prices: `src/app/modules/warehouse/sell-price.config.ts`.
- Rule numbers (the catalogue must read them, never copy them):
  - Crops: `farming/data/crops.json`, `crop-prototypes.json`, `farming/model/types.ts` (`CropDefinition`: `stages`, `seasons`, `preferredSeasons`, `regrow`, `yield`, `fruitSet`, `stormDeathRate`, `ornamental`, `requiredFarmingLevel`, `maxWitherDays`), `config/planting.config.ts`, and the `CropRegistry` behind the `FARM` token.
  - Seasons: `config/season.config.ts` (`growthRate`, `pestRate`, `weatherChances`, `calmWeather`, `heat`, `offSeasonGrowthRate`), 15 days per season in `season/season-manager.ts`.
  - Weather: `config/environment.config.ts` (rain: `rainWateringRate`, `rainGrowthDays`), `config/weather.config.ts` (`StormConfig`: `durationDays`, `deathRate`), nets in `weather/storm-cover.service.ts`.
  - Pests: `config/pest.config.ts` (`spawnChance`, `growthRate`, `daysToWither`, `removeEnergyCost`) and `pests/pest.service.ts`.
- Icons already there: `src/assets/icons/env/` (`spring|summer|autumn|winter|sunny|cloudy|rainy|stormy|snowy.png`).
- i18n: `src/app/settings/i18n/translations.{en,vi}.ts` (see the `inv.*` keys) and the `crop.<id>` keys used by `displayName`.

## 3. Toolbar entry

- Add `'catalogue'` to `ToolId` and a `TOOLS` entry after Inventory: label "Catalogue", icon `/assets/icons/toolbar/tool-catalogue.svg` (new pixel icon in the style of the other toolbar SVGs, e.g. an open book).
- Add hotkey action `tool.catalogue`, default `Digit8`, label key `action.tool.catalogue` (en + vi), rebindable like the others.
- Add `'catalogue'` to `FarmDialog` and a `toggleCatalogue()` in `FarmUiStore` like `toggleInventory()`. The button is active (`aria-pressed`) while the book is open; pressing it again closes the book.
- The button is disabled while the shop is open, like the other tools.
- The toolbar grows to 8 buttons: check it still fits at 429.98px and 359.98px (`.claude/rules/hud-modal-style.md` §3) and adjust the toolbar breakpoints if it overflows.

## 4. Book design

- Markup is the standard Bootstrap modal from the style rule (`modal-backdrop`, `modal d-block rxf--catalogue`, `role="dialog"`, `aria-modal`, `aria-labelledby`), `modal-xl modal-dialog-centered`, z-index 1060 like the other game modals.
- Skin it as a book using the existing tokens and mixins only (no new hex values):
  - Cover/border: `farm.pixel-frame` or `.rxf--pixel-wood` look.
  - Pages: cream `--hud-bg`, text `--hud-text`, edges `--hud-edge`, a spine line down the middle.
  - Tabs are bookmark ribbons sticking out of the top edge of the book, using the tab colours of the style rule (`--bk-secondary`, active `--bk-primary`, lowered 2px).
  - No rounded corners, one font (`var(--app-font)`).
- Layout:
  - ≥ 768px: two-page spread. Left page = sub-tabs + item grid; right page = detail of the selected item (or a short intro of the tab when nothing is selected).
  - < 768px: one page. Tapping an item replaces the grid with the detail page, which has a Back button.
- Fixed page height (e.g. `min(70vh, 560px)`) so the book does not change size between tabs; each page scrolls on its own.
- Optional page-turn animation when switching tabs or items (≤ 300ms), turned off under `prefers-reduced-motion`.
- Close with ×, backdrop click and Escape. Escape on a phone detail page goes back to the grid first, then closes. Opening the book does not pause the game (RXF-010); game shortcuts are off while it is open (already true through `FarmUiStore.dialog`).
- Reopening restores the last tab and selected item for the session (not saved).

## 5. Tab content

All text and numbers come from data or config. A new crop in `crops.json`, a new supply in `shop-catalog.json` or a changed config value must show up in the catalogue with **zero code changes**.

### 5.1 Plants

- Sub-tabs from `SEED_GROUPS` via `seedGroupOf` (Tree, Vine, Plant, Decor), each with its item count; empty sub-tabs are hidden. Grid cards reuse the `crop-card` look: picture (`app-seed-icon`) + name.
- Detail page:
  - Large illustration (the crop icon at an integer scale, `image-rendering: pixelated`). If an icon is missing, fall back like `app-seed-icon` does.
  - Name, group, short description (`crop.<id>.desc` i18n key; `// TODO(spec)` for who writes the texts, fall back to no description).
  - Growth: each stage with its days, total days to harvest (`growDaysOf`), regrow days and max harvests when `regrow` is set.
  - Seasons it can grow in, preferred seasons (with season icons), and the off-season growth rate.
  - Harvest: yield, or fruit set range (`fruitSet.min`..`max` × `perFruit`) when the crop has one; the harvested item.
  - Economy: seed price (shop catalogue, `DEFAULT_SEED_PRICE` fallback), sell price of the harvest, required farming level.
  - Risks: storm death rate (crop's `stormDeathRate` or `StormConfig.deathRate`), days before it withers.
  - Decor items show only what applies to them (no harvest/economy rows that make no sense).

### 5.2 Items

- Sub-tabs Fertilizer / Pesticide (reuse `SupplyTab` / `SUPPLY_TABS`), listing **every** catalogue entry, not only stock (unlike `buildSupplyGroups`).
- Detail page: bag picture (or colour swatch when there is no `image`), localized name, effect, kind, duration in days, uses per bag, shop price.
- `// TODO(spec)`: fertilizers cannot be used on crops yet (`inv.notYet`). Should the catalogue say "coming soon" on them?

### 5.3 Weather

- Two sections, Seasons and Weather, as cards with the `env/` icons.
- Season detail: length in days, growth rate, pest rate, weather chances (listed as percentages), calm weather, summer heat rule (`heat`: which weathers, waterings needed, dry growth rate).
- Weather detail, generated from config:
  - Sunny / cloudy: normal growth; sunny counts for the summer heat rule.
  - Rainy: waters `rainWateringRate`× as often and pauses the watering timer; a rainy day is worth `rainGrowthDays` days of growth for watered crops.
  - Stormy: starts only at the start of a day, lasts `StormConfig.durationDays` days, floods all soil, kills `deathRate` of each crop type; nets save crops from the next day's storm.
  - Snowy: describe only what the rules actually do (check `season.config.ts` / `EnvironmentService`); `// TODO(spec)` if snow has no rule of its own.
- Phrase effects as readable sentences with numbers from config, e.g. "Crops grow ×1.3 faster", not raw field names.

### 5.4 Animals

- Section **Pests**: one card per pest kind the game has. Today `PestConfig` describes one generic pest, so show one entry (worms/bugs) with: daily spawn chance, how it is multiplied by each season's `pestRate`, growth slowdown (`growthRate`), days before the crop withers, energy to remove by hand, and which pesticide kills it (from the shop catalogue).
  `// TODO(spec)`: should worms and bugs be separate entries now, with their own pictures, or wait until pests have kinds in data?
- Section **Livestock**: an empty "Coming soon" state. Build the section from a list so cattle can be added later as data only.

## 6. Technical requirements (follow CLAUDE.md)

- New feature module `src/app/modules/catalogue/`: `CatalogueModule` + `CatalogueComponent` (`app-catalogue`, `standalone: false`, `ChangeDetectionStrategy.Eager`, separate `.html` / `.scss` / `.spec.ts`). Split detail views into child components if the template grows (`app-catalogue-plant-detail`, ...). Add a `@modules/catalogue` import path only if the alias pattern needs it.
- Pure view-model builders in `catalogue-entry.func.ts` (with spec): turn `CropRegistry`, `SHOP_CATALOG`, `SeasonConfig`, `StormConfig`, environment and `PestConfig` into plain `CatalogueEntry` objects. The component only renders them.
- **No changes in `src/app/farming/`** for this feature; read the domain through the `FARM` token and the configs.
- Mount the component in `garden.component.html` next to `app-inventory`, driven by `FarmUiStore.dialog() === 'catalogue'`.
- All UI text in `translations.en.ts` and `translations.vi.ts` under `cat.*`; numbers formatted with the current locale.
- Templates use `@if` / `@for` with `track`; CSS classes `rxf--catalogue-*`; SCSS imports partials with `@use '../../../styles/...'`.
- Accessibility (rule §7): `role="tablist"` / `tab` / `tabpanel` with arrow keys for both main tabs and sub-tabs, `aria-selected`, `aria-controls`, roving `tabindex`; cards are buttons with an accessible name; decorative images `alt=""` + `aria-hidden`; detail illustration has a real `alt`; visible `:focus-visible`; focus moves to the detail heading when an item opens and back to its card when the detail closes.

## 7. Out of scope

Unlocking/discovering entries (everything is visible), using or buying items from the catalogue, livestock mechanics, new pest kinds or weather rules, any change to `src/app/farming/`, saving catalogue state, refactoring `CroplandComponent` / `GardenComponent` beyond mounting the dialog.

## 8. Tests (Karma + Jasmine, one named `it` per case)

- Toolbar: the Catalogue button exists with its key cap, `Digit8` presses it, it toggles the book, it is disabled while the shop is open, `aria-pressed` follows the open state.
- `FarmUiStore.toggleCatalogue()` opens/closes and turns shortcuts off; it closes another open dialog.
- Builders: every crop in the registry appears exactly once in the right group; a crop added to a test registry appears with no code change; stage days and total days match `growDaysOf`; regrow, fruit set and storm death rate rows appear only when set; decor has no harvest rows; supplies list all catalogue entries even with zero stock; season and weather numbers match the config objects; missing icon/description does not break.
- Component: tabs and sub-tabs switch with click and arrow keys; empty sub-tabs hidden; selecting an item shows its detail; Back (phone) and Escape order; ×, backdrop and Escape close; last tab and item restored on reopen; Livestock shows the coming-soon state.
- i18n: every `cat.*` key exists in both en and vi.
- No real time or unseeded randomness.

## 9. Done when

- `npm run build` and `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage` are green (from `provisions/frontend`), and `src/app/farming/**` coverage stays ≥ 90%.
- The book looks right on wide screens, ≤ 767px and ≤ 575px, and the 8-button toolbar fits at 359px.
- Every task in `planning/RXF-014/tasks.md` is ticked.
