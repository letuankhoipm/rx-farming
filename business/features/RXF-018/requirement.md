# RXF-018: Livestock farming on the Main Farm

Source: the "Livestock Farming" brief. The Main Farm gets pens of animals next to its crops: pens are built on the farm's
own map, animals are data like the crops and the seafood, and a toolbar of the farm's look runs them. Crop farming does
not change.

## Where pens go

- Pens stand on the **grass around the crop land** of the Main Farm (the world outside the playable area, where the
  house stands): never on a block, so no crop plot, block or crop rule changes. A pen may not cover the house's lot,
  another pen, an ornamental tree or leave the world. Once a pen stands, ornamental trees cannot be planted on it.
- A pen's tiles are cleared of the veil of locked land, as the house's lot is.

## Screens

- The Main Farm shows a **Crops | Livestock** switch above the toolbar. **Crops** is the farm as before. **Livestock**
  swaps the toolbar for the livestock toolbar; clicks on the map go to pens.
- Picking a pen with **no tool in hand** (the cursor, in either mode) opens its **detail view**: the pen (type, level,
  capacity, cleanliness, storage, shelter) and every animal with its stage, growth, health, hunger, happiness, product
  progress and state, with Feed, Clean, Treat, Collect, Shelter / Let out, Upgrade, Buy and Sell per animal.
- The map shows each pen as fence, ground and shelter of its type, with its animals walking inside, sized by their stage,
  in the pixel art of the crops and trees. Animations: idle, walking, eating, sleeping (at night and while sheltered),
  sick and product ready. A sign over each pen shows the count / capacity and one icon each for **hungry**, **sick**,
  **dirty** and **ready**. With reduced motion the animals stand still.

## Toolbar

The farm toolbar's layout, look and keys: **Build**, **Buy Animals**, **Feed**, **Clean**, **Treat**, **Collect /
Harvest**, **Inventory** and the cursor.

- The tool in hand is highlighted; with nothing in hand the cursor is.
- Feed, Clean, Treat and Collect are greyed out when the pen picked last cannot take them. A tool is not greyed out for
  want of coins or supplies: using it says what is missing.
- Build opens the pen list (locked types show their level); picking one puts its footprint on the pointer, green where it
  may stand and red where not; a click builds it after the coins are paid. Buy Animals opens the animal list; picking one
  puts it in hand and each click on a pen of its type buys one into it. Inventory opens the barn (products, feed,
  medicine, the feed mill); pressing the button again closes it.

## Animals

- Every species is data (`livestock/data/animals.json`) over prototypes (`animal-prototypes.json`), merged as the crops
  and seafood are (objects merge, arrays replace). A species has an id, name, category (`poultry`, `cattle`, `swine`,
  `wool`), pen type, cost, sell price, unlock level, growth stages, growth time, feed type, feeding interval, feed per
  head, starting health, hunger rate, dirt rate (how fast it dirties its pen), disease resistance, product (item, amount,
  production time, price; none for pigs), XP and look.
- Five species: chicken, duck, cow, pig, sheep. A bad entry is reported and left out, never thrown on.
- `AnimalFactory.create(speciesId)` gives the model of a species. Models hold no state (one per species) and sit in the
  hierarchy **Animal > Poultry (chicken, duck), Cattle (cow), Swine (pig), WoolAnimal (sheep)**. A species uses the class
  of its `model` if one is registered, else the class of its category.
- **Poultry** lays eggs while adult; a happy bird lays faster. **Cattle** give milk while adult and not hungry.
  **WoolAnimal** grows a fleece while adult; collecting shears it. **Swine** make no product: they put on weight while fed
  and are sold (Collect / Harvest) once mature, for their price times their weight.

## Rules

- `src/app/livestock/` is pure TypeScript, like the sea farm: time comes in as `now`, ticks of `LIVESTOCK_TICK_MS`
  (10 s), randomness hashed from the save's seed, the tick, the pen and the animal. Every number is in
  `config/livestock.config.ts`; pen types are data there too.
- **Pens**: each type has a footprint, build cost, unlock level and levels (capacity, storage, upgrade cost). Building
  and upgrading cost coins. A pen houses only the species of its type, up to its capacity.
