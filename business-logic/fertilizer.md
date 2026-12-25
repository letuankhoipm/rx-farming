# Using fertilizer on crops

Status: frontend only. Fertilizer is used in the browser (`FertilizerService.apply`); the backend does not check it yet
(server checks of items and crops are RXF-013).

## The fertilizers

What each one does comes from its catalogue entry (`fertilizers` in `modules/shop/shop-catalog.json`): `kind`
(`speed` = faster growth, `yield` = bigger harvest), `rate` and `durationDays`.

| Fertilizer | Price | Effect | Works for |
|---|---|---|---|
| Organic manure | 15 denarius | Faster growth (+10%) | 5 days |
| Compost | 20 denarius | Faster growth (+10%) | 10 days |
| NPK blend | 35 denarius | Higher harvest (+20%) | 7 days |
| Phosphate | 30 denarius | Faster growth (+20%) | 5 days |

Compost used to say only "Improves soil fertility". Land has no soil types any more (see `shop-land-blocks.md`), so it
became a gentle, long growth boost (decided 2026-12-25).

## Flow

1. The player buys fertilizer in the shop (**Fertilizer** tab).
2. In the **Inventory** (toolbar), on the **Fertilizer** tab, the player picks one: it is taken in hand and its bag
   becomes the pointer. Every other tool, the seed included, is put away.
3. The player clicks a crop. **One unit** goes on **that one crop**, and a notice says what happened, because nothing on
   the field shows it: "Phosphate works on this crop for 5 days."
4. The bag stays in hand, so the player can go on clicking crops, one unit each.
5. When the last unit is used, the empty bag is put away (the Cursor is in hand) and a notice says
   "That was the last NPK blend."

## Rules

- **One unit, one crop:** each unit treats exactly one crop. (The old "N uses" on the cards is gone. Cards now say
  "Lasts N days · 1 crop per unit".)
- **Growth (`speed`):** while it works, each day's growth of the crop is multiplied by `1 + rate` (+20% = 1.2 days of
  growth a day). This stacks with the other factors of a day (season, weather, preferred season, pests), and only a
  watered crop grows, as always.
- **Harvest (`yield`):** a harvest made while it works gives `round(yield × (1 + rate))` units: 10 becomes 12, 3 becomes 4,
  2 stays 2. It works on fruit sets (banana bunches) too. A regrowing crop keeps the fertilizer after a harvest until it
  wears off, so a second harvest inside the days still gets the bonus.
- **How long:** a fertilizer works for `durationDays` day ends after it is put on. It counts down at each day end and
  then wears off (the day it wears off still counts). After that the crop can take a new one.
- **One at a time:** a crop with a fertilizer working refuses another, and nothing is used: "This crop already has
  fertilizer, for 5 more days."
- **Nothing is wasted:** a click on an empty plot, soil, a withered crop or an ornamental uses nothing
  ("Fertilizer goes on a living crop."). A growth fertilizer on a ripe crop, which grows no more, uses nothing either
  ("This crop is ripe and grows no more: Phosphate does nothing now."). A yield fertilizer is fine on a ripe crop.
- **Out of stock:** if the bag in hand is already empty, nothing happens to the crop, the bag is put away and a notice
  says "No NPK blend left. Buy more in the shop."
- **A supply in hand takes the click:** with fertilizer in hand, a click never tills, plants or picks pests off by hand
  (an infested crop gets the fertilizer; its pests stay).
- **Data-driven:** a new fertilizer is a catalogue entry with `kind`, `rate` and `durationDays`; no code change. An entry
  without a usable rate or duration cannot be used.
- **Validate first:** the crop is checked, then the effect, then the stock; nothing changes unless every check passes.
- **Saved:** the fertilizer on a crop (item, kind, rate, days left) is part of the farm save. A broken one is removed on
  load; the crop stays.

## Where it lives

| Part | File |
|---|---|
| Put on a crop, count down (`FertilizerService`) | `provisions/frontend/src/app/farming/fertilizer/fertilizer.service.ts` |
| Growth and harvest bonus (`fertilizerGrowthRate`, `fertilizedYield`) | `provisions/frontend/src/app/farming/fertilizer/fertilizer.ts`, used by `GrowthService` and `PlantingService.harvest` |
| On the crop (`CropInstance.fertilizer`), failures `ALREADY_FERTILIZED`, `NOT_FERTILIZABLE` | `provisions/frontend/src/app/farming/model/types.ts` |
| Save repair | `provisions/frontend/src/app/farming/persistence/planting-save.ts` |
| Effect from the catalogue (`fertilizerEffect`) | `provisions/frontend/src/app/modules/inventory/inventory-item.func.ts` |
| Click with fertilizer in hand (`GardenComponent._fertilize`) | `provisions/frontend/src/app/modules/farm/views/maps/garden/garden.component.ts` |
| Numbers and texts of each fertilizer | `provisions/frontend/src/app/modules/shop/shop-catalog.json` |
| Notices (`inv.fertilized`, `inv.alreadyFertilized`, `inv.ripe`, `inv.noCrop`) | `provisions/frontend/src/app/settings/i18n/translations.{en,vi}.ts` |
