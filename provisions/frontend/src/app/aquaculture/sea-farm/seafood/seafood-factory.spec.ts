import { SeaBatch, SeafoodDataEntry } from '../model/sea-farm.types';
import { calmConfig, stepOf } from '../testing/sea-test-kit';
import { Cephalopod } from './cephalopod';
import { Crab } from './crab';
import { Crustacean } from './crustacean';
import { Fish } from './fish';
import { Seafood } from './seafood';
import { SeafoodCatalog } from './seafood-catalog';
import { SeafoodFactory } from './seafood-factory';
import { Shellfish } from './shellfish';
import { Shrimp } from './shrimp';

const LOBSTER: SeafoodDataEntry = {
  id: 'spiny_lobster',
  prototype: 'crustacean',
  name: { en: 'Spiny lobster', vi: 'Tôm hùm bông' },
  seedCost: 30,
  packSize: 4,
  sellPrice: 120,
  growthMinutes: 40,
  maxDensity: 4,
  feedType: 'feed:trash_fish',
  feedIntervalMinutes: 8,
  feedPerHead: 0.4,
  visual: { painter: 'crab', motion: 'walk', color: '#8a4b3a', accent: '#f0d27a' },
};

describe('SeafoodFactory', () => {
  it('builds the model of each species from its data, down the hierarchy Seafood > Crustacean > Shrimp / Crab', () => {
    const shrimp = SeafoodFactory.create('whiteleg_shrimp');
    const crab = SeafoodFactory.create('mud_crab');
    expect(shrimp).toBeInstanceOf(Shrimp);
    expect(shrimp).toBeInstanceOf(Crustacean);
    expect(shrimp).toBeInstanceOf(Seafood);
    expect(crab).toBeInstanceOf(Crab);
    expect(crab).toBeInstanceOf(Crustacean);
    expect(crab).not.toBeInstanceOf(Shrimp);
    expect(shrimp?.species.id).toBe('whiteleg_shrimp');
  });

  it('gives a species without a model of its own the class of its category', () => {
    expect(SeafoodFactory.create('sea_bass')).toBeInstanceOf(Fish);
    expect(SeafoodFactory.create('reef_squid')).toBeInstanceOf(Cephalopod);
    expect(SeafoodFactory.create('oyster')).toBeInstanceOf(Shellfish);
    expect(SeafoodFactory.create('whale')).toBeUndefined();
  });

  it('makes one model per species: models hold no state', () => {
    expect(SeafoodFactory.create('mud_crab')).toBe(SeafoodFactory.create('mud_crab'));
    expect(SeafoodFactory.default.all().length).toBe(SeafoodFactory.default.catalog.all().length);
  });

  it('adds a new crustacean with data alone: it molts like the others', () => {
    const factory = new SeafoodFactory(new SeafoodCatalog([LOBSTER]));
    const lobster = factory.create('spiny_lobster') as Crustacean;
    expect(lobster).toBeInstanceOf(Crustacean);
    expect(lobster.moltPoints()).toEqual([0.25, 0.5, 0.75]);
    const batch: SeaBatch = { ...lobster.newBatch(4, 0), growth: 0.2499 };
    const step = stepOf({ tuning: calmConfig().tuning, minutes: 1 });
    lobster.step(batch, step);
    expect(batch.molts).toBe(1);
    expect(step.events).toContain({ type: 'molted', tile: 0, speciesId: 'spiny_lobster' });
  });

  it('uses a subclass registered under the model name of the data, for a crustacean with behaviour of its own', () => {
    class Lobster extends Crustacean {
      public override grade(): string {
        return 'L';
      }
    }
    const factory = new SeafoodFactory(new SeafoodCatalog([{ ...LOBSTER, model: 'lobster' }]));
    expect(factory.create('spiny_lobster')).toBeInstanceOf(Crustacean);
    expect(factory.create('spiny_lobster')).not.toBeInstanceOf(Lobster);
    factory.register('lobster', Lobster);
    const lobster = factory.create('spiny_lobster');
    expect(lobster).toBeInstanceOf(Lobster);
    expect(lobster?.grade(lobster.newBatch(1, 0))).toBe('L');
  });
});
