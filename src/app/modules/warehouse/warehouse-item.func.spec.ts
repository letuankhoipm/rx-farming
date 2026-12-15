import { CropRegistry, DEFAULT_CROPS, InMemoryInventory } from '@farming/index';
import { buildWarehouseGain, buildWarehouseItems } from './warehouse-item.func';

describe('warehouse-item.func', () => {
  const registry = new CropRegistry([...DEFAULT_CROPS]);

  it('lists only produce in stock, never seeds', () => {
    const inventory = new InMemoryInventory();
    inventory.add('apple_sapling', 5);
    expect(buildWarehouseItems(registry, inventory)).toEqual([]);

    inventory.add('apple', 4);
    expect(buildWarehouseItems(registry, inventory)).toEqual([jasmine.objectContaining({ itemId: 'apple', label: 'Apple', count: 4 })]);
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
    expect(gain.entries.map((e) => [e.label, e.quantity])).toEqual([['Tomato', 2], ['Banana', 7]]);
  });

  it('is empty when nothing was harvested', () => {
    expect(buildWarehouseGain(2, [], registry)).toEqual({ id: 2, entries: [] });
  });
});
