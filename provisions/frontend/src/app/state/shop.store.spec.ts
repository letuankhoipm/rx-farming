import { TestBed } from '@angular/core/testing';
import { FARM, createFarm } from './farm.token';
import { InventoryStore } from './inventory.store';
import { LandStore } from './land.store';
import { PlayerStore } from './player.store';
import { ShopStore } from './shop.store';

describe('ShopStore', () => {
  let shop: ShopStore;
  let player: PlayerStore;
  let inventory: InventoryStore;
  let land: LandStore;

  const item = (key: string) => shop.items().find((i) => i.key === key)!;
  const seed = () => shop.items().find((i) => i.tab === 'seeds' && !i.locked)!;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [InventoryStore, { provide: FARM, useFactory: createFarm }, LandStore, PlayerStore, ShopStore],
    });
    shop = TestBed.inject(ShopStore);
    player = TestBed.inject(PlayerStore);
    inventory = TestBed.inject(InventoryStore);
    land = TestBed.inject(LandStore);
  });

  it('lists the four tabs, with every crop as a seed', () => {
    const tabs = new Set(shop.items().map((i) => i.tab));
    expect([...tabs]).toEqual(['seeds', 'soil', 'fertilizer', 'pesticide']);
    expect(shop.items().filter((i) => i.tab === 'pesticide').length).toBe(1);
  });

  it('shows a seed above the player level as locked and refuses to add it', () => {
    const locked = shop.items().find((i) => i.locked)!;
    expect(locked.unlockLevel).toBeGreaterThan(player.state().level);
    expect(shop.add(locked)).toBe(0);
    expect(shop.cart()).toEqual([]);
  });

  it('pays seeds, fertilizer and pest control in denarius and fills the inventory', () => {
    const s = seed();
    const f = item('fertilizer:npk');
    const before = player.state().silver;
    const stock = inventory.count(s.itemId!);
    shop.add(s, 2);
    shop.add(f, 1);
    const cost = s.price * 2 + f.price;
    const result = shop.checkout();
    expect(result.ok).toBeTrue();
    expect(player.state().silver).toBe(before - cost);
    expect(inventory.count(s.itemId!)).toBe(stock + 2);
    expect(inventory.count(f.itemId!)).toBe(1);
    expect(shop.cart()).toEqual([]);
  });

  it('has no stock limit: a big quantity is accepted', () => {
    expect(shop.add(seed(), 500)).toBe(500);
  });

  it('reports the exact missing denarius and changes nothing', () => {
    const s = seed();
    player.update({ silver: s.price - 15 });
    shop.add(s, 1);
    const stock = inventory.count(s.itemId!);
    const result = shop.checkout();
    expect(result).toEqual({ ok: false, error: { code: 'short', silver: 15, gold: 0 } });
    expect(player.state().silver).toBe(s.price - 15);
    expect(inventory.count(s.itemId!)).toBe(stock);
    expect(shop.count()).toBe(1);
  });

  it('refuses an empty cart', () => {
    expect(shop.checkout()).toEqual({ ok: false, error: { code: 'empty' } });
  });

  it('prices land in aureus: 10 each, and opens a block per parcel', () => {
    const soil = item('soil:latium');
    expect(soil.currency).toBe('gold');
    expect(soil.price).toBe(10);
    const unlocked = land.usableTiles();
    const left = shop.landLeft();
    player.update({ gold: 10 });
    shop.add(soil, 1);
    expect(shop.checkout().ok).toBeTrue();
    expect(player.state().gold).toBe(0);
    expect(shop.landLeft()).toBe(left - 1);
    expect(land.usableTiles()).toBeGreaterThan(unlocked);
    expect(shop.soilsOwned().get('latium')).toBe(1);
  });

  it('says how many aureus are missing for land and keeps the land closed', () => {
    player.update({ gold: 4 });
    shop.add(item('soil:tiber'), 1);
    const left = shop.landLeft();
    expect(shop.checkout()).toEqual({ ok: false, error: { code: 'short', silver: 0, gold: 6 } });
    expect(shop.landLeft()).toBe(left);
  });

  it('never lets the cart hold more land than is left, across soils', () => {
    const left = shop.landLeft();
    expect(shop.add(item('soil:sand'), left + 3)).toBe(left);
    expect(shop.add(item('soil:limestone'), 1)).toBe(0);
    expect(shop.maxQty(item('soil:limestone'))).toBe(0);
  });

  it('adds up one line per item and removes a single line', () => {
    const s = seed();
    shop.add(s, 1);
    shop.add(s, 2);
    shop.add(item('pesticide:sulphur'), 1);
    expect(shop.qtyInCart(s.key)).toBe(3);
    expect(shop.lines().length).toBe(2);
    shop.remove(s.key);
    expect(shop.lines().map((l) => l.item.key)).toEqual(['pesticide:sulphur']);
  });

  it('sums the two currencies apart', () => {
    shop.add(seed(), 1);
    shop.add(item('soil:sand'), 1);
    expect(shop.totals()).toEqual({ silver: seed().price, gold: 10 });
  });

  it('keeps money, items and bought land across a save', () => {
    player.update({ gold: 10 });
    shop.add(item('soil:sand'), 1);
    shop.add(item('fertilizer:compost'), 3);
    shop.checkout();
    const saved = JSON.parse(JSON.stringify(shop.toSave()));
    player.update({ silver: 1, gold: 99 });
    inventory.restore({});
    expect(shop.restore(saved)).toBeTrue();
    expect(player.state().silver).toBe(saved.silver);
    expect(player.state().gold).toBe(0);
    expect(inventory.count('fertilizer_compost')).toBe(3);
    expect(shop.soilsOwned().get('sand')).toBe(1);
  });

  it('ignores a broken save', () => {
    const silver = player.state().silver;
    expect(shop.restore(null)).toBeFalse();
    expect(shop.restore({ version: 9 })).toBeFalse();
    expect(shop.restore({ version: 1, silver: -5, gold: 'x', items: { a: -1, b: 2.5, c: 4 }, blockSoils: { nope: 'sand' } })).toBeTrue();
    expect(player.state().silver).toBe(silver);
    expect(inventory.count('c')).toBe(4);
    expect(inventory.count('a')).toBe(0);
    expect(shop.blockSoils()).toEqual({});
  });
});
