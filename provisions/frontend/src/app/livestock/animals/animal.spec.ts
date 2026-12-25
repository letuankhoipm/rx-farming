import { LIVESTOCK_CONFIG } from '../config/livestock.config';
import { AnimalState } from '../model/livestock.types';
import { MINUTE, stepOf, T0 } from '../testing/livestock-test-kit';
import { Animal, chanceIn } from './animal';
import { AnimalFactory } from './animal-factory';
import { Swine } from './swine';
import { WoolAnimal } from './wool-animal';

const tuning = LIVESTOCK_CONFIG.tuning;

function animalOf(speciesId: string, changes: Partial<AnimalState> = {}): { model: Animal; animal: AnimalState } {
  const model = AnimalFactory.create(speciesId)!;
  return { model, animal: { ...model.newAnimal(1, T0), ...changes } };
}

describe('Animal', () => {
  it('grows over its growth time, through its stages, and is drawn bigger as it grows', () => {
    const { model, animal } = animalOf('chicken');
    expect(model.stageOf(animal).id).toBe('chick');
    const young = model.sizeOf(animal);
    // Fed along the way, so it never gets hungry.
    for (let minute = 0; minute < model.species.growthMinutes; minute++) {
      model.step(animal, stepOf());
      animal.hunger = 0;
    }
    expect(animal.growth).toBe(1);
    expect(model.stageOf(animal).id).toBe('adult');
    expect(model.sizeOf(animal)).toBeGreaterThan(young);
  });

  it('grows and produces slower when hungry or dirty', () => {
    const minutes = 2;
    const grow = (changes: Partial<AnimalState>, cleanliness: number): number => {
      const { model, animal } = animalOf('chicken', changes);
      model.step(animal, stepOf({ minutes, pen: { cleanliness, sheltered: false } }));
      return animal.growth;
    };
    const well = grow({}, 100);
    expect(grow({ hunger: 80 }, 100)).toBeCloseTo(well * tuning.hungrySpeed, 6);
    expect(grow({}, 10)).toBeCloseTo(well * tuning.dirtySpeed, 6);

    const produce = (changes: Partial<AnimalState>, cleanliness: number): number => {
      const { model, animal } = animalOf('chicken', { growth: 1, ...changes });
      model.step(animal, stepOf({ minutes, pen: { cleanliness, sheltered: false } }));
      return animal.product;
    };
    const lays = produce({ happiness: 50 }, 100);
    expect(produce({ happiness: 50, hunger: 80 }, 100)).toBeLessThan(lays);
    expect(produce({ happiness: 50 }, 10)).toBeLessThan(lays);
  });

  it('falls sick more often in a dirty pen', () => {
    const { model, animal } = animalOf('chicken');
    const conditions = (cleanliness: number) => model.conditions(animal, { cleanliness, sheltered: false }, null, tuning);
    const clean = model.diseaseChance(animal, conditions(100), tuning);
    const dirty = model.diseaseChance(animal, conditions(10), tuning);
    expect(dirty).toBeGreaterThan(clean * 5);
    // The roll that a clean pen survives makes a dirty one sick.
    const roll = (chanceIn(clean, 1) + chanceIn(dirty, 1)) / 2;
    const inClean = animalOf('chicken').animal;
    const inDirty = animalOf('chicken').animal;
    model.step(inClean, stepOf({ roll: () => roll }));
    model.step(inDirty, stepOf({ roll: () => roll, pen: { cleanliness: 10, sheltered: false } }));
    expect(inClean.sick).toBeFalse();
    expect(inDirty.sick).toBeTrue();
  });

  it('stops a sick animal from growing, and its health runs down until it is treated', () => {
    const { model, animal } = animalOf('chicken', { sick: true, growth: 0.5 });
    const step = stepOf({ minutes: 5 });
    model.step(animal, step);
    expect(animal.growth).toBe(0.5);
    expect(animal.health).toBe(100 - tuning.sickDamage * 5);
  });

  it('starves when hunger reaches 100, and dies when its health runs out', () => {
    const { model, animal } = animalOf('chicken', { hunger: 100, health: 3 });
    expect(model.step(animal, stepOf())).toBeFalse();
  });

  it('is hurt and frightened by a storm only outside its shelter', () => {
    const out = animalOf('cow');
    const inside = animalOf('cow');
    out.model.step(out.animal, stepOf({ weather: 'stormy' }));
    inside.model.step(inside.animal, stepOf({ weather: 'stormy', pen: { cleanliness: 100, sheltered: true } }));
    expect(out.animal.health).toBeLessThan(100);
    expect(out.animal.happiness).toBeLessThan(inside.animal.happiness);
    expect(inside.animal.health).toBe(100);
  });

  it('grows restless when kept in the shelter without a storm', () => {
    const { model, animal } = animalOf('cow');
    model.step(animal, stepOf({ pen: { cleanliness: 100, sheltered: true } }));
    expect(animal.happiness).toBe(80 - tuning.coopedUnhappy);
  });

  it('gets hungrier in snow and dirties nothing itself (the pen does)', () => {
    const { model } = animalOf('chicken');
    expect(model.hungerPerMinute(tuning, 'snowy')).toBeCloseTo(model.hungerPerMinute(tuning, 'sunny') * tuning.snowHunger, 9);
  });

  it('puts a finished product into the storage, and waits at 1 while the storage is full', () => {
    const { model, animal } = animalOf('chicken', { growth: 1 });
    // Six minutes lay an egg (five) before the hen gets hungry (eight).
    const full = stepOf({ minutes: 6, store: () => 0 });
    model.step(animal, full);
    expect(animal.product).toBe(1);
    const room = stepOf({ minutes: 1 });
    model.step(animal, room);
    expect(room.stored['product:egg']).toBe(1);
    expect(animal.product).toBe(0);
  });

  it('sells for less while young, poorly or unhappy', () => {
    const { model, animal } = animalOf('chicken');
    const young = model.sellValue(animal, tuning);
    const grown = model.sellValue({ ...animal, growth: 1, health: 100, happiness: 100 }, tuning);
    expect(grown).toBe(model.species.sellPrice);
    expect(young).toBeLessThan(grown);
    expect(model.sellValue({ ...animal, growth: 1, health: 20, happiness: 20 }, tuning)).toBeLessThan(grown);
  });

  it('picks its animation: sick, asleep at night or in the shelter, eating after a feeding, else walking or standing', () => {
    const { model, animal } = animalOf('chicken');
    const query = { now: T0 + 10 * MINUTE, index: 0, sheltered: false, night: false, stored: false };
    expect(model.animationOf({ ...animal, sick: true }, query, tuning)).toBe('sick');
    expect(model.animationOf(animal, { ...query, night: true }, tuning)).toBe('sleep');
    expect(model.animationOf(animal, { ...query, sheltered: true }, tuning)).toBe('sleep');
    expect(model.animationOf({ ...animal, fedAt: query.now - 1000 }, query, tuning)).toBe('eat');
    const seen = new Set(Array.from({ length: 20 }, (_, i) => model.animationOf(animal, { ...query, now: query.now + i * 2500 }, tuning)));
    expect(seen).toEqual(new Set(['walk', 'idle']));
  });
});