- **Hunger** rises over the feeding interval; at `hungryAt` (50) an animal is hungry. Feeding a pen feeds every animal
  that will eat (hunger at least `feedFrom`), one feed unit per head per animal; refused when none will eat or the feed
  runs short.
- **Cleanliness** of a pen drops with the animals in it, faster in rain; below `dirtyBelow` (40) the pen is dirty.
  Cleaning costs `cleanCost` coins and makes it spotless.
- **Hungry or dirty** animals grow and produce slower (`hungrySpeed`, `dirtySpeed`), lose happiness and are more likely to
  fall sick. Starving (hunger 100) costs health. A **sick** animal stops growing and producing and loses health until
  treated with medicine; at health 0 it dies.
- **Products** fill the pen's storage while animals produce, also while the game is closed, and stop at the storage
  limit. Collecting moves them to the barn and gives XP; products sell from the barn.
- **Feed** is bought for coins or made at the feed mill from crops of the farm (the farm inventory): each recipe takes a
  few units of one of the crops it lists.
- **Weather** of the farm: rain dirties pens faster, snow makes animals hungrier, and a **storm** hurts every animal
  outside its shelter and frightens it. Sheltered animals stay inside (asleep on the map), safe from the storm, but grow
  restless (lose happiness) when there is no storm. The farm's storm banner offers to shelter every pen.
- **Saving**: livestock is saved with the wallet as the `livestock` field of the shop save (cloud save included). Growth,
  products and the barn keep running while the game is closed (at most 7 days, in calm weather: the farm's own weather
  does not move while it is closed); a bad save is repaired, a missing one is a new game. Only actions write a save.

## Edge cases (one named test each)

| Edge case | Test |
|---|---|
| A refused action takes nothing and changes nothing | `LivestockStore` "pays with the player coins, and a refused action takes nothing and changes nothing" |
| A pen is refused on crop land, the house, another pen, an ornamental, off the map or above the level | livestock-actions "refuses a pen off the map, on the crop land, the house lot, another pen or a tree, or above the level" |
| Buying is refused in a pen of another type, a full pen or above the level | livestock-actions "refuses to buy into a pen of another type, a full pen, or above the level, and takes nothing" |
| Feeding is refused when no animal will eat, or without enough feed | livestock-actions "refuses to feed a pen where no animal will eat, or without enough feed" |
| Hungry or dirty animals grow and produce slower and fall sick more often | animal "grows and produces slower when hungry or dirty", "falls sick more often in a dirty pen" |
| A sick animal stops growing until treated; at health 0 it dies | animal "stops a sick animal from growing", livestock-sim "loses an animal whose health runs out" |
| Products stop at the storage limit, also offline | livestock-sim "stops production at the storage limit, also while the game is closed" |
| A storm hurts animals outside the shelter only | livestock-sim "hurts animals left out in a storm, and spares sheltered ones" |
| Feed is made from crops of the farm | livestock-actions "makes feed from crops of the farm inventory, and refuses without enough of the crop" |
| Every species completes purchase → feed → grow → produce → collect → sell | `LivestockStore` "runs the full cycle of every species, from purchase to sale" |
| Pens, animals, products and the barn survive a restart, with the time the game was closed | `LivestockStore` "keeps pens, animals, products and the barn after a restart, with the time the game was closed", `ShopSaveService` "keeps the livestock after the game restarts" |
| A new species needs data alone; one with behaviour of its own adds a subclass | animal-factory "adds a new species with data alone", "uses a subclass registered under the model name of the data" |
| A bad species entry or a broken save is repaired, never thrown on | animal-catalog "reports a bad entry, an unknown prototype or a duplicate id, and leaves it out", livestock-save "repairs a save with unknown pens or species, bad numbers and overlapping pens" |
| The toolbar disables what the pen picked cannot take | `LivestockToolbarComponent` "disables the actions that cannot be used on the pen picked" |
| Crop farming keeps working | the existing farming, garden and toolbar specs pass unchanged |

## Open questions

- `// TODO(spec)`: should products go to the warehouse? They are sold from the barn, as the warehouse lists crops only.
- `// TODO(spec)`: should pens be movable or demolished? They stand where they are built.
