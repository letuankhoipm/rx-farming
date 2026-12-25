# RXF-015: World map, regions and aquaculture

Source: the "World Map & Region Selection" brief and three mockups (world map, sea bay, pond). Each map is a module of its own.

## Goal

A world map from which the player picks a region: **Farming land** (the existing garden), **Pond / Lake**, **Sea bay** and
**Offshore**. The three water regions add aquaculture: buy seed stock, stock an empty plot, feed and maintain it, wait,
harvest, sell, build more plots.

> Sea bay's gameplay is now RXF-016 (a tile grid, the sea toolbar and seafood models). The plot rules below still hold
> for Pond / Lake and Offshore.

## Screens and routes

Every route sits under the game layout of its mode (`/game/my-land/...`, `/game/demo-farm/...`), so the HUD (coins and
level), the Esc panel and the running farm are shared.

| Route | Module | Screen |
|---|---|---|
| `''` | `MyLandModule` / `DemoFarmModule` | the garden, unchanged, plus a **World map** button |
| `map` | `WorldMapModule` | the world map |
| `pond` | `PondModule` | Pond / Lake |
| `sea-bay` | `SeaBayModule` | Sea bay |
| `offshore` | `OffshoreModule` | Offshore |

- Each region card on the map shows its name, its content and whether it is open. An open region opens its screen; a
  locked one opens a dialog with its requirements and the progress towards them. Every region screen has **Back to map**.
- A locked region cannot be entered: its screen sends the player back to the map.

## Rules

- Farming land, Pond / Lake and Sea bay are open. Offshore unlocks at **level 10** for **5,000 coins**, after a
  confirmation. Coins are the silver (denarii) of the HUD.
- Every number is in `aquaculture/config/aquaculture.config.ts` (regions, plots, species, water, storm). Adding a species
  or a plot needs no code change.
- `src/app/aquaculture/` is pure TypeScript: no Angular, DOM, `Date.now` or `Math.random`. Time comes in as `now`;
  randomness is a hash of the save's seed, the tick and the plot, so the same save and the same time always give the
  same result.
- Time is real time, in ticks of 5 s on the clock (`TICK_MS`). Growth continues while the game is closed: on load, the
  save is brought up to now, at most 7 days (`MAX_CATCH_UP_MS`).
- Actions validate everything first and change nothing when they fail (`AquaResult`).

### Plots

- A plot is **locked** until built (some plots cost coins: this is the upgrade), then **empty**, **growing**, **hungry**,
  **sick** or **ready**.
- Stocking costs the species' seed price and counts as the first feeding.
- Fed species grow only while fed (`feedLastsMs`); a hungry plot stops growing. Feeding is refused until half of the last
  feeding is used. Filter feeders (oysters, seaweed, pearl oysters) need no feeding.
- Growth per tick is scaled by the water: a score of 60 or more grows at full speed, 30 to 60 at 0.6, below 30 at 0.25.
- Below a score of 40 a growing plot may fall sick; a sick plot stops growing until treated. Ready plots do not fall sick.
- Harvest puts the produce in the region's catch and gives XP; the catch is sold from the region screen. XP levels the
  player up (`level × 100` XP per level).

### Water

- **Pond**: oxygen and cleanliness for the whole pond. Stock lowers both; stock over the pond's capacity (overcrowding)
  lowers them much faster; feeding dirties the water. **Aerate** sets oxygen to 100, cleans the water by 30 and cures
  the pond's sick plots.
- **Sea**: salinity follows a slow tide; outside the good band the water of every plot counts 20 points worse, so a
  dirty cage slows down and falls sick sooner. Each cage
  fouls over time, faster with more stock and overcrowding; oysters and seaweed in the region clean every plot of the
  region. **Clean** a plot to set it to 100 and cure it.

### Storms (Offshore)

- A storm is announced `warnMs` (10 minutes) before it comes. During the warning the player can harvest early (at least
  half grown, yield in proportion) or **reinforce** a stocked plot.
- When the storm starts, each stocked plot that is not reinforced is lost with `lossRate` (50 %). Nothing grows, and
  nothing is stocked or fed, while it lasts. Reinforcement is used up by the storm.

### Saving

- Level, XP, the opened regions and the whole aquaculture state are saved with the wallet (`<saveKey>:shop`), so the
  cloud save (RXF-012) carries them with no backend change. A bad or old save is repaired, never thrown on.
- Time alone never writes a save: the simulation can be replayed from the last save, so only actions do.

## Edge cases (one named test each)

- Offshore cannot be unlocked below level 10 or with less than 5,000 coins; a failed unlock takes nothing.
- A locked region's screen sends the player back to the map.
- A hungry plot does not grow; feeding is refused when not hungry yet.
- Overcrowding lowers pond oxygen faster than the same pond within capacity.
- Filter feeders (pearl oysters) slow the fouling of a fish cage.
- A storm destroys only plots that are not reinforced; reinforcement is used up.
- Early harvest is allowed only during a storm warning and from half grown.
- Growth continues offline: a save brought up to a later time grows the same as a game that stayed open.
- A save with unknown plots, species or regions, or bad numbers, is repaired.

## Open questions

- `// TODO(spec)`: should the crop harvest of the garden give XP too? Only aquaculture does now.
- `// TODO(spec)`: should the catch go to the warehouse? It is sold from the region screen, as the warehouse lists crops only.
