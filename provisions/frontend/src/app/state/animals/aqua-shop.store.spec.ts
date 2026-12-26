import { TestBed } from '@angular/core/testing';
import { AquaGood, juvenileKey, tileIndex } from '@aquaculture/index';
import { AquaShopStore } from './aqua-shop.store';
import { AQUA_CLOCK, AQUA_SEED, AquacultureStore } from './aquaculture.store';
import { PlayerStore } from '../player/player.store';
import { SeaFarmStore } from './sea-farm.store';

const MINUTE = 60_000;
const T0 = 1_700_000_000_000;

describe('AquaShopStore', () => {
  let now: number;
  let shop: AquaShopStore;
  let sea: SeaFarmStore;
  let aqua: AquacultureStore;
  let player: PlayerStore;

  const good = (key: string): AquaGood => shop.goods().find((entry) => entry.key === key)!;
  const coins = (): number => player.state().silver;

  beforeEach(() => {
    now = T0;
    TestBed.configureTestingModule({
      providers: [PlayerStore, SeaFarmStore, AquacultureStore, AquaShopStore, { provide: AQUA_CLOCK, useValue: () => now }, { provide: AQUA_SEED, useValue: () => 1 }],
    });
    shop = TestBed.inject(AquaShopStore);
    sea = TestBed.inject(SeaFarmStore);
    aqua = TestBed.inject(AquacultureStore);
    player = TestBed.inject(PlayerStore);
    player.update({ level: 5, xp: 0, xpToNext: 500, silver: 1000 });
  });

  afterEach(() => {
    sea.stop();
    aqua.stop();
  });

  describe('cart', () => {
    it('adds packs of a good up to its limit, and says how many went in', () => {
      expect(shop.add(good('seed:tilapia'), 3)).toBe(3);
      expect(shop.add(good('tank'), 2)).toBe(1);
      expect(shop.add(good('tank'))).toBe(0);
      expect(shop.count()).toBe(4);
      expect(shop.total()).toBe(3 * 40 + 400);
    });

    it('does not take a locked good', () => {
      expect(shop.add(good('seed:cobia'))).toBe(0);
      expect(shop.add(good('sea:reef_squid'))).toBe(0);
      expect(shop.count()).toBe(0);
    });

    it('changes, removes and clears lines', () => {
      shop.add(good('seed:tilapia'), 2);
      shop.add(good('supply:feed:fish_pellet'));
      shop.setQty(good('seed:tilapia'), 5);
      expect(shop.qtyInCart('seed:tilapia')).toBe(5);
      shop.setQty(good('seed:tilapia'), 0);
      expect(shop.rows().map((row) => row.good.key)).toEqual(['supply:feed:fish_pellet']);
      shop.remove('supply:feed:fish_pellet');
      shop.add(good('seed:shrimp'));
      shop.clear();
      expect(shop.count()).toBe(0);
    });
  });

  describe('checkout', () => {
    it('buys a cart of goods of every region at once: juveniles, seed stock, supplies and the tank', () => {
      shop.add(good('sea:whiteleg_shrimp'), 2);
      shop.add(good('seed:tilapia'), 3);
      shop.add(good('supply:med:probiotic'));
      shop.add(good('tank'));
      const total = shop.total();
      const result = shop.checkout();
      expect(result).toEqual({ ok: true, count: 7, coins: total });
      expect(coins()).toBe(1000 - total);
      expect(sea.state().inventory[juvenileKey('whiteleg_shrimp')]).toBe(100);
      expect(sea.state().inventory['med:probiotic']).toBe(1);
      expect(sea.state().tank.level).toBe(1);
      expect(aqua.state().juveniles['tilapia']).toBe(3);
      expect(shop.count()).toBe(0);
    });

    it('buys nothing when the coins do not cover the whole cart', () => {
      player.update({ level: 5, xp: 0, xpToNext: 500, silver: 300 });
      shop.add(good('seed:tilapia'), 3);
      shop.add(good('tank'));
      const before = { sea: sea.state(), aqua: aqua.state() };
      expect(shop.checkout()).toEqual({ ok: false, error: { code: 'coins', need: 220 } });
      expect(coins()).toBe(300);
      expect(sea.state()).toBe(before.sea);
      expect(aqua.state()).toBe(before.aqua);
      expect(shop.rows().length).toBe(2);
    });

    it('refuses an empty cart', () => {
      expect(shop.checkout()).toEqual({ ok: false, error: { code: 'empty' } });
    });

    it('stocks a pond plot with the seed stock bought, without paying again', () => {
      shop.add(good('seed:tilapia'));
      shop.checkout();
      const silver = coins();
      expect(aqua.stock('pond-1', 'tilapia').ok).toBeTrue();
      expect(coins()).toBe(silver);
      expect(aqua.state().juveniles['tilapia']).toBeUndefined();
    });

    it('stocks a Sea bay tile with the juveniles bought', () => {
      shop.add(good('sea:whiteleg_shrimp'));
      shop.checkout();
      expect(sea.stock(tileIndex(sea.config, 1, 1), 'whiteleg_shrimp', 50).ok).toBeTrue();
    });
  });

  describe('selling', () => {
    function harvestShrimp(): void {
      sea.buyJuveniles('whiteleg_shrimp');
      const tile = tileIndex(sea.config, 1, 1);
      sea.stock(tile, 'whiteleg_shrimp', 50);
      for (let minute = 0; minute < 60 && !sea.tile(tile)!.ready; minute++) {
        now += MINUTE;
        sea.tick();
        const view = sea.tile(tile)!;
        if (view.allows.treat) {
          sea.buySupply('med:probiotic');
          sea.treat(tile);
        }
        if (view.allows.feed) {
          if (view.feedOwned < view.feedUnits) sea.buySupply('feed:shrimp_pellet', 2);
          sea.feed(tile);
        }
        if (view.water.cleanliness < 80) sea.clean(tile);
      }
      expect(sea.harvest(tile).ok).toBeTrue();
    }

    function harvestTilapia(): void {
      aqua.stock('pond-1', 'tilapia');
      for (let minute = 0; minute < 240 && aqua.plots('pond')().find((plot) => plot.id === 'pond-1')!.status !== 'ready'; minute++) {
        now += MINUTE;
        aqua.tick();
        if (aqua.plots('pond')().find((plot) => plot.id === 'pond-1')!.canFeed) aqua.feed('pond-1');
        if (aqua.plots('pond')().find((plot) => plot.id === 'pond-1')!.status === 'sick') aqua.maintain('pond', null);
      }
      expect(aqua.harvest('pond-1').ok).toBeTrue();
    }

    it('lists and sells a lot of the holding tank whole, for its value', () => {
      player.update({ level: 5, xp: 0, xpToNext: 500, silver: 5000 });
      harvestShrimp();
      const row = shop.sellRows().find((entry) => entry.kind === 'lot')!;
      const value = shop.sellValue(row, 1);
      const silver = coins();
      expect(shop.sell(row, 1)).toEqual({ ok: true, count: row.count, coins: value });
      expect(coins()).toBe(silver + value);
      expect(sea.state().tank.lots.length).toBe(0);
    });

    it('sells part of the catch of a pond', () => {
      player.update({ level: 5, xp: 0, xpToNext: 500, silver: 5000 });
      harvestTilapia();
      const row = shop.sellRows().find((entry) => entry.key === 'catch:tilapia')!;
      expect(row.regionId).toBe('pond');
      const result = shop.sell(row, 1);
      expect(result.ok && result.coins).toBe(18);
      expect(aqua.state().catch['tilapia']).toBe(row.count - 1);
    });

    it('sells all the seafood of every region at once', () => {
      player.update({ level: 5, xp: 0, xpToNext: 500, silver: 5000 });
      harvestShrimp();
      harvestTilapia();
      // The pond took time to grow: the tank's lots lost freshness meanwhile.
      sea.tick();
      const value = shop.produceValue();
      const silver = coins();
      const result = shop.sellAllProduce();
      expect(result.ok && result.coins).toBe(value);
      expect(coins()).toBe(silver + value);
      expect(shop.sellRows().filter((row) => row.produce).length).toBe(0);
    });

    it('refuses to sell all when there is no seafood', () => {
      expect(shop.sellAllProduce()).toEqual({ ok: false, error: { code: 'nothing' } });
    });

    it('buys back goods not used at half their price: Sea bay supplies and pond seed stock', () => {
      shop.add(good('seed:shrimp'), 2);
      shop.add(good('supply:gear:aerator'));
      shop.checkout();
      const silver = coins();
      const seed = shop.sellRows().find((entry) => entry.key === 'seed:shrimp')!;
      expect(shop.sell(seed, 2)).toEqual({ ok: true, count: 2, coins: 60 });
      const aerator = shop.sellRows().find((entry) => entry.key === 'item:gear:aerator')!;
      expect(shop.sell(aerator, 1)).toEqual({ ok: true, count: 1, coins: 60 });
      expect(coins()).toBe(silver + 120);
      expect(sea.state().inventory['gear:aerator']).toBeUndefined();
    });

    it('refuses to sell more than is owned, and changes nothing', () => {
      const pellets = shop.sellRows().find((entry) => entry.key === 'item:feed:shrimp_pellet')!;
      expect(shop.sell(pellets, pellets.count + 1)).toEqual({ ok: false, error: { code: 'quantity' } });
      expect(coins()).toBe(1000);
    });
  });

  it('keeps the goods bought after a restart, with the farms that hold them', () => {
    shop.add(good('seed:tilapia'), 2);
    shop.add(good('supply:feed:fish_pellet'));
    shop.checkout();
    const saved = { sea: JSON.parse(JSON.stringify(sea.toSave())), aqua: JSON.parse(JSON.stringify(aqua.toSave())) };
    sea.restore(null);
    aqua.restore(null);
    expect(good('seed:tilapia').owned).toBe(0);
    sea.restore(saved.sea);
    aqua.restore(saved.aqua);
    expect(good('seed:tilapia').owned).toBe(2);
    expect(good('supply:feed:fish_pellet').owned).toBe(20);
  });
});
