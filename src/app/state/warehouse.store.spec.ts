import { TestBed } from '@angular/core/testing';
import { SellError } from '@modules/warehouse/warehouse-item.func';
import { FARM, GAME_STATE_PROVIDERS, InventoryStore, PlayerStore, WarehouseStore } from './index';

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
});
