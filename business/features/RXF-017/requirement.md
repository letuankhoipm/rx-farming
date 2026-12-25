# RXF-017: Aqua Store

Source: the request "create the Aqua Store to trade juveniles and other aquaculture items", with the answers given:
**buying and selling only** (no hatchery or breeding), **one store shared by every water region** (Sea Bay, Pond / Lake,
Offshore), and it **buys** the seafood harvested and **buys back** goods not used. Farming land and its Store do not
change.

## Screen

The farm Store's dialog, look and keys (`modules/shop`), as `app-aqua-store` in `AquaSharedModule`:

- Title **Aqua Store**, the wallet, and the tabs **Juveniles**, **Feed**, **Medicine**, **Equipment**, **Upgrades**,
  **Sell**. Left / Right change tabs, Tab stays inside, Escape or the Store key (`tool.store`, 4 by default) closes it.
- Region chips (**All waters**, **Pond / Lake**, **Sea bay**, **Offshore**) narrow the buying tabs to the goods of a region.
  The store opens on the region it is opened from.
- Each card: picture, name, price, what it is for (pack size, "stocks one plot", what feed it is, ...), the regions it is
  for, how many are owned, a quantity stepper and **Add to cart**. A locked good says why: **Unlocks at level N**,
  **Open <region> first**, or **The largest tank already**.
- Beside the goods, as in the farm Store: **Cart** (lines with steppers, total, **Buy**) and **Owned**.
- **Sell** tab: **Seafood** (the lots of the holding tank, with grade and freshness, and the catch of Pond / Offshore)
  with **Sell all seafood**; then **Goods not used** (juveniles, supplies and seed stock), bought back at 50% of the
  price. Each row has a stepper (a lot is sold whole) and **Sell for N**.

### Where it opens

- **Sea Bay**: the toolbar's new **Aqua Store** button (key 4, the farm's Store key), on Juveniles, narrowed to Sea bay.
  While it is open the toolbar sits over it with the other tools greyed out, as on the farm. The inventory's footer
  button opens it on the tab of the goods shown (**Sell** for the products).
- **Pond / Lake** and **Offshore**: an **Aqua Store** button in the region header, and the Store key.

The Sea Bay toolbar keys follow the farm's: Seed Stock 1, Feed 2, Harvest 3, Aqua Store 4, Holding Tank 5, Care 6,
Inventory 7, cursor 8. The inventory no longer has buy buttons of its own: buying is done in the store.

## Goods

| Tab | Goods | Price | Where it goes |
|---|---|---|---|
| Juveniles | Sea bay species | `seedCost × packSize` a pack | Sea Bay inventory, stocked with **Seed Stock** |
| Juveniles | Pond / Offshore seed stock | `seedCost` each (one stocks one plot) | `AquaState.juveniles` |
| Feed, Medicine, Equipment | Sea Bay supplies | the supply's price a pack | Sea Bay inventory |
| Upgrades | Bigger holding tank | the next level's cost | the holding tank |

- A Sea bay juvenile above the player's level is locked; seed stock is locked while every region keeping the species is
  locked; the tank is locked at its largest and goes into the cart once at most.
- Stocking a Pond / Offshore plot uses seed stock owned first, for free; without any, it pays `seedCost` as before.
- Seed stock is saved in the aquaculture save (`juveniles`, repaired like the catch; the save version stays 1, an older
  save reads as none owned).

## Rules

- All values come from the existing configs (`aquaculture.config.ts`, `sea-farm.config.ts`, `seafood.json`); the store's
  own numbers are in `aquaculture/store/aqua-store.config.ts` (`sellBackRate` 0.5, `maxLineQty` 99).
- **Checkout is all or nothing**: an empty cart, a locked good, two tank sizes or a total above the coins buys nothing
  and says why. Both farms are brought up to now first, and each line goes through the store of its farm
  (`SeaFarmStore`, `AquacultureStore`), which pays through `PlayerStore`.
