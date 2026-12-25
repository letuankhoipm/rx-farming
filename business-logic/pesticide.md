# Using pesticide on infested crops

Status: frontend only. The pesticide is used in the browser (`PestService.spray`); the backend does not check it yet
(server checks of items and crops are RXF-013).

## Background: pests

- Each new day pests may settle on a living crop, more often in summer, never in winter (`config/pest.config.ts`,
  `pestRate` per season in `config/season.config.ts`). Ornamentals never get them.
- An infested crop grows at half speed and withers the day after it has had pests for `daysToWither` (4) days.
- Infested crops show bugs on the field.
- Before this feature the only cure was picking the pests off by hand: a click on the crop, for 1 energy.

## Flow

1. The player buys pesticide in the shop (**Pesticide** tab, today: Sulphur dust, 25 denarius a unit).
2. In the **Inventory** (toolbar), on the **Pesticide** tab, the player picks the pesticide: it is taken in hand and its
   bag becomes the pointer. Every other tool, the seed included, is put away.
3. The player clicks an infested crop. **One unit** of the pesticide kills **all the pests on that one crop**: the bugs
   disappear, the crop grows at full speed again and no longer risks withering from pests.
4. The bag stays in hand, so the player can go on clicking infested crops, one unit each.
5. When the last unit is used, the empty bag is put away (the Cursor is in hand) and a notice says
   "That was the last Sulphur dust."

## Rules

- **One unit, one crop:** each unit cures exactly one infested crop, however long the pests have been there.
- **No energy:** spraying costs no energy (picking by hand still costs 1 energy).
- **Nothing is wasted:** a click on a crop without pests, a withered crop, an empty plot or soil uses no pesticide; a
  notice says "No pests here to kill." and the bag stays in hand. A click with pesticide in hand never tills or plants.
- **Out of stock:** if the bag in hand is already empty, the click does nothing to the crop, the bag is put away and a
  notice says "No Sulphur dust left. Buy more in the shop."
- **Pesticide beats hand-picking:** with a pesticide in hand, a click on an infested crop always sprays; it never picks
  by hand. With nothing in hand (or the Cursor), a click still picks the pests off by hand for energy, as before.
- **Which items are pesticides** comes from the shop catalogue (`pesticides` in `shop-catalog.json`, item ids
  `pesticide_<id>`). A new pesticide is a catalogue entry only; the farming rules do not name any item.
- **Validate first:** the crop is checked before the stock, and nothing changes unless every check passes.
- Fertilizer in hand still does nothing to crops yet (its own ticket).

## Open question

- The shop card of a pesticide shows "Lasts 1 day · 5 uses" (`durationDays`, `uses` in the catalogue). The rule above is
  one unit per crop, and the duration has no effect. The card text should change or the rule should use `uses`.

## Where it lives

| Part | File |
|---|---|
| Spray action (`PestService.spray`, failure `NO_ITEM_IN_INVENTORY`) | `provisions/frontend/src/app/farming/pests/pest.service.ts` |
| Pesticide stock given to the pests | `provisions/frontend/src/app/modules/farm/views/maps/garden/demo-farm.ts` |
| Click with pesticide in hand (`GardenComponent._spray`) | `provisions/frontend/src/app/modules/farm/views/maps/garden/garden.component.ts` |
| Taking the pesticide in hand | `provisions/frontend/src/app/modules/inventory/`, `FarmUiStore.selectSupply` |
| Texts (`inv.noPests`, `inv.usedUp`, `inv.noneLeft`) | `provisions/frontend/src/app/settings/i18n/translations.{en,vi}.ts` |
