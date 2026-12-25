import { FertilizerEffect, RawCropDefinition } from '../model/types';
import { load, serialize } from '../persistence/planting-save';
import { createFixture, FixtureOptions, plantAt, waterAllAndEndDay } from '../testing/farming-test-kit';
import { fertilizedYield, fertilizerGrowthRate, isFertilizerEffect } from './fertilizer';
import { FertilizerService } from './fertilizer.service';

describe('FertilizerService', () => {
  /** Ten days to ripen and always ten units, so a bonus is easy to read. */
  const MELON: RawCropDefinition = {
    id: 'melon',
    displayName: 'crop.melon',
    seedItemId: 'melon_seed',
    harvestItemId: 'melon',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    stages: [
      { name: 'seed', daysRequired: 10, spriteKey: 'melon_seed' },
      { name: 'mature', daysRequired: 0, spriteKey: 'melon_mature' },
    ],
    yield: { min: 10, max: 10 },
    xpOnHarvest: 1,
    regrow: { daysToRegrow: 3 },
  };
  const organic = 'fertilizer_organic';
  const npk = 'fertilizer_npk';
  const speed: FertilizerEffect = { kind: 'growth', rate: 0.2, days: 5 };
  const harvest: FertilizerEffect = { kind: 'yield', rate: 0.2, days: 7 };

  function setup(options: FixtureOptions = {}) {
    const f = createFixture({ width: 4, height: 1, energy: 10_000, daysPerSeason: 1000, crops: [MELON], ...options });
    const fertilizer = new FertilizerService({ grid: f.grid, inventory: f.inventory, bus: f.bus, registry: f.registry });
    const crop = (x: number) => f.grid.get(x, 0)!.crop!;
    const ripen = (x: number) => {
      crop(x).stageIndex = 1;
      crop(x).daysInStage = 0;
    };
    return { f, fertilizer, crop, ripen };
  }

  it('puts one unit on one crop, which then carries the effect and the days it works', () => {
    const { f, fertilizer, crop } = setup();
    plantAt(f, 0, 0, 'melon');
    f.inventory.add(organic, 3);
    expect(fertilizer.apply(0, 0, organic, speed)).toEqual({ ok: true, value: undefined });
    expect(f.inventory.count(organic)).toBe(2);
    expect(crop(0).fertilizer).toEqual({ itemId: organic, kind: 'growth', rate: 0.2, daysLeft: 5 });
    expect(f.events[f.events.length - 1]).toEqual({ type: 'CropFertilized', x: 0, y: 0, cropId: 'melon', itemId: organic });
  });

  it('speeds up the growth of a day by its rate: +20% grows 1.2 days a day', () => {
    const { f, fertilizer, crop } = setup();
    plantAt(f, 0, 0, 'melon');
    plantAt(f, 1, 0, 'melon');
    f.inventory.add(organic, 1);
    fertilizer.apply(1, 0, organic, speed);
    waterAllAndEndDay(f);
    expect(crop(1).daysInStage).toBeCloseTo(crop(0).daysInStage * 1.2, 6);
    expect(crop(1).daysInStage).toBeGreaterThan(crop(0).daysInStage);
  });

  it('works for exactly its days, then wears off and growth is normal again', () => {
    const { f, fertilizer, crop } = setup();
    plantAt(f, 0, 0, 'melon');
    plantAt(f, 1, 0, 'melon');
    f.inventory.add(organic, 1);
    fertilizer.apply(1, 0, organic, { ...speed, days: 2 });
    waterAllAndEndDay(f);
    expect(crop(1).fertilizer?.daysLeft).toBe(1);
    waterAllAndEndDay(f);
    expect(crop(1).fertilizer).toBeUndefined();
    expect(f.events.some((e) => e.type === 'FertilizerWornOff' && e.x === 1 && e.itemId === organic)).toBeTrue();
    const gap = crop(1).daysInStage - crop(0).daysInStage;
    waterAllAndEndDay(f);
    expect(crop(1).daysInStage - crop(0).daysInStage).toBeCloseTo(gap, 6);
  });

  it('raises a harvest made while it works by its rate: +20% of 10 is 12', () => {
    const { f, fertilizer, ripen } = setup();
    plantAt(f, 0, 0, 'melon');
    plantAt(f, 1, 0, 'melon');
    f.inventory.add(npk, 1);
    fertilizer.apply(1, 0, npk, harvest);
    ripen(0);
    ripen(1);
    expect(f.planting.harvest(0, 0)).toEqual(jasmine.objectContaining({ ok: true, value: jasmine.objectContaining({ quantity: 10 }) }));
    expect(f.planting.harvest(1, 0)).toEqual(jasmine.objectContaining({ ok: true, value: jasmine.objectContaining({ quantity: 12 }) }));
  });

  it('gives no harvest bonus once a yield fertilizer has worn off', () => {
    const { f, fertilizer, ripen } = setup();
    plantAt(f, 0, 0, 'melon');
    f.inventory.add(npk, 1);
    fertilizer.apply(0, 0, npk, { ...harvest, days: 1 });
    waterAllAndEndDay(f);
    ripen(0);
    expect(f.planting.harvest(0, 0)).toEqual(jasmine.objectContaining({ ok: true, value: jasmine.objectContaining({ quantity: 10 }) }));
  });

  it('a growth fertilizer leaves the harvest alone, and a yield fertilizer leaves the growth alone', () => {
    const { f, fertilizer, crop, ripen } = setup();
    plantAt(f, 0, 0, 'melon');
    plantAt(f, 1, 0, 'melon');
    plantAt(f, 2, 0, 'melon');
    f.inventory.add(npk, 1);
    f.inventory.add(organic, 1);
    fertilizer.apply(1, 0, npk, harvest);
    waterAllAndEndDay(f);
    expect(crop(1).daysInStage).toBe(crop(0).daysInStage);
    fertilizer.apply(2, 0, organic, speed);
    ripen(2);
    expect(f.planting.harvest(2, 0)).toEqual(jasmine.objectContaining({ ok: true, value: jasmine.objectContaining({ quantity: 10 }) }));
  });

  it('refuses a crop that already has a fertilizer, and uses nothing', () => {
    const { f, fertilizer } = setup();
    plantAt(f, 0, 0, 'melon');
    f.inventory.add(organic, 2);
    fertilizer.apply(0, 0, organic, speed);
    expect(fertilizer.apply(0, 0, organic, speed)).toEqual({ ok: false, reason: 'ALREADY_FERTILIZED' });
    expect(f.inventory.count(organic)).toBe(1);
  });

  it('takes a new fertilizer once the last one has worn off', () => {
    const { f, fertilizer, crop } = setup();
    plantAt(f, 0, 0, 'melon');
    f.inventory.add(organic, 2);
    fertilizer.apply(0, 0, organic, { ...speed, days: 1 });
    waterAllAndEndDay(f);
    expect(fertilizer.apply(0, 0, organic, speed).ok).toBeTrue();
    expect(crop(0).fertilizer?.daysLeft).toBe(5);
  });

  it('refuses a growth fertilizer on a ripe crop, which grows no more, but takes a yield fertilizer there', () => {
    const { f, fertilizer, ripen } = setup();
    plantAt(f, 0, 0, 'melon');
    ripen(0);
    f.inventory.add(organic, 1);
    f.inventory.add(npk, 1);
    expect(fertilizer.apply(0, 0, organic, speed)).toEqual({ ok: false, reason: 'NOT_FERTILIZABLE' });
    expect(f.inventory.count(organic)).toBe(1);
    expect(fertilizer.apply(0, 0, npk, harvest).ok).toBeTrue();
  });

  it('uses nothing on a withered crop, an empty plot or outside the field', () => {
    const { f, fertilizer, crop } = setup();
    plantAt(f, 0, 0, 'melon');
    crop(0).withered = true;
    f.inventory.add(organic, 1);
    expect(fertilizer.apply(0, 0, organic, speed)).toEqual({ ok: false, reason: 'NO_CROP' });
    expect(fertilizer.apply(1, 0, organic, speed)).toEqual({ ok: false, reason: 'NO_CROP' });
    expect(fertilizer.apply(9, 0, organic, speed)).toEqual({ ok: false, reason: 'OUT_OF_BOUNDS' });
    expect(f.inventory.count(organic)).toBe(1);
  });

  it('refuses an ornamental, which bears nothing', () => {
    const { f, fertilizer } = setup({ crops: [{ ...MELON, ornamental: true } as RawCropDefinition] });
    plantAt(f, 0, 0, 'melon');
    f.inventory.add(organic, 1);
    expect(fertilizer.apply(0, 0, organic, speed)).toEqual({ ok: false, reason: 'NOT_FERTILIZABLE' });
  });

  it('refuses an effect that does nothing (bad kind, rate or days) before it takes any unit', () => {
    const { f, fertilizer } = setup();
    plantAt(f, 0, 0, 'melon');
    f.inventory.add(organic, 1);
    for (const effect of [{ ...speed, rate: 0 }, { ...speed, days: 0 }, { ...speed, days: 1.5 }, { ...speed, kind: 'soil' }] as FertilizerEffect[]) {
      expect(fertilizer.apply(0, 0, organic, effect)).toEqual({ ok: false, reason: 'NOT_FERTILIZABLE' });
    }
    expect(f.inventory.count(organic)).toBe(1);
  });

  it('refuses with none of the item in stock, and the crop stays as it was', () => {
    const { f, fertilizer, crop } = setup();
    plantAt(f, 0, 0, 'melon');
    expect(fertilizer.apply(0, 0, organic, speed)).toEqual({ ok: false, reason: 'NO_ITEM_IN_INVENTORY' });
    expect(crop(0).fertilizer).toBeUndefined();
  });

  it('stays on a regrowing crop after its harvest, still counting down', () => {
    const { f, fertilizer, crop, ripen } = setup();
    plantAt(f, 0, 0, 'melon');
    f.inventory.add(npk, 1);
    fertilizer.apply(0, 0, npk, harvest);
    ripen(0);
    f.planting.harvest(0, 0);
    expect(crop(0).fertilizer).toEqual({ itemId: npk, kind: 'yield', rate: 0.2, daysLeft: 7 });
  });

  it('is part of the save, and broken fertilizer data only removes the fertilizer', () => {
    const { f, fertilizer } = setup();
    plantAt(f, 0, 0, 'melon');
    plantAt(f, 1, 0, 'melon');
    f.inventory.add(organic, 1);
    fertilizer.apply(0, 0, organic, speed);
    const saved = JSON.parse(JSON.stringify(serialize(f.grid)));
    saved.plots.find((p: { x: number }) => p.x === 1).crop.fertilizer = { itemId: organic, kind: 'growth', rate: -1, daysLeft: 2 };
    const g = setup();
    const logger = { warn: () => undefined, error: () => undefined, info: () => undefined };
    const { repairs } = load(saved, g.f.grid, g.f.registry, logger as never);
    expect(g.crop(0).fertilizer).toEqual({ itemId: organic, kind: 'growth', rate: 0.2, daysLeft: 5 });
    expect(g.crop(1).fertilizer).toBeUndefined();
    expect(g.crop(1).cropId).toBe('melon');
    expect(repairs.some((m) => m.includes('invalid fertilizer'))).toBeTrue();
  });

  describe('helpers', () => {
    const base = { cropId: 'melon', stageIndex: 0, daysInStage: 0, consecutiveDryDays: 0, withered: false, plantedOnDay: 1, harvestsDone: 0 };

    it('read only a fertilizer of their own kind with days left', () => {
      expect(fertilizerGrowthRate({ ...base, fertilizer: { itemId: 'a', kind: 'growth', rate: 0.1, daysLeft: 1 } })).toBeCloseTo(1.1);
      expect(fertilizerGrowthRate({ ...base, fertilizer: { itemId: 'a', kind: 'yield', rate: 0.1, daysLeft: 1 } })).toBe(1);
      expect(fertilizerGrowthRate({ ...base, fertilizer: { itemId: 'a', kind: 'growth', rate: 0.1, daysLeft: 0 } })).toBe(1);
      expect(fertilizerGrowthRate(base)).toBe(1);
      expect(fertilizedYield(3, { ...base, fertilizer: { itemId: 'a', kind: 'yield', rate: 0.2, daysLeft: 1 } })).toBe(4);
      expect(fertilizedYield(2, { ...base, fertilizer: { itemId: 'a', kind: 'yield', rate: 0.2, daysLeft: 1 } })).toBe(2);
      expect(fertilizedYield(3, base)).toBe(3);
    });

    it('accept only a known kind, a rate above 0 and whole days', () => {
      expect(isFertilizerEffect({ kind: 'growth', rate: 0.1, days: 10 })).toBeTrue();
      expect(isFertilizerEffect({ kind: 'yield', rate: 0.2, days: 7 })).toBeTrue();
      expect(isFertilizerEffect(null)).toBeFalse();
      expect(isFertilizerEffect({ kind: 'growth', rate: Number.NaN, days: 1 })).toBeFalse();
      expect(isFertilizerEffect({ kind: 'growth', rate: 0.1 })).toBeFalse();
    });
  });
});
