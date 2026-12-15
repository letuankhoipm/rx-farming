# RXF-006: Warehouse

Harvested produce goes to the warehouse, and the player can see it there.

- Harvesting one plot adds the rolled quantity of `harvestItemId` to the `Inventory` (RXF-001 §5.4). The warehouse updates by itself from the `CropHarvested` event.
- The HARVESTING toolbar button harvests every ripe plot at once. Unripe and withered crops stay.
- A short "+N item" note shows what each harvest added, summed per item. It says so when nothing is ripe.
- The WAREHOUSE toolbar button opens the warehouse and carries the total number of items in stock.
- The warehouse is its own module (`src/app/modules/warehouse`). It uses the same crop pictures and cards as the seed picker.
- Only produce is listed, not seeds. Crops that give the same item (tomato, tomato plant) share one entry.
- Out of scope: selling, a storage limit and saving the stock.
