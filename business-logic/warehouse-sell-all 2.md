# Warehouse: sell all produce at once

Status: frontend only. The sale runs in the browser (`WarehouseStore`) like every other sale; the backend does not check
it yet (server checks of money and items are RXF-013).

## Flow

1. The player opens the warehouse. When there is produce in stock, a **Select all** checkbox sits above the list.
2. Ticking **Select all** picks every kind of produce. The bar under the list shows how many kinds and units there are,
   what the whole stock brings (`You get N denarius`), and a **Sell all** button. The single-item stepper is hidden.
3. Clicking **Sell all** opens a review popup ("Sell everything?") that lists every line:

   | Produce | Units × price | Income |
   |---|---|---|
   | Apple | 5 × 1 denarius | 5 denarius |
   | Pear | 3 × 4 denarius | 12 denarius |

   and under it `Total income for 8 units: 17 denarius`. Nothing is sold yet.
4. **Sell all** in the popup confirms: everything in the list is sold in one go, the purse gets the total, and the status
   line says `Sold 8 units of 2 kinds for 17 denarius.` The popup closes and **Select all** unticks; the warehouse
   stays open (now empty).
5. **Cancel**, the `×`, a click on the backdrop or **Escape** closes only the popup. Nothing is sold, the warehouse stays
   open and **Select all** stays ticked.

## Rules

- **What is sold:** the whole stock of each produce in the warehouse list (seeds are never produce and are never sold).
- **Price:** each unit sells for its warehouse price (`sell-price.config.ts`, default 1 denarius). Line income is
  `units × price`; the total is the sum of the lines. Paid in denarii (silver) only, never gold.
- **The review is frozen:** the list is taken when the popup opens. If the stock changes while it is open, the player
  still sells exactly what they saw. Stock that came in afterwards stays in the warehouse.
- **All or nothing:** before taking anything, every line is checked: it is produce in stock, its quantity is a whole
  number of at least 1, and (lines of the same item added up) no more than the stock. If any line fails, nothing is sold
  and no money is paid. The first failing line is reported (`unknown`, `quantity` or `stock` with `have`, plus its
  `itemId`); an empty list is refused with `empty`.
- **Select all is all-or-nothing too:** there is no partial multi-select. Clicking one item card while **Select all** is
  ticked unticks it and goes back to selling that one item. **Select all** also unticks when the stock runs out and when
  the warehouse closes.
- **Sale ids:** a bulk sale takes the next sale id, counting on from single sales, so the status line shows every new sale.
- The dialog does not pause the game (RXF-010).

## Where it lives

| Part | File |
|---|---|
| Review totals (`buildSellAllQuote`), types (`SellRequest`, `SellAllQuote`, `WarehouseBulkSale`, `SellAllResult`) | `provisions/frontend/src/app/modules/warehouse/warehouse-item.func.ts` |
| All-or-nothing sale (`WarehouseStore.sellAll`) | `provisions/frontend/src/app/state/warehouse.store.ts` |
| Checkbox, bar, review popup (`(sellAll)` output) | `provisions/frontend/src/app/modules/warehouse/warehouse.component.*` |
| Wiring | `provisions/frontend/src/app/modules/farm/views/maps/garden/garden.component.html` |
| Review popup shell (reused `<app-confirm-modal>`, new `cancelLabel` / `closeLabel` inputs) | `provisions/frontend/src/app/components/confirm-modal/` |
| Texts (`wh.selectAll`, `wh.sellAll`, `wh.review.*`, `wh.soldAll`, ...) | `provisions/frontend/src/app/settings/i18n/translations.{en,vi}.ts` |

## Next (backend)

When RXF-013 adds server checks, the bulk sale should go to the server as the same reviewed list (`SellRequest[]`) and
keep the all-or-nothing rule there.
