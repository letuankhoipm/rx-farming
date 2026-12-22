import { DEFAULT_SELL_PRICE, sellPrice } from './sell-price.config';

describe('sellPrice', () => {
  it('sells every unit for 1 denarius until prices are set', () => {
    expect(DEFAULT_SELL_PRICE).toBe(1);
    expect(sellPrice('apple')).toBe(1);
  });

  it('uses the price of the item when it has one', () => {
    expect(sellPrice('apple', { apple: 7 })).toBe(7);
    expect(sellPrice('pear', { apple: 7 })).toBe(DEFAULT_SELL_PRICE);
  });

  it('ignores a price that is not a whole number of at least 0', () => {
    expect(sellPrice('apple', { apple: -2 })).toBe(DEFAULT_SELL_PRICE);
    expect(sellPrice('apple', { apple: 1.5 })).toBe(DEFAULT_SELL_PRICE);
  });
});
