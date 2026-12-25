# Shop: buying land blocks

Status: frontend only. The purchase runs in the browser (`ShopStore`); the backend stores the saves but does not check
them yet (server checks of money and land are RXF-013).

Replaces the old "Soil" tab, which sold four soil types (Latium hill soil, Tiber river silt, limestone, sand) at
10 aureus each and remembered which soil each block was bought as. Land now has no soil types: it is just land.

## The land

- The farm is a grid of blocks of 8 × 8 tiles: 3 across and 2 down, 6 blocks in all, one tile of path between them
  (`farming/config/game-map.config.ts`).
- A new player owns one block, the **starter block** at column 0, row 0 (top-left). The other 5 are for sale.
- An owned block is a field of tilled soil, ready to sow.

## Flow

1. The player opens the shop and picks the **Land** tab. It has a single item, **Land block**, at
   **10,000 denarius**, described as "A field of 8 × 8 tiles, tilled and ready to sow" and "Opens next to your land". A
   note above it says how many blocks are still for sale.
2. The player puts one or more blocks in the cart (never more than the blocks left) and checks out.
3. For each block bought, the block next to the land the player owns opens (see the order below), and the money is taken.
4. The inventory view (**Inventory** side tab) shows **Land: Land blocks ×N**, where N counts every block the player
   owns, the starter block included.

## Rules

- **One kind of land, one price:** every block costs the same, `land.price` in `modules/shop/shop-catalog.json`
  (10,000), paid in denarius (silver), never aureus (gold). Changing the price is a change to that file only.
- **Which block opens:** the block the next purchase opens is
  1. a locked block that **shares a side** with a block the player owns (touching only at a corner does not count);
  2. of those, the one **nearest the starter block**, counting blocks across plus down;
  3. on a tie, the first in reading order (row by row, left to right).

  With no land owned at all, it is the locked block nearest the starter block. With the default map the purchases open,
  in order:

  | Purchase | Block (col, row) |
  |---|---|
  | 1st | (1, 0): right of the starter block |
  | 2nd | (0, 1): below the starter block |
  | 3rd | (2, 0) |
  | 4th | (1, 1) |
  | 5th | (2, 1) |

  ```
  ┌───────┬───────┬───────┐
  │ start │  1st  │  3rd  │
  ├───────┼───────┼───────┤
  │  2nd  │  4th  │  5th  │
  └───────┴───────┴───────┘
  ```
- **Several at once:** buying several blocks in one checkout opens them one after another, each picked after the one
  before it is open, so the land grows outward the same way as buying them one at a time.
- **Limits:** the cart holds no more blocks than are still for sale. Once every block is open the land cannot be bought.
- **All or nothing:** the checkout checks, in order: the cart is not empty, no seed in it is locked, enough land is left,
  enough of each currency. If any check fails nothing changes, and the player is told why (for example "Missing 1
  denarius"). Land opens before the money is taken because it is the only step that could still refuse.
- **No soil types:** seeds no longer list a preferred soil, and the shop no longer remembers a soil per block.
- **Starting money:** a new player has 1,250 denarius, so the first block is a goal to save up for (selling produce in
  the warehouse, see `warehouse-sell-all.md`).

## Saves

- Which blocks are open is part of the farm save (`unlocked` block ids, planting save version 4); that did not change.
- The shop save (`<saveKey>:shop`) keeps money and items only: `{ version: 1, silver, gold, items }`. An older shop save
  that still has `blockSoils` loads fine; that part is ignored and dropped on the next save. The version stays 1.
- The cloud save stores the shop save as an opaque object, so the backend needs no change.

## Where it lives

| Part | File |
|---|---|
| Which block opens next (`PlotBlockService.nextPurchasableBlock`) | `provisions/frontend/src/app/farming/land/plot-block.service.ts` |
| Land price and name | `provisions/frontend/src/app/modules/shop/shop-catalog.json` (`land`) |
| Land item (`LAND_KEY`, `buildShopItems`) | `provisions/frontend/src/app/modules/shop/shop-catalog.func.ts` |
| Checkout, cart limit, blocks owned (`ShopStore`) | `provisions/frontend/src/app/state/shop.store.ts` |
| Blocks as signals, `nextBlock()`, `ownedBlocks` (`LandStore`) | `provisions/frontend/src/app/state/land.store.ts` |
| Land tab, card and inventory row | `provisions/frontend/src/app/modules/shop/shop.component.*` |
| Texts (`shop.tab.land`, `shop.land.*`, `shop.owned.blocks`) | `provisions/frontend/src/app/settings/i18n/translations.{en,vi}.ts` |

## Next (backend)

When RXF-013 adds server checks, the server should check a land purchase the same way: the price from the catalogue, and
that the block opened is the one `nextPurchasableBlock` picks.
