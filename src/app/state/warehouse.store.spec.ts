import { TestBed } from '@angular/core/testing';
import { FARM, GAME_STATE_PROVIDERS, InventoryStore, WarehouseStore } from './index';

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
});
