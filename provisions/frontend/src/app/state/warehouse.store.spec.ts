import { TestBed } from '@angular/core/testing';
import { SellAllError, SellError } from '@modules/warehouse/warehouse-item.func';
import { FARM, GAME_STATE_PROVIDERS, InventoryStore, PlayerStore, ShopStore, WarehouseStore } from './index';

describe('WarehouseStore', () => {
  let inventory: InventoryStore;
  let warehouse: WarehouseStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: GAME_STATE_PROVIDERS });
    inventory = TestBed.inject(InventoryStore);
    warehouse = TestBed.inject(WarehouseStore);
  });

  it('shares its stock with the farm', () => {
    expect(TestBed.inject(FARM).inventory).toBe(inventory);
  });

  it('follows every change of the stock, not only a harvest', () => {
    const [crop] = TestBed.inject(FARM).registry.all();
    expect(warehouse.items()).toEqual([]);
    inventory.add(crop.harvestItemId, 4);
    expect(warehouse.items()).toEqual([jasmine.objectContaining({ itemId: crop.harvestItemId, count: 4 })]);
    expect(warehouse.count()).toBe(4);
    inventory.remove(crop.harvestItemId, 4);
    expect(warehouse.items()).toEqual([]);
  });

  it('drops a seed from the list when the last one is gone', () => {
    const [seed] = warehouse.seeds();
    inventory.remove(seed.seedItemId, seed.count);
    expect(warehouse.seeds().some((option) => option.seedItemId === seed.seedItemId)).toBeFalse();
  });

  describe('supplies', () => {
    it('has both tabs, empty, before anything is bought', () => {
      expect(warehouse.supplies()).toEqual([
        { id: 'fertilizer', items: [] },
        { id: 'pesticide', items: [] },
      ]);
      expect(warehouse.supplyCount()).toBe(0);
    });

    it('puts what the shop sells in the tab of its kind, with the units bought', () => {
      const shop = TestBed.inject(ShopStore);
      TestBed.inject(PlayerStore).update({ silver: 1000 });
      const item = (key: string) => shop.items().find((entry) => entry.key === key)!;
      shop.add(item('fertilizer:npk'), 3);
      shop.add(item('pesticide:sulphur'), 2);
      expect(shop.checkout().ok).toBeTrue();

      const [fertilizer, pesticide] = warehouse.supplies();
      expect(fertilizer.items).toEqual([jasmine.objectContaining({ itemId: 'fertilizer_npk', tab: 'fertilizer', count: 3 })]);
      expect(pesticide.items).toEqual([jasmine.objectContaining({ itemId: 'pesticide_sulphur', tab: 'pesticide', count: 2 })]);
      expect(warehouse.supplyCount()).toBe(5);
    });

    it('keeps supplies out of the produce for sale', () => {
      inventory.add('fertilizer_npk', 2);
      expect(warehouse.items()).toEqual([]);
      expect(warehouse.count()).toBe(0);
    });
  });

  it('gives each harvest an id of its own', () => {
    warehouse.showGain([]);
    warehouse.showGain([]);
    expect(warehouse.gain()).toEqual({ id: 2, entries: [] });
  });

  describe('selling', () => {
    let player: PlayerStore;
    const apple = 'apple';

    beforeEach(() => {
      player = TestBed.inject(PlayerStore);
      inventory.add(apple, 10);
    });

    it('takes the produce and pays 1 denarius per unit', () => {
      const silver = player.state().silver;
      const result = warehouse.sell(apple, 4);
      expect(result).toEqual({ ok: true, sale: jasmine.objectContaining({ itemId: apple, label: 'Apple', quantity: 4, earned: 4 }) });
      expect(inventory.count(apple)).toBe(6);
      expect(player.state().silver).toBe(silver + 4);
      expect(warehouse.silver()).toBe(silver + 4);
      expect(warehouse.sale()).toEqual(jasmine.objectContaining({ quantity: 4, earned: 4 }));
    });

    it('drops the item from the list when the whole stock is sold', () => {
      expect(warehouse.sell(apple, 10).ok).toBeTrue();
      expect(warehouse.items()).toEqual([]);
    });

    it('pays no gold', () => {
      const gold = player.state().gold;
      warehouse.sell(apple, 10);
      expect(player.state().gold).toBe(gold);
    });

    it('gives each sale an id of its own', () => {
      warehouse.sell(apple, 1);
      warehouse.sell(apple, 1);
      expect(warehouse.sale()?.id).toBe(2);
    });

    const refuses = (itemId: string, quantity: number, code: SellError['code']): void => {
      const silver = player.state().silver;
      const result = warehouse.sell(itemId, quantity);
      expect(result.ok).toBeFalse();
      expect(!result.ok && result.error.code).toBe(code);
      expect(inventory.count(apple)).toBe(10);
      expect(player.state().silver).toBe(silver);
      expect(warehouse.sale()).toBeNull();
    };

    it('refuses more than the stock and changes nothing', () => refuses(apple, 11, 'stock'));
    it('refuses a quantity of 0 or less', () => {
      refuses(apple, 0, 'quantity');
      refuses(apple, -3, 'quantity');
    });
    it('refuses a quantity that is not a whole number', () => refuses(apple, 1.5, 'quantity'));
    it('refuses produce that is not in stock', () => refuses('pear', 1, 'unknown'));
    it('refuses seeds, which are not produce', () => {
      const [seed] = warehouse.seeds();
      refuses(seed.seedItemId, 1, 'unknown');
    });
  });

  describe('selling everything at once', () => {
    let player: PlayerStore;

    beforeEach(() => {
      player = TestBed.inject(PlayerStore);
      inventory.add('apple', 10);
      inventory.add('pear', 4);
    });

    it('sells every reviewed line in one go and pays the total', () => {
      const silver = player.state().silver;
      const result = warehouse.sellAll([
        { itemId: 'apple', quantity: 10 },
        { itemId: 'pear', quantity: 4 },
      ]);
      expect(result).toEqual({
        ok: true,
        sale: {
          id: 1,
          lines: [
            { itemId: 'apple', label: 'Apple', quantity: 10, earned: 10 },
            { itemId: 'pear', label: 'Pear', quantity: 4, earned: 4 },
          ],
          quantity: 14,
          earned: 14,
        },
      });
      expect(warehouse.items()).toEqual([]);
      expect(player.state().silver).toBe(silver + 14);
      expect(warehouse.sale()).toEqual(jasmine.objectContaining({ quantity: 14, earned: 14 }));
    });

    it('sells what was reviewed, not stock that came in after', () => {
      inventory.add('apple', 3);
      expect(warehouse.sellAll([{ itemId: 'apple', quantity: 10 }]).ok).toBeTrue();
      expect(inventory.count('apple')).toBe(3);
      expect(inventory.count('pear')).toBe(4);
    });

    it('adds up lines of the same item', () => {
      const result = warehouse.sellAll([
        { itemId: 'apple', quantity: 4 },
        { itemId: 'apple', quantity: 6 },
      ]);
      expect(result.ok && result.sale.lines).toEqual([{ itemId: 'apple', label: 'Apple', quantity: 10, earned: 10 }]);
      expect(inventory.count('apple')).toBe(0);
    });

    it('counts its id on from the single sales', () => {
      warehouse.sell('apple', 1);
      warehouse.sellAll([{ itemId: 'pear', quantity: 4 }]);
      expect(warehouse.sale()?.id).toBe(2);
    });

    const refusesAll = (requests: { itemId: string; quantity: number }[], error: SellAllError): void => {
      const silver = player.state().silver;
      expect(warehouse.sellAll(requests)).toEqual({ ok: false, error });
      expect(inventory.count('apple')).toBe(10);
      expect(inventory.count('pear')).toBe(4);
      expect(player.state().silver).toBe(silver);
      expect(warehouse.sale()).toBeNull();
    };

    it('refuses an empty list', () => refusesAll([], { code: 'empty' }));
    it('sells nothing when one line is more than the stock', () =>
      refusesAll(
        [
          { itemId: 'apple', quantity: 10 },
          { itemId: 'pear', quantity: 5 },
        ],
        { code: 'stock', have: 4, itemId: 'pear' },
      ));
    it('sells nothing when lines of one item add up to more than the stock', () =>
      refusesAll(
        [
          { itemId: 'apple', quantity: 6 },
          { itemId: 'apple', quantity: 6 },
        ],
        { code: 'stock', have: 10, itemId: 'apple' },
      ));
    it('sells nothing when one line is not produce in stock', () =>
      refusesAll(
        [
          { itemId: 'apple', quantity: 10 },
          { itemId: 'plum', quantity: 1 },
        ],
        { code: 'unknown', itemId: 'plum' },
      ));
    it('sells nothing when one line has a quantity that is not a whole number of at least 1', () => {
      refusesAll([{ itemId: 'pear', quantity: 0 }], { code: 'quantity', itemId: 'pear' });
      refusesAll([{ itemId: 'pear', quantity: 1.5 }], { code: 'quantity', itemId: 'pear' });
    });
  });
});
