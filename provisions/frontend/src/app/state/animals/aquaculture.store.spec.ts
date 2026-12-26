import { NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AQUA_CLOCK, AQUA_SEED, AquacultureStore } from './aquaculture.store';
import { PlayerStore } from '../player/player.store';

const MINUTE = 60_000;
const T0 = 1_700_000_000_000;

describe('AquacultureStore', () => {
  let now: number;
  let store: AquacultureStore;
  let player: PlayerStore;

  function make(): AquacultureStore {
    return TestBed.inject(AquacultureStore);
  }

  beforeEach(() => {
    now = T0;
    TestBed.configureTestingModule({
      providers: [
        PlayerStore,
        AquacultureStore,
        { provide: AQUA_CLOCK, useValue: () => now },
        { provide: AQUA_SEED, useValue: () => 1 },
      ],
    });
    store = make();
    player = TestBed.inject(PlayerStore);
    player.update({ level: 5, xp: 0, xpToNext: 500, silver: 1000 });
  });

  afterEach(() => store.stop());

  it('pays for stock with the player coins, and a refused action takes nothing', () => {
    expect(store.stock('pond-1', 'tilapia').ok).toBeTrue();
    expect(player.state().silver).toBe(960);
    expect(store.stock('pond-1', 'shrimp').ok).toBeFalse();
    player.update({ silver: 10 });
    expect(store.stock('pond-2', 'tilapia')).toEqual({ ok: false, error: { code: 'coins', need: 30 } });
    expect(player.state().silver).toBe(10);
    expect(store.plots('pond')()[1].status).toBe('empty');
  });

  it('runs a full cycle in the pond: stock, feed, harvest, sell', () => {
    store.stock('pond-1', 'tilapia');
    for (let i = 0; i < 3; i++) {
      now += 5 * MINUTE;
      expect(store.feed('pond-1').ok).toBeTrue();
    }
    now += 5 * MINUTE;
    store.tick();
    expect(store.plots('pond')()[0].status).toBe('ready');
    expect(store.harvest('pond-1').ok).toBeTrue();
    expect(player.state().xp).toBe(15);
    expect(store.region('pond')()?.catch).toEqual([{ species: jasmine.objectContaining({ id: 'tilapia' }), count: 6 }]);
    expect(store.sellAll('pond').ok).toBeTrue();
    expect(player.state().silver).toBe(1000 - 40 - 3 * 5 + 6 * 18);
  });

  it('cannot open Offshore at level 5, and opens it at level 10 for 5,000 coins', () => {
    expect(store.isOpen('offshore')).toBeFalse();
    expect(store.unlock('offshore')).toEqual({ ok: false, error: { code: 'level', need: 10 } });
    player.update({ level: 10, silver: 6000 });
    expect(store.region('offshore')()?.access.unlock).toEqual({ level: 10, cost: 5000, levelOk: true, coinsOk: true });
    expect(store.unlock('offshore').ok).toBeTrue();
    expect(player.state().silver).toBe(1000);
    expect(store.isOpen('offshore')).toBeTrue();
  });

  it('lists the regions that need a level as level unlocks, and not the open ones', () => {
    const locked = store.config.regions.filter((region) => region.unlock !== null);
    expect(locked.length).toBeGreaterThan(0);
    expect(locked.length).toBeLessThan(store.config.regions.length);
    expect(store.levelUnlocks()).toEqual(locked.map((region) => ({ kind: 'region', id: region.id, name: region.name, level: region.unlock!.level })));
  });

  it('bumps the revision for actions, not for time going by', () => {
    const before = store.revision();
    store.stock('pond-1', 'tilapia');
    expect(store.revision()).toBe(before + 1);
    now += 10 * MINUTE;
    store.tick();
    expect(store.revision()).toBe(before + 1);
    expect(store.plots('pond')()[0].growth).toBeGreaterThan(0);
  });

  it('runs the time gone by since the save on restore (growth continues offline)', () => {
    store.stock('pond-1', 'tilapia');
    const saved = JSON.parse(JSON.stringify(store.toSave()));
    now += 8 * MINUTE;
    const other = new AquacultureStore(player, TestBed.inject(NgZone), () => now, () => 2);
    expect(other.restore(saved)).toBeTrue();
    expect(other.plots('pond')()[0].growth).toBeCloseTo(0.4, 5);
    expect(other.restore(null)).toBeFalse();
  });

  it('reports what the simulation did as numbered batches', () => {
    store.stock('pond-1', 'tilapia');
    store.state().plots['pond-1'].growth = 0.95;
    now += 2 * MINUTE;
    store.tick();
    const batch = store.events();
    expect(batch.id).toBe(1);
    expect(batch.events).toContain({ type: 'ready', regionId: 'pond', plotId: 'pond-1', speciesId: 'tilapia' });
  });

  it('shows the water, salinity and storm of each region', () => {
    const pond = store.region('pond')();
    expect(pond?.maintenance).toBe('aerate');
    expect(pond?.water).toEqual({ oxygen: 100, cleanliness: 100 });
    const bay = store.region('sea-bay')();
    expect(bay?.salinity).not.toBeNull();
    expect(bay?.maintenance).toBe('clean');
    const offshore = store.region('offshore')();
    expect(offshore?.storm).toBe('calm');
    expect(offshore?.stormInMs).toBeNull();
    now = store.state().storms['offshore'].nextAt - 5 * MINUTE;
    store.tick();
    expect(store.region('offshore')()?.storm).toBe('warning');
    expect(store.region('offshore')()?.stormInMs).toBe(5 * MINUTE);
    expect(store.region('moon')()).toBeNull();
    expect(store.regions().map((region) => region.config.id)).toEqual(['farm', 'pond', 'sea-bay', 'offshore']);
  });

  it('lets time go by on its own once started', () => {
    jasmine.clock().install();
    try {
      store.stock('pond-1', 'tilapia');
      store.start();
      store.start();
      now += 2 * MINUTE;
      jasmine.clock().tick(1000);
      expect(store.plots('pond')()[0].growth).toBeCloseTo(0.1, 5);
      store.stop();
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
