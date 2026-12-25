import { CropRegistry, DEFAULT_CROPS, InMemoryInventory } from '@farming/index';
import { buildSellAllQuote, buildWarehouseGain, buildWarehouseItems, isBulkSale } from './warehouse-item.func';

describe('warehouse-item.func', () => {
  const registry = new CropRegistry([...DEFAULT_CROPS]);

  it('lists only produce in stock, never seeds', () => {
    const inventory = new InMemoryInventory();
    inventory.add('apple_sapling', 5);
    expect(buildWarehouseItems(registry, inventory)).toEqual([]);

    inventory.add('apple', 4);
    expect(buildWarehouseItems(registry, inventory)).toEqual([jasmine.objectContaining({ itemId: 'apple', label: 'Apple', count: 4 })]);
  });

  it('prices each item at 1 denarius per unit by default', () => {
    const inventory = new InMemoryInventory();
    inventory.add('apple', 4);
    expect(buildWarehouseItems(registry, inventory)[0].price).toBe(1);
  });

  it('leaves the price out of a harvest note', () => {
    const [entry] = buildWarehouseGain(1, [{ itemId: 'apple', quantity: 2 }], registry).entries;
    expect(Object.keys(entry).sort()).toEqual(['icon', 'itemId', 'label', 'quantity']);
  });

  it('uses the picture of the crop in the seed picker', () => {
    const inventory = new InMemoryInventory();
    inventory.add('pear', 1);
    expect(buildWarehouseItems(registry, inventory)[0].icon.image).toBe('/assets/icons/crops/pear_tree.png');
  });

  it('shows one entry for two crops that give the same item', () => {
    const inventory = new InMemoryInventory();
    inventory.add('tomato', 7);
    expect(buildWarehouseItems(registry, inventory).map((i) => [i.itemId, i.count])).toEqual([['tomato', 7]]);
  });

  it('adds up one harvest per item, across crops that give the same item', () => {
    const gain = buildWarehouseGain(1, [{ itemId: 'banana', quantity: 3 }, { itemId: 'tomato', quantity: 2 }, { itemId: 'banana', quantity: 4 }], registry);
    expect(gain.id).toBe(1);
    expect(gain.entries.map((e) => [e.label, e.quantity])).toEqual([['Banana', 7], ['Tomato', 2]]);
  });

  it('is empty when nothing was harvested', () => {
    expect(buildWarehouseGain(2, [], registry)).toEqual({ id: 2, entries: [] });
  });

  describe('buildSellAllQuote', () => {
    it('lists the whole stock of each item at its price, and adds up units and income', () => {
      const inventory = new InMemoryInventory();
      inventory.add('apple', 5);
      inventory.add('pear', 2);
      const items = buildWarehouseItems(registry, inventory).map((item) => (item.itemId === 'pear' ? { ...item, price: 7 } : item));
      const quote = buildSellAllQuote(items);
      expect(quote.lines.map(({ itemId, count, price, earned }) => ({ itemId, count, price, earned }))).toEqual([
        { itemId: 'apple', count: 5, price: 1, earned: 5 },
        { itemId: 'pear', count: 2, price: 7, earned: 14 },
      ]);
      expect(quote.quantity).toBe(7);
      expect(quote.earned).toBe(19);
    });

    it('is empty with nothing in stock', () => {
      expect(buildSellAllQuote([])).toEqual({ lines: [], quantity: 0, earned: 0 });
    });
  });

  it('tells a sale of everything from a sale of one item', () => {
    expect(isBulkSale({ id: 1, lines: [], quantity: 0, earned: 0 })).toBeTrue();
    expect(isBulkSale({ id: 1, itemId: 'apple', label: 'Apple', quantity: 1, earned: 1 })).toBeFalse();
  });
});
