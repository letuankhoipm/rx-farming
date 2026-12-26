import { TestBed } from '@angular/core/testing';
import { LAND_KEY } from '@state/shop/shop-catalog.func';
import { FARM, createFarm } from '../farm/farm.token';
import { InventoryStore } from '../player/inventory.store';
import { LandStore } from '../farm/land.store';
import { PlayerStore } from '../player/player.store';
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
    expect([...tabs]).toEqual(['seeds', 'land', 'fertilizer', 'pesticide']);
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

  describe('land', () => {
    const unlocked = (): string[] => land.blocks().filter((b) => b.status === 'unlocked').map((b) => b.id);

    it('sells one kind of land, with no soil types: a block for 10,000 denarius', () => {
      const blocks = shop.items().filter((i) => i.tab === 'land');
      expect(blocks.map((b) => b.key)).toEqual([LAND_KEY]);
      expect(blocks[0]).toEqual(jasmine.objectContaining({ price: 10000, currency: 'silver', itemId: null, locked: false }));
    });

    it('opens the block next to the starter block, and takes 10,000 denarius', () => {
      player.update({ silver: 10000 });
      const left = shop.landLeft();
      shop.add(item(LAND_KEY), 1);
      expect(shop.checkout()).toEqual({ ok: true, totals: { silver: 10000, gold: 0 }, count: 1 });
      expect(player.state().silver).toBe(0);
      expect(unlocked()).toEqual(['block-0-0', 'block-1-0']);
      expect(shop.landLeft()).toBe(left - 1);
      expect(shop.landOwned()).toBe(2);
    });

    it('grows the land outward when several blocks are bought at once', () => {
      player.update({ silver: 30000 });
      shop.add(item(LAND_KEY), 3);
      expect(shop.checkout().ok).toBeTrue();
      expect(unlocked()).toEqual(['block-0-0', 'block-1-0', 'block-2-0', 'block-0-1']);
    });

    it('keeps growing from the land already owned on the next purchase', () => {
      player.update({ silver: 20000 });
      shop.add(item(LAND_KEY), 1);
      shop.checkout();
      shop.add(item(LAND_KEY), 1);
      shop.checkout();
      expect(unlocked()).toEqual(['block-0-0', 'block-1-0', 'block-0-1']);
    });

    it('says how many denarius are missing for land and keeps the land closed', () => {
      player.update({ silver: 9999 });
      shop.add(item(LAND_KEY), 1);
      const left = shop.landLeft();
      expect(shop.checkout()).toEqual({ ok: false, error: { code: 'short', silver: 1, gold: 0 } });
      expect(shop.landLeft()).toBe(left);
      expect(player.state().silver).toBe(9999);
    });

    it('never lets the cart hold more land than is left', () => {
      const left = shop.landLeft();
      expect(shop.add(item(LAND_KEY), left + 3)).toBe(left);
      expect(shop.add(item(LAND_KEY), 1)).toBe(0);
      expect(shop.maxQty(item(LAND_KEY))).toBe(left);
    });

    it('refuses land once every block is open', () => {
      land.blocks().forEach((b) => land.unlock(b.id));
      expect(shop.landLeft()).toBe(0);
      expect(shop.add(item(LAND_KEY), 1)).toBe(0);
    });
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

  it('adds land and seeds up in denarius', () => {
    shop.add(seed(), 1);
    shop.add(item(LAND_KEY), 1);
    expect(shop.totals()).toEqual({ silver: seed().price + 10000, gold: 0 });
  });

  it('keeps money and items across a save, and saves no soil per block', () => {
    player.update({ silver: 20000, gold: 3 });
    shop.add(item(LAND_KEY), 1);
    shop.add(item('fertilizer:compost'), 3);
    shop.checkout();
    const saved = JSON.parse(JSON.stringify(shop.toSave()));
    expect(Object.keys(saved).sort()).toEqual(['gold', 'items', 'silver', 'version']);
    player.update({ silver: 1, gold: 99 });
    inventory.restore({});
    expect(shop.restore(saved)).toBeTrue();
    expect(player.state().silver).toBe(saved.silver);
    expect(player.state().gold).toBe(3);
    expect(inventory.count('fertilizer_compost')).toBe(3);
  });

  it('reads an older save that still names a soil per block, and ignores that part', () => {
    expect(shop.restore({ version: 1, silver: 500, gold: 2, items: { c: 4 }, blockSoils: { 'block-0-0': 'sand' } })).toBeTrue();
    expect(player.state().silver).toBe(500);
    expect(inventory.count('c')).toBe(4);
    expect(shop.toSave()).toEqual({ version: 1, silver: 500, gold: 2, items: { c: 4 } });
  });

  it('ignores a broken save', () => {
    const silver = player.state().silver;
    expect(shop.restore(null)).toBeFalse();
    expect(shop.restore({ version: 9 })).toBeFalse();
    expect(shop.restore({ version: 1, silver: -5, gold: 'x', items: { a: -1, b: 2.5, c: 4 } })).toBeTrue();
    expect(player.state().silver).toBe(silver);
    expect(inventory.count('c')).toBe(4);
    expect(inventory.count('a')).toBe(0);
  });
});