- Seafood sells at the price of its farm: a lot whole, for its grade and freshness; the catch at the species price.
- Goods not used sell back at `floor(unit price × count × 0.5)`; a sale worth less than 1 coin is refused.
- The cart lives in `AquaShopStore` (`@state/aqua-shop.store`) for the whole game: it survives closing the store and
  going to another region, and is not saved.

## Edge cases (one named test each)

| Edge case | Test |
|---|---|
| The store lists the juveniles of every water region, priced by pack or by plot | aqua-store "sells the juveniles of every water region…", "prices a Sea bay juvenile by the pack and a seed stock by the plot" |
| Locked goods: above the level, of a locked region, the tank at its largest | aqua-store "locks a juvenile above the player level, seed stock of a locked region, and the tank at its largest"; `AquaShopStore` "does not take a locked good"; `AquaStoreComponent` "shows locked goods with why…" |
| One tank size at a time | aqua-store "lets one size of tank into the cart at a time", "refuses more than one tank size in one go" |
| An empty cart, a locked good or too few coins buys nothing and says why | aqua-store "refuses an empty cart", "refuses a cart with a locked good, naming it", "refuses a cart the coins do not cover…"; `AquaShopStore` "buys nothing when the coins do not cover the whole cart"; `AquaStoreComponent` "says what is missing when the coins do not cover the cart…" |
| One checkout buys goods of both farms | `AquaShopStore` "buys a cart of goods of every region at once…"; `AquaStoreComponent` "puts goods in the cart with their quantity, and buys the whole cart at once" |
| Seed stock owned stocks a plot for free, even without coins | aquaculture-actions "stocks a plot with seed stock owned before paying for one", "stocks with seed stock owned even without coins"; `PondComponent` "stocks an enclosure with seed stock bought in the Aqua Store…" |
| Seed stock of a species kept only in locked regions is refused | aquaculture-actions "refuses seed stock of a species only kept in locked regions, a bad quantity or without the coins, and takes nothing" |
| A lot sells whole for its grade and freshness; the catch at its price | aqua-store "values a lot whole by grade and freshness…"; `AquaShopStore` "lists and sells a lot of the holding tank whole…", "sells part of the catch of a pond" |
| Sell all seafood covers every region; nothing to sell is refused | `AquaShopStore` "sells all the seafood of every region at once", "refuses to sell all when there is no seafood" |
| Goods not used sell back at 50%, rounded down, never more than owned or for 0 coins | sea-farm-actions "sells juveniles and supplies back at the rate given…", "refuses to sell more than is owned, an unknown item, or so little it would earn nothing…"; aquaculture-actions "sells seed stock back at the rate given…"; `AquaShopStore` "refuses to sell more than is owned, and changes nothing" |
| Seed stock survives a restart; a save made before the store reads | aquaculture-save "keeps the seed stock owned…, and reads a save made before the Aqua Store"; `AquaShopStore` "keeps the goods bought after a restart…" |
| The store opens on the region and tab it is opened from | `AquaStoreComponent` "opens on the goods of the region it is opened from…", "opens on the tab it is asked for"; `SeaBayComponent` "opens the Aqua Store on the Sea bay juveniles from the toolbar…", "sends the player from the inventory to the Aqua Store tab…"; `OffshoreComponent` "opens the Aqua Store on the Offshore goods from the header" |
| The Store key opens and closes it, without opening it again at once | `PondComponent` "opens the Aqua Store on the pond goods from the header and with the Store key, and closes it"; `AquaStoreComponent` "closes with Escape and with the Store key" |
| The cart is kept when the store is opened from another region | `AquaStoreComponent` "keeps the cart when it is opened again from another region" |

## Open questions

- `// TODO(spec)`: should the store sell juveniles of Sea bay species in single animals too, not only by the pack?
- `// TODO(spec)`: should the sell-back rate differ by kind of good (equipment worn by use, medicine by date)?
