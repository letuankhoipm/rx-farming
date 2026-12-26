# RXF-016: Sea Bay gameplay

Source: the "Update the Sea Bay gameplay" brief. Sea Bay becomes a farm of its own on the sea: a tile grid like Farming
land, a toolbar like the farm's, seafood defined by data like the crops, and an Underwater View of each tile. Farming
land does not change. Pond / Lake and Offshore keep the plots of RXF-015.

## Screens

- **Sea Bay** (`sea-bay` route, `SeaBayModule`): a 6 × 4 isometric grid on the sea (the same projection as the farm),
  the region header, a hint line and the sea toolbar. The sea fills the screen (no sky); see **Sea view and camera**. Six tiles in the middle are built; the others are locked and cost
  `buildCost` (200) plus `buildStep` (100) for each tile built after the starters, after a confirmation.
- A tile shows the species icon, the count, a growth bar and one alert, by priority: **sick**, **hungry**, **ready**,
  **soft shell**.
- **No tool in hand**: picking a tile opens its **Underwater View**. **A tool in hand**: picking a tile applies the tool.
  Picking a locked tile always offers to build it.
- **Underwater View** (full screen): seabed, rocks, coral, seaweed, light rays, bubbles, and up to 16 animals of the
  batch drawn moving as their species does (schools, swimming, jets, walking on the seabed, crawling, still), sized by
  their stage, with the animations idle, moving, eating, molting and sick. Beside it: species, count, stage, growth,
  health, hunger, the water (salinity, temperature, oxygen, cleanliness against the ideal), the gear, the expected grade
  and the actions Feed, Clean, Treat, Harvest. An empty tile shows an empty seabed and **Stock juveniles**. **Back to
  Sea Bay** (or Escape) closes it. With reduced motion the scene is drawn once and does not move.

## Toolbar

The farm toolbar's layout, look and keys, with the aquaculture tools: **Seed Stock**, **Feed**, **Harvest**, **Holding
Tank**, **Inventory**, **Care** (sub-tools Clean, Treat, Install shelter pipes, Install aerator) and the cursor.

- The tool in hand is highlighted; with nothing in hand the cursor is.
- Feed, Harvest and Care are greyed out when the tile picked last cannot take them (an empty tile can still be cleaned
  or fitted with gear; a locked tile takes nothing but building). A tool is not greyed out for want of coins or
  supplies: using it says what is missing.
- Seed Stock opens the stock dialog: pick a species and how many juveniles per tile, then pick tiles to stock them.
- Holding Tank and Inventory open their dialogs; pressing the button again closes them.

## Sea view and camera

- The sea fills the whole screen: no sky, clouds, sun or far islands. The waves (RXF-016 weather) cover all of it.
- The cage grid lies in open sea, with `SEA_MARGIN` (5) tiles of sea round it on every side. A beach of sand runs along
  the upper-left side of the world (tile columns below `BEACH_TILES`, 3, give or take a wavy shore line), so it shows in
  the top-left corner of the screen. It is kept for farming seafood on the sand in a later ticket; for now nothing can
  be done on it. Off the beach the water shallows: the waves flatten and turn turquoise, and foam laps on wet sand. Rain
  rings and spray fall on the water only.
- Both numbers are data in `sea-bay/camera/sea-world.ts`: `BEACH_TILES` sets how wide the beach is, `SEA_MARGIN` how
  much sea lies round the cages. `SEA_MARGIN` must stay above `BEACH_TILES`, so the beach never reaches a cage.
- The camera pans and zooms as the farm's grass grid does, with the farm's numbers (`RenderConfig`): zoom 0.5 to 3, in
  steps of 1.1 per wheel notch, and at least a quarter of the world always in view. The wheel zooms round the pointer,
  a drag pans, two fingers pinch to zoom, and the pan keys (W/A/S/D by default) pan while no dialog is open. The camera
  opens on the middle of the cage grid at zoom 1, where a tile is 152 × 76 px.
- A drag that pans does not pick the tile it began on; a tap or a click without moving still does.
- Only the world (the sea, the beach and the tiles) zooms and pans. The HUD (region header, weather, hint, toolbar,
  dialogs, notices) keeps its size and place.
