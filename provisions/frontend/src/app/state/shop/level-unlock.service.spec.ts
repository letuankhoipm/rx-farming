import { TestBed } from '@angular/core/testing';
import { createDemoFarm } from '@state/farm/demo-farm';
import { buildShopItems } from '@state/shop/shop-catalog.func';
import { AquacultureStore } from '../animals/aquaculture.store';
import { FARM } from '../farm/farm.token';
import { LevelUnlockService } from './level-unlock.service';
import { LivestockStore } from '../animals/livestock.store';
import { SeaFarmStore } from '../animals/sea-farm.store';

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
            levelUnlocks: () => [
              { kind: 'pen', id: 'coop', name: name('Coop'), level: 1 },
              { kind: 'pen', id: 'barn', name: name('Barn'), level: 3 },
              { kind: 'animal', id: 'cow', name: name('Cow'), level: 3 },
            ],
          },
        },
        { provide: SeaFarmStore, useValue: { levelUnlocks: () => [{ kind: 'seafood', id: 'oyster', name: name('Oyster'), level: 6 }] } },
        { provide: AquacultureStore, useValue: { levelUnlocks: () => [{ kind: 'region', id: 'reef', name: name('Reef'), level: 6 }] } },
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

  it('lists the pens, animals, Sea Bay species and regions each part of the game says need a level', () => {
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
