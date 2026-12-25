import { AnimalDataEntry, AnimalState, LivestockTuning, LivestockWeather } from '../model/livestock.types';
import { stepOf, T0 } from '../testing/livestock-test-kit';
import { Animal, Conditions, PenConditions } from './animal';
import { AnimalCatalog } from './animal-catalog';
import { AnimalFactory } from './animal-factory';
import { Cattle } from './cattle';
import { Poultry } from './poultry';
import { Swine } from './swine';
import { WoolAnimal } from './wool-animal';

const GOOSE: AnimalDataEntry = {
  id: 'goose',
  prototype: 'poultry',
  name: { en: 'Goose', vi: 'Ngỗng' },
  pen: 'duck_pond',
  cost: 120,
  sellPrice: 200,
  product: { itemId: 'product:goose_egg', name: { en: 'Goose egg', vi: 'Trứng ngỗng' }, amount: 1, minutes: 4, price: 30, xp: 4 },
  visual: { color: '#ffffff', accent: '#f08a24' },
};

describe('AnimalFactory', () => {
  it('builds the model of each species, down the hierarchy Animal > Poultry, Cattle, Swine, WoolAnimal', () => {
    expect(AnimalFactory.create('chicken')).toBeInstanceOf(Poultry);
    expect(AnimalFactory.create('duck')).toBeInstanceOf(Poultry);
    expect(AnimalFactory.create('cow')).toBeInstanceOf(Cattle);
    expect(AnimalFactory.create('pig')).toBeInstanceOf(Swine);
    expect(AnimalFactory.create('sheep')).toBeInstanceOf(WoolAnimal);
    for (const model of AnimalFactory.default.all()) expect(model).toBeInstanceOf(Animal);
    expect(AnimalFactory.create('dragon')).toBeUndefined();
  });

  it('keeps one stateless model per species', () => {
    expect(AnimalFactory.create('cow')).toBe(AnimalFactory.create('cow'));
  });

  it('adds a new species with data alone', () => {
    const factory = new AnimalFactory(new AnimalCatalog([GOOSE]));
    const goose = factory.create('goose')!;
    expect(goose).toBeInstanceOf(Poultry);
    const animal = goose.newAnimal(1, T0);
    animal.growth = 1;
    const step = stepOf({ minutes: 5 });
    goose.step(animal, step);
    expect(step.stored['product:goose_egg']).toBe(1);
  });

  it('uses a subclass registered under the model name of the data', () => {
    class Goose extends Poultry {
      /** Geese guard their pen: they never lose their mood to dirt. */
      public override conditions(animal: AnimalState, pen: PenConditions, weather: LivestockWeather, tuning: LivestockTuning): Conditions {
        return { ...super.conditions(animal, pen, weather, tuning), dirty: false };
      }
    }
    const factory = new AnimalFactory(new AnimalCatalog([{ ...GOOSE, model: 'goose' }]));
    factory.register('goose', Goose);
    expect(factory.create('goose')).toBeInstanceOf(Goose);
  });
});
