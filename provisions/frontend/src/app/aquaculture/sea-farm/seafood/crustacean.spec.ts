import { SEA_FARM_CONFIG } from '../config/sea-farm.config';
import { SeaBatch } from '../model/sea-farm.types';
import { CLEAN_WATER, FACTORY, MINUTE, stepOf, T0 } from '../testing/sea-test-kit';
import { Crustacean } from './crustacean';
import { Seafood } from './seafood';

const tuning = SEA_FARM_CONFIG.tuning;
const shrimp = FACTORY.create('whiteleg_shrimp') as Crustacean;
const bass = FACTORY.create('sea_bass') as Seafood;

function batchOf(model: Seafood, changes: Partial<SeaBatch> = {}): SeaBatch {
  return { ...model.newBatch(model.species.maxDensity, T0), ...changes };
}

describe('Crustacean', () => {
  it('molts at every molt point the growth passes, and the shell stays soft for softShellMinutes', () => {
    expect(shrimp.moltPoints()).toEqual([0.25, 0.5, 0.75]);
    const batch = batchOf(shrimp, { growth: 0.249 });
    const step = stepOf({ minutes: 1 });
    shrimp.step(batch, step);
    expect(batch.molts).toBe(1);
    expect(batch.softUntil).toBe(step.t + 2 * MINUTE);
    expect(step.events).toContain({ type: 'molted', tile: 0, speciesId: 'whiteleg_shrimp' });
    expect(shrimp.isSoftShell(batch, step.t + MINUTE)).toBeTrue();
    expect(shrimp.isSoftShell(batch, step.t + 2 * MINUTE)).toBeFalse();
  });

  it('does not molt twice at the same point', () => {
    const batch = batchOf(shrimp, { growth: 0.249, molts: 1 });
    shrimp.step(batch, stepOf({ minutes: 1 }));
    expect(batch.molts).toBe(1);
  });

  it('hardens the shell back to the species value over the soft-shell time', () => {
    const batch = batchOf(shrimp, { softUntil: T0 + 2 * MINUTE });
    expect(shrimp.shellHardness(batch, T0)).toBeCloseTo(0, 5);
    expect(shrimp.shellHardness(batch, T0 + MINUTE)).toBeCloseTo(35, 5);
    expect(shrimp.shellHardness(batch, T0 + 3 * MINUTE)).toBe(70);
  });

  it('is more at risk of disease with a soft shell, and a shelter halves the extra risk', () => {
    const poor = 20;
    const hard = batchOf(shrimp);
    const soft = batchOf(shrimp, { softUntil: T0 + 10 * MINUTE });
    const step = stepOf({ t: T0 });
    const base = shrimp.diseaseChance(hard, poor, step);
    expect(base).toBeGreaterThan(0);
    expect(shrimp.diseaseChance(soft, poor, step)).toBeCloseTo(base * 2.5, 9);
    expect(shrimp.diseaseChance(soft, poor, stepOf({ t: T0, gear: new Set(['shelter']) }))).toBeCloseTo(base * 1.75, 9);
  });

  it('feels low oxygen more than a fish, and loses health from it', () => {
    const water = { ...CLEAN_WATER, oxygen: 40 };
    expect(shrimp.effectiveOxygen(water)).toBeCloseTo(4, 5);
    expect(bass.effectiveOxygen(water)).toBe(40);
    const a = batchOf(shrimp);
    const b = batchOf(bass);
    shrimp.step(a, stepOf({ water, minutes: 1 }));
    bass.step(b, stepOf({ water, minutes: 1 }));
    expect(a.health).toBeLessThan(100);
    expect(b.health).toBe(100);
  });

  it('plays the molting animation for some animals right after a molt, and the usual ones later', () => {
    const batch = batchOf(shrimp, { softUntil: T0 + 2 * MINUTE });
    expect(shrimp.animationOf(batch, { now: T0, index: 0, fed: false })).toBe('molting');
    expect(shrimp.animationOf(batch, { now: T0, index: 1, fed: false })).not.toBe('molting');
    expect(shrimp.animationOf(batch, { now: T0 + 1.5 * MINUTE, index: 0, fed: false })).not.toBe('molting');
    expect(shrimp.animationOf(batchOf(shrimp, { sick: true }), { now: T0, index: 0, fed: false })).toBe('sick');
    expect(shrimp.animationOf(batchOf(shrimp), { now: T0, index: 0, fed: true })).toBe('eating');
  });
});

describe('Seafood base rules', () => {
  it('does not grow while hungry', () => {
    const batch = batchOf(shrimp, { hunger: tuning.hungryAt - 1, growth: 0.1 });
    shrimp.step(batch, stepOf({ minutes: 1 }));
    expect(batch.hunger).toBeGreaterThanOrEqual(tuning.hungryAt);
    expect(batch.growth).toBe(0.1);
  });

  it('loses health while starving', () => {
    const batch = batchOf(bass, { hunger: 100 });
    bass.step(batch, stepOf({ minutes: 10 }));
    expect(batch.health).toBeCloseTo(100 - 10 * tuning.starveDamage, 5);
  });

  it('lets a ready batch wait for the harvest: no hunger, no disease, no losses', () => {
    const batch = batchOf(shrimp, { growth: 1 });
    const step = stepOf({ minutes: 60, water: { ...CLEAN_WATER, oxygen: 0, cleanliness: 0 } }, 0);
    expect(shrimp.step(batch, step)).toBeTrue();
    expect(batch).toEqual(batchOf(shrimp, { growth: 1 }));
    expect(step.events).toEqual([]);
  });

  it('falls sick in poor water, and a sick batch stops growing', () => {
    const batch = batchOf(bass, { growth: 0.2 });
    const step = stepOf({ water: { ...CLEAN_WATER, cleanliness: 10 } }, 0);
    bass.step(batch, step);
    expect(batch.sick).toBeTrue();
    expect(batch.growth).toBe(0.2);
    expect(step.events).toContain({ type: 'fellSick', tile: 0, speciesId: 'sea_bass' });
  });

  it('loses animals below the health where they start to die, and the whole batch at no health', () => {
    const weak = batchOf(bass, { health: 5, hunger: 100 });
    const step = stepOf({ minutes: 1 }, 0);
    expect(bass.step(weak, step)).toBeTrue();
    expect(weak.count).toBeLessThan(bass.species.maxDensity);
    expect(step.events.some((event) => event.type === 'died')).toBeTrue();
    expect(bass.step(batchOf(bass, { health: 0.01, hunger: 100 }), stepOf({ minutes: 1 }))).toBeFalse();
  });

  it('counts the feed of a feeding from the animals: at least one unit', () => {
    expect(shrimp.feedUnits(batchOf(shrimp))).toBe(3);
    expect(shrimp.feedUnits({ ...batchOf(shrimp), count: 1 })).toBe(1);
    expect((FACTORY.create('hard_clam') as Seafood).feedUnits(batchOf(FACTORY.create('hard_clam') as Seafood))).toBe(0);
  });

  it('names the stage of the growth', () => {
    expect(shrimp.stageOf(batchOf(shrimp, { growth: 0 })).id).toBe('postlarva');
    expect(shrimp.stageOf(batchOf(shrimp, { growth: 0.5 })).id).toBe('juvenile');
    expect(shrimp.stageOf(batchOf(shrimp, { growth: 1 })).id).toBe('adult');
  });
});
