/** What one unit of produce sells for, in denarii (silver), when the item has no price of its own. */
// TODO(spec): real prices per item are still to come; until then every unit sells for 1 denarius.
export const DEFAULT_SELL_PRICE = 1;

/** Prices per harvest item id (`apple`, `tomato`, ...), in denarii per unit. An item left out sells for `DEFAULT_SELL_PRICE`. */
export const SELL_PRICES: Readonly<Record<string, number>> = {};

/** Denarii one unit of `itemId` sells for. */
export function sellPrice(itemId: string, prices: Readonly<Record<string, number>> = SELL_PRICES): number {
  const price = prices[itemId];
  return typeof price === 'number' && Number.isInteger(price) && price >= 0 ? price : DEFAULT_SELL_PRICE;
}
