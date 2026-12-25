import { SeaBatch } from '../model/sea-farm.types';
import { FACTORY, stepOf, T0 } from '../testing/sea-test-kit';
import { Shrimp } from './shrimp';

const shrimp = FACTORY.create('whiteleg_shrimp') as Shrimp;

function batch(count: number, quality: number): SeaBatch {
  const fresh = shrimp.newBatch(count, T0);
  return { ...fresh, traits: { ...fresh.traits, quality } };
}

describe('Shrimp', () => {
  it('is stocked densely and swims in schools', () => {
    expect(shrimp.species.maxDensity).toBe(50);
    expect(shrimp.maxStock(stepOf().tuning)).toBe(75);
    expect(shrimp.motion).toBe('school');
  });

  it('grows faster than a crab and resists disease less', () => {
    const crab = FACTORY.create('mud_crab')!;
    expect(shrimp.species.growthMs).toBeLessThan(crab.species.growthMs);
    expect(shrimp.species.diseaseResistance).toBeLessThan(crab.species.diseaseResistance);
  });

  it('catches disease from crowding even in clean water', () => {
    const step = stepOf();
    expect(shrimp.diseaseChance(batch(50, 80), 100, step)).toBe(0);
    expect(shrimp.diseaseChance(batch(75, 80), 100, step)).toBeCloseTo(0.08 * 0.5 * 0.75, 9);
  });

  it('is graded by size: L, M or S, a size bigger with room to grow', () => {
    expect(shrimp.grade(batch(50, 80))).toBe('L');
    expect(shrimp.grade(batch(50, 70))).toBe('M');
    expect(shrimp.grade(batch(30, 70))).toBe('L');
    expect(shrimp.grade(batch(50, 40))).toBe('S');
  });

  it('is harvested as one batch: every shrimp alive counts', () => {
    expect(shrimp.harvestUnits(batch(50, 80))).toBe(20);
    expect(shrimp.harvestUnits(batch(10, 80))).toBe(4);
  });
});