- The camera zooms only when the pointer is over the sea. **Ctrl + wheel (or a trackpad pinch) over the HUD is the
  browser's own page zoom**, which scales the HUD too, as on the farm today.

## Seafood

- Every species is data (`aquaculture/sea-farm/data/seafood.json`) over prototypes (`seafood-prototypes.json`), merged
  as the crops are: objects merge, arrays replace. A species has an id, name, category (fish, crustacean, cephalopod,
  shellfish), seed cost and pack, sell price, unlock level, growth stages, growth time, feed, feeding interval, ideal
  salinity and temperature, max density, disease resistance, yield, XP and its look (motion, size, colours).
- Ten species: whiteleg and tiger shrimp, mud and blue crab, sea bass, pompano, reef squid, hard clam, oyster, Babylon
  snail. A new species needs only an entry in the data; a bad entry is reported and left out.
- `SeafoodFactory.create(speciesId)` gives the model of a species. Models hold no state (one per species) and sit in
  the hierarchy **Seafood > Crustacean > Shrimp, Crab**, plus Fish, Cephalopod and Shellfish. A species uses the class of
  its `model` if one is registered, else the class of its category.
- **Crustacean**: molts at each molt point of its growth; after a molt the shell is soft for `softShellMinutes` and
  hardens back; soft shells are more at risk of disease (a shelter halves the extra risk); it feels low oxygen more than
  a fish.
- **Shrimp**: dense stocking, schools, fast growth, catches disease from crowding even in clean water, harvested as one
  batch, graded by size (L, M, S).
- **Crab**: walks on the seabed, sparse stocking, slower growth; fights when crowded or hungry (a shelter halves it),
  which can kill a crab or cost it a claw; claws grow back at the next molt; it fills with meat while fed and well and
  is empty after a molt; graded by weight and meat fullness.
- Shellfish filter the water and need no feeding.

## Rules

- `src/app/aquaculture/sea-farm/` is pure TypeScript, like RXF-015: time comes in as `now`, ticks of 5 s, randomness
  hashed from the save's seed, the tick and the tile. Every number is in `config/sea-farm.config.ts`.
- **Stocking** takes juveniles from the inventory (bought in packs, from the unlock level) into an empty built tile, at
  most the species' max density; they come fed.
- **Hunger** rises over the feeding interval; at `hungryAt` (50) the tile is hungry and stops growing. Feeding needs the
  species' feed in the inventory, one unit per animals as the model counts them, and is refused below `feedFrom` (25).
  Leftovers dirty the water. A starving batch loses health and dies.
- **Water**: each tile has the bay tide (salinity), the warmth (temperature), and its own oxygen and cleanliness. Stock
  fouls a tile and uses its oxygen, more when crowded; an empty tile cleans itself; an aerator keeps the oxygen up.
  Outside the ideal salinity or temperature the water counts worse.
- **Health**: poor water, low oxygen, hunger and disease cost health; below `dieBelow` (30) animals start to die. Poor
  water makes the batch sick; a sick batch stops growing until treated with medicine. **Clean** costs `cleanCost` (8).
- **Harvest** a ready batch as one lot into the holding tank, graded by its model, with XP. A ready batch waits: no
  hunger, no disease, no losses.
- **Holding tank**: 40 / 90 / 180 / 320 room, upgraded for coins; produce loses freshness every minute, less in a bigger
  tank, and a lot at 0 freshness is lost. A lot sells for its price × grade × freshness; Sell all sells every lot.
- **Saving**: the sea farm is saved with the wallet as the `sea` field of the shop save (cloud save included). Growth,
  the tank and the inventory keep running while the game is closed (at most 7 days); a bad save is repaired, a missing
  one is a new game. Only actions write a save.

## Edge cases (one named test each)

