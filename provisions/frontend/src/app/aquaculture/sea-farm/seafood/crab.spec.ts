import { SeaBatch } from '../model/sea-farm.types';
import { FACTORY, MINUTE, stepOf, T0 } from '../testing/sea-test-kit';
import { Crab } from './crab';
import { ROLL } from './seafood';

const crab = FACTORY.create('mud_crab') as Crab;

function batchOf(count: number, changes: Partial<SeaBatch> = {}, traits: Record<string, number> = {}): SeaBatch {
  const fresh = crab.newBatch(count, T0);
  return { ...fresh, ...changes, traits: { ...fresh.traits, ...traits } };
}

/** Every roll at 0.9 but the fight roll, which always fights. */
const fights = (kill: number) => (salt: number) => (salt === ROLL.fight ? 0 : salt === ROLL.fightKill ? kill : 0.9);

describe('Crab', () => {
  it('walks the seabed and is stocked sparsely', () => {
    expect(crab.motion).toBe('walk');
    expect(crab.species.maxDensity).toBe(6);
  });

  it('starts with every claw and some meat', () => {
    const batch = crab.newBatch(6, T0);
    expect(batch.traits).toEqual(jasmine.objectContaining({ clawless: 0, meat: 60 }));
  });

  it('does not fight when it has room and food', () => {
    expect(crab.fightChance(batchOf(6), false, stepOf())).toBe(0);
  });

  it('fights when crowded or hungry; a shelter halves it', () => {
    expect(crab.fightChance(batchOf(9), false, stepOf())).toBeCloseTo(0.08, 9);
    expect(crab.fightChance(batchOf(6), true, stepOf())).toBeCloseTo(0.08, 9);
    expect(crab.fightChance(batchOf(9), true, stepOf({ gear: new Set(['shelter']) }))).toBeCloseTo(0.08, 9);
  });

  it('loses a crab in a fight it loses badly (possible losses)', () => {
    const batch = batchOf(9);
    const step = { ...stepOf({ minutes: 1 }), roll: fights(0.1) };
    crab.step(batch, step);
    expect(batch.count).toBe(8);
    expect(step.events).toContain({ type: 'fight', tile: 0, speciesId: 'mud_crab', killed: true });
  });

  it('loses a claw in a fight it survives', () => {
    const batch = batchOf(9);
    const step = { ...stepOf({ minutes: 1 }), roll: fights(0.9) };
    crab.step(batch, step);
    expect(batch.count).toBe(9);
    expect(crab.clawless(batch)).toBe(1);
  });

  it('dies more easily in a fight while soft-shelled, unless the tile has a shelter', () => {
    const soft = { softUntil: T0 + 10 * MINUTE };
    const bare = batchOf(9, soft);
    crab.step(bare, { ...stepOf({ minutes: 1 }), roll: fights(0.5) });
    expect(bare.count).toBe(8);
    const sheltered = batchOf(9, soft);
    crab.step(sheltered, { ...stepOf({ minutes: 1, gear: new Set(['shelter']) }), roll: fights(0.5) });
    expect(sheltered.count).toBe(9);
  });

  it('grows its claws back at the next molt, and is empty of meat after it', () => {
    expect(crab.moltPoints()).toEqual([0.2, 0.4, 0.6, 0.8]);
    const batch = batchOf(6, { growth: 0.199 }, { clawless: 2, meat: 90 });
    crab.step(batch, stepOf({ minutes: 1 }));
    expect(batch.molts).toBe(1);
    expect(crab.clawless(batch)).toBe(0);
    expect(crab.meat(batch)).toBeCloseTo(25 + 0.6, 5);
  });

  it('fills with meat while it is fed and well', () => {
    const batch = batchOf(6, {}, { meat: 25 });
    crab.step(batch, stepOf({ minutes: 5 }));
    expect(crab.meat(batch)).toBeCloseTo(28, 5);
  });

  it('is graded by weight and meat fullness', () => {
    expect(crab.grade(batchOf(6, {}, { meat: 85, quality: 80 }))).toBe('premium');
    expect(crab.grade(batchOf(6, {}, { meat: 85, quality: 80, clawless: 6 }))).toBe('standard');
    expect(crab.grade(batchOf(6, {}, { meat: 30, quality: 90 }))).toBe('watery');
  });
});
