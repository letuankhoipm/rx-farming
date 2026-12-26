import { TestBed } from '@angular/core/testing';
import { createDemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { buildShopItems } from '@modules/shop/shop-catalog.func';
import { AquacultureStore } from './aquaculture.store';
import { FARM } from './farm.token';
import { LevelUnlockService } from './level-unlock.service';
import { LivestockStore } from './livestock.store';
import { SeaFarmStore } from './sea-farm.store';

const name = (en: string) => ({ en, vi: `${en} (vi)` });

describe('LevelUnlockService', () => {
  let service: LevelUnlockService;
  const farm = createDemoFarm();
  const lockedSeeds = buildShopItems(farm.registry, 0).filter((item) => item.tab === 'seeds' && item.unlockLevel !== undefined);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        LevelUnlockService,
        { provide: FARM, useValue: farm },
        {
          provide: LivestockStore,
          useValue: {
            config: { pens: [{ id: 'coop', name: name('Coop'), unlockLevel: 1 }, { id: 'barn', name: name('Barn'), unlockLevel: 3 }] },
            factory: { catalog: { all: () => [{ id: 'cow', name: name('Cow'), unlockLevel: 3 }] } },
          },
        },
        { provide: SeaFarmStore, useValue: { factory: { catalog: { all: () => [{ id: 'oyster', name: name('Oyster'), unlockLevel: 6 }] } } } },
        {
          provide: AquacultureStore,
          useValue: { config: { regions: [{ id: 'farm', name: name('Farm'), unlock: null }, { id: 'reef', name: name('Reef'), unlock: { level: 6, cost: 10 } }] } },
        },
      ],
    });
    service = TestBed.inject(LevelUnlockService);
  });

  it('lists the locked seeds of the shop by their unlock level', () => {
    expect(lockedSeeds.length).toBeGreaterThan(0);
    const seed = lockedSeeds[0];
    const found = service.all().find((unlock) => unlock.kind === 'seed' && unlock.id === seed.id);
    expect(found).toEqual({ kind: 'seed', id: seed.id, name: seed.name, level: seed.unlockLevel! });
  });

  it('lists pens, animals, Sea Bay species and the regions that need a level, but not the open regions', () => {
    const others = service.all().filter((unlock) => unlock.kind !== 'seed');
    expect(others.map((unlock) => `${unlock.kind}:${unlock.id}@${unlock.level}`)).toEqual([
      'pen:coop@1',
      'pen:barn@3',
      'animal:cow@3',
      'seafood:oyster@6',
      'region:reef@6',
    ]);
  });

  it('gives what opens between two levels, lowest level first', () => {
    const ids = service
      .between(2, 6)
      .filter((unlock) => unlock.kind !== 'seed')
      .map((unlock) => unlock.id);
    expect(ids).toEqual(['barn', 'cow', 'oyster', 'reef']);
    expect(service.between(6, 6)).toEqual([]);
  });
});