| Edge case | Test |
|---|---|
| A refused action takes nothing and changes nothing | `SeaFarmStore` "pays with the player coins, and a refused action takes nothing and changes nothing" |
| Stocking is refused without juveniles, on a locked tile, over the density or above the level | sea-farm-actions "refuses to stock without juveniles, on a tile not built, over the density, or above the level, and takes nothing" |
| A hungry batch does not grow; feeding is refused before it is hungry | sea-farm-sim "stops a hungry batch from growing…", sea-farm-actions "refuses to feed a tile that is not hungry yet…" |
| A batch that starves dies and its tile empties | sea-farm-sim "loses a batch that starves to death, and empties its tile" |
| A crustacean molts once at each molt point, its shell is soft after | crustacean "molts at every molt point…", "does not molt twice at the same point" |
| A soft-shelled crab dies more easily in a fight, unless sheltered | crab "dies more easily in a fight while soft-shelled, unless the tile has a shelter" |
| Crabs fight when crowded or hungry and can lose claws, which grow back | crab "fights when crowded or hungry; a shelter halves it", "loses a claw in a fight it survives", "grows its claws back at the next molt…" |
| Shrimp catch disease from crowding in clean water | shrimp "catches disease from crowding even in clean water" |
| A harvest is refused before ready or without room in the tank | sea-farm-actions "refuses a harvest before the batch is ready, or without room in the tank" |
| Stale produce sells for less; a lot at 0 freshness is lost | sea-farm-actions "sells a lot for its grade and freshness…", sea-farm-sim "takes freshness off the produce in the holding tank, and loses a lot at 0" |
| A tool stays on for want of supplies, off when the tile cannot take it | sea-farm-actions "offers an action the tile allows even when the wallet or the inventory is short, and not otherwise", `SeaToolbarComponent` "disables the actions that cannot be used on the tile picked" |
| The grid and the Underwater View show a tile the same | `SeaFarmStore` "shows the same state for a tile everywhere it is read", `SeaBayComponent` "shows a tile the same on the grid and in the Underwater View" |
| Shrimp and crab complete stock → feed → grow → molt → harvest → hold → sell | `SeaFarmStore` "runs the full shrimp cycle…", "runs the full crab cycle with a shelter…", `SeaBayComponent` "runs the shrimp from stock to sale through the screen…" |
| Growth, tank and inventory survive a restart, with the time the game was closed | `SeaFarmStore` "keeps growth, the holding tank and the inventory after a restart…", `ShopSaveService` "keeps the Sea bay tiles, holding tank and inventory after the game restarts", sea-farm-sim "grows a game left open and a save brought up to the same time the same way…" |
| A new crustacean needs data alone; one with behaviour of its own adds a subclass | seafood-factory "adds a new crustacean with data alone: it molts like the others", "uses a subclass registered under the model name of the data…" |
| The wheel zooms the sea round the pointer, within the farm's limits | `SeaSurfaceComponent` "zooms the world round the pointer with the wheel, as the farm does", `SeaCamera` "keeps the zoom within the farm limits" |
| A drag pans the sea and does not pick the tile it began on; a tap still picks it | `SeaSurfaceComponent` "pans the world with a drag, and the drag does not pick the tile it began on" |
| The camera never pans the world out of view | `SeaCamera` "pans, but never so far that the world leaves the view" |
| The beach is sand, the sea off it shallow; no beach, no sand | `SeaSurfaceScene` "draws the beach in sand, the water off it shallow, and nothing but sea without one" |
| The beach never reaches a cage | `seaWorld` "puts the cages at the tiles past the margin, clear of the beach" |
| A bad species entry or a broken save is repaired, never thrown on | seafood-catalog "reports a bad entry, an unknown prototype or a duplicate id, and leaves it out", sea-farm-save "repairs a save with unknown species or items, bad numbers, missing or extra tiles" |

## Open questions

- `// TODO(spec)`: should the holding tank's produce go to the warehouse? It is sold from the tank, as the warehouse lists
  crops only.
- `// TODO(spec)`: should Pond / Lake and Offshore move to the tile grid too? They keep the plots of RXF-015.
- `// TODO(spec)`: should Ctrl + wheel over the HUD zoom the camera instead of the page, on the sea and the farm alike?
  Today it is the browser's page zoom on both.