describe('Poultry', () => {
  it('lays faster while happy', () => {
    const { model, animal } = animalOf('chicken', { growth: 1, happiness: 50 });
    const happy = { ...animal, happiness: 95 };
    model.step(animal, stepOf());
    model.step(happy, stepOf());
    expect(happy.product).toBeGreaterThan(animal.product);
  });
});

describe('Cattle', () => {
  it('gives no milk while hungry', () => {
    const { model, animal } = animalOf('cow', { growth: 1, hunger: 90 });
    model.step(animal, stepOf());
    expect(animal.product).toBe(0);
  });
});

describe('Swine', () => {
  it('puts on weight while fed and loses it while starving, and sells by weight', () => {
    const pig = AnimalFactory.create('pig') as Swine;
    const fed = pig.newAnimal(1, T0);
    const starving = { ...pig.newAnimal(2, T0), hunger: 100, traits: { weight: 1 } };
    const start = pig.weight(fed);
    pig.step(fed, stepOf({ minutes: 5 }));
    pig.step(starving, stepOf({ minutes: 1 }));
    expect(pig.weight(fed)).toBeGreaterThan(start);
    expect(pig.weight(starving)).toBeLessThan(1);
    const heavy = { ...fed, growth: 1, health: 100, happiness: 100, traits: { weight: 1.2 } };
    expect(pig.sellValue(heavy, tuning)).toBe(Math.round(pig.species.sellPrice * 1.2));
    expect(pig.makesProduct()).toBeFalse();
    expect(pig.isReady(heavy, false)).toBeTrue();
  });

  it('keeps its mood in a dirty pen', () => {
    const pig = animalOf('pig');
    const cow = animalOf('cow');
    const dirty = { cleanliness: 10, sheltered: false };
    pig.model.step(pig.animal, stepOf({ pen: dirty }));
    cow.model.step(cow.animal, stepOf({ pen: dirty }));
    expect(pig.animal.happiness).toBe(80 + tuning.happyRecover);
    expect(cow.animal.happiness).toBeLessThan(80);
  });
});

describe('WoolAnimal', () => {
  it('keeps its fleece on until it is sheared, and grows it at half speed while hungry', () => {
    const sheep = AnimalFactory.create('sheep') as WoolAnimal;
    const animal = { ...sheep.newAnimal(1, T0), growth: 1 };
    const step = stepOf();
    for (let minute = 0; minute <= sheep.species.product!.minutes; minute++) {
      sheep.step(animal, step);
      animal.hunger = 0;
    }
    expect(step.stored).toEqual({});
    expect(sheep.fleece(animal)).toBe(1);
    expect(sheep.isReady(animal, false)).toBeTrue();
    expect(sheep.takeHeld(animal)).toBe(sheep.species.product!.amount);
    expect(sheep.fleece(animal)).toBe(0);

    const fed = { ...sheep.newAnimal(2, T0), growth: 1, happiness: 90 };
    const hungry = { ...fed, id: 3, hunger: 90 };
    sheep.step(fed, stepOf());
    sheep.step(hungry, stepOf());
    expect(hungry.product).toBeCloseTo(fed.product * 0.5, 6);
  });
});
