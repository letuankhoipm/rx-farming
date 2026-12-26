import { PlantingEvent } from '../events/planting-events';
import { SeededRng } from '../ports/in-memory';
import { InMemoryCalendar } from '../season/in-memory-calendar';
import { createFixture, endDays, expectInvariants, plantAt, waterAllAndEndDay } from '../testing/farming-test-kit';

const ofType = <T extends PlantingEvent['type']>(events: PlantingEvent[], type: T) =>
  events.filter((e) => e.type === type) as Extract<PlantingEvent, { type: T }>[];

describe('GrowthService.endDay', () => {
  it('only resets watered flags and advances the calendar when there are no crops (edge 13)', () => {
    const f = createFixture({ day: 10 });
    f.planting.till(0, 0);
    f.grid.get(0, 0)!.watered = true;
    f.events.length = 0;

    f.growth.endDay();

    expect(f.grid.get(0, 0)!.watered).toBeFalse();
    expect(f.grid.get(0, 0)!.state).toBe('tilled');
    expect(f.calendar.currentDay).toBe(11);
    expect(f.events).toEqual([{ type: 'DayEnded', day: 11, season: 'spring', seasonChanged: false }]);
  });

  it('calls Calendar.advanceDay exactly once', () => {
    const f = createFixture();
    const spy = spyOn(f.calendar, 'advanceDay').and.callThrough();
    f.growth.endDay();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('advances stages only on watered days and emits CropStageAdvanced', () => {
    const f = createFixture();
    plantAt(f, 0, 0, 'carrot'); // stages: 1 / 1 / 2 → mature
    const crop = f.grid.get(0, 0)!.crop!;

    waterAllAndEndDay(f, 1);
    expect([crop.stageIndex, crop.daysInStage]).toEqual([1, 0]);

    endDays(f, 2); // dry days pause growth, they do not reset it
    expect([crop.stageIndex, crop.daysInStage, crop.consecutiveDryDays]).toEqual([1, 0, 2]);

    waterAllAndEndDay(f, 1);
    expect(crop.stageIndex).toBe(2);
    waterAllAndEndDay(f, 1);
    expect([crop.stageIndex, crop.daysInStage]).toEqual([2, 1]);
    waterAllAndEndDay(f, 1);
    expect([crop.stageIndex, crop.daysInStage, crop.consecutiveDryDays]).toEqual([3, 0, 0]);

    expect(ofType(f.events, 'CropStageAdvanced').map((e) => e.newStageIndex)).toEqual([1, 2, 3]);
    expectInvariants(f);
  });

  it('keeps mature crops frozen and never withers them from dryness', () => {
    const f = createFixture({ daysPerSeason: 28 });
    plantAt(f, 0, 0, 'carrot');
    waterAllAndEndDay(f, 4);
    const crop = f.grid.get(0, 0)!.crop!;
    const snapshot = JSON.stringify(crop);

    endDays(f, 10);
    waterAllAndEndDay(f, 2);

    expect(JSON.stringify(crop)).toBe(snapshot);
    expect(crop.withered).toBeFalse();
  });

  it('withers after more than maxWitherDays consecutive dry days (edge 6)', () => {
    const f = createFixture();
    plantAt(f, 0, 0, 'carrot'); // default maxWitherDays = 3
    const crop = f.grid.get(0, 0)!.crop!;

    endDays(f, 3);
    expect(crop.withered).toBeFalse();
    expect(ofType(f.events, 'CropWithered')).toEqual([]);

    endDays(f, 1);
    expect(crop.withered).toBeTrue();
    expect(ofType(f.events, 'CropWithered')).toEqual([
      { type: 'CropWithered', x: 0, y: 0, cropId: 'carrot', reason: 'drought' },
    ]);
  });

  it('resets the dry counter on a watered day (edge 7)', () => {
    const f = createFixture();
    plantAt(f, 0, 0, 'carrot');
    const crop = f.grid.get(0, 0)!.crop!;

    endDays(f, 3);
    waterAllAndEndDay(f, 1); // day 4 of the drought: watered
    expect(crop.consecutiveDryDays).toBe(0);
    endDays(f, 3);
    expect(crop.withered).toBeFalse();
    endDays(f, 1);
    expect(crop.withered).toBeTrue();
  });

  it('never changes a withered crop', () => {
    const f = createFixture();
    plantAt(f, 0, 0, 'carrot');
    endDays(f, 4);
    const crop = f.grid.get(0, 0)!.crop!;
    const snapshot = JSON.stringify(crop);
    const growthEvents = () => f.events.filter((e) => e.type === 'CropStageAdvanced' || e.type === 'CropWithered').length;
    const before = growthEvents();

    waterAllAndEndDay(f, 3);

    expect(JSON.stringify(crop)).toBe(snapshot);
    expect(growthEvents()).toBe(before);
  });

  describe('days worth several days of growth (rain)', () => {
    it('carries the extra days over into the next stages', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot'); // stages: 1 / 1 / 2 → mature
      const crop = f.grid.get(0, 0)!.crop!;
      f.weather.growthDays = 3;

      waterAllAndEndDay(f, 1);

      expect([crop.stageIndex, crop.daysInStage]).toEqual([2, 1]);
      expect(ofType(f.events, 'CropStageAdvanced').map((e) => e.newStageIndex)).toEqual([1, 2]);
      expect(f.calendar.currentDay).toBe(2);
    });

    it('stops at the mature stage', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot');
      const crop = f.grid.get(0, 0)!.crop!;
      f.weather.growthDays = 3;
      waterAllAndEndDay(f, 2);
      expect([crop.stageIndex, crop.daysInStage]).toEqual([3, 0]);
      expectInvariants(f);
    });

    it('gives a dry crop nothing, and still counts as a single dry day', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot');
      f.weather.growthDays = 3;
      endDays(f, 1);
      const crop = f.grid.get(0, 0)!.crop!;
      expect([crop.stageIndex, crop.daysInStage, crop.consecutiveDryDays]).toEqual([0, 0, 1]);
    });

    it('also shortens regrowing', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'berry'); // regrows in 2 days
      waterAllAndEndDay(f, 3);
      expect(f.planting.harvest(0, 0).ok).toBeTrue();
      f.weather.growthDays = 3;
      waterAllAndEndDay(f, 1);
      expect(f.grid.get(0, 0)!.crop!.stageIndex).toBe(2);
    });
  });

  describe('seasons', () => {
    const lastDayOfSpring = { daysPerSeason: 28, dayInSeason: 28 };

    it('withers an out-of-season crop that is mid-growth (edge 8)', () => {
      const f = createFixture(lastDayOfSpring);
      plantAt(f, 0, 0, 'carrot'); // spring only
      f.events.length = 0;

      waterAllAndEndDay(f, 1);

      expect(f.grid.get(0, 0)!.crop!.withered).toBeTrue();
      expect(f.grid.get(0, 0)!.crop!.stageIndex).toBe(0);
      expect(ofType(f.events, 'CropWithered')[0].reason).toBe('season');
      expect(ofType(f.events, 'DayEnded')).toEqual([
        { type: 'DayEnded', day: 2, season: 'summer', seasonChanged: true },
      ]);
    });

    it('withers a mature out-of-season crop that was not harvested (edge 9)', () => {
      const f = createFixture({ daysPerSeason: 28, dayInSeason: 24 });
      plantAt(f, 0, 0, 'carrot');
      waterAllAndEndDay(f, 4); // mature, still spring (day 28)
      expect(f.grid.get(0, 0)!.crop!.withered).toBeFalse();

      endDays(f, 1);

      expect(f.grid.get(0, 0)!.crop!.withered).toBeTrue();
    });

    it('keeps crops that are valid in the new season', () => {
      const f = createFixture(lastDayOfSpring);
      plantAt(f, 0, 0, 'berry'); // spring + summer
      waterAllAndEndDay(f, 1);
      expect(f.grid.get(0, 0)!.crop!.withered).toBeFalse();
      expect(f.grid.get(0, 0)!.crop!.stageIndex).toBe(1);
    });

    it('wraps from winter back to spring', () => {
      const calendar = new InMemoryCalendar({ season: 'winter', dayInSeason: 28, daysPerSeason: 28 });
      calendar.advanceDay();
      expect(calendar.currentSeason).toBe('spring');
    });
  });

  it('processes plots in row-major order (y, then x)', () => {
    const f = createFixture();
    plantAt(f, 0, 1, 'carrot');
    plantAt(f, 1, 0, 'carrot');
    f.events.length = 0;

    waterAllAndEndDay(f, 1);

    expect(ofType(f.events, 'CropStageAdvanced').map((e) => [e.x, e.y])).toEqual([[1, 0], [0, 1]]);
  });

  it('lets growth modifiers decide whether a plot counts as watered', () => {
    const f = createFixture({ growthModifiers: [() => true] }); // e.g. rain waters everything
    plantAt(f, 0, 0, 'carrot');
    f.growth.endDay();
    expect(f.grid.get(0, 0)!.crop!.stageIndex).toBe(1);
  });

  it('is deterministic for the same seed and inputs', () => {
    const run = (seed: number) => {
      const f = createFixture({ seed });
      plantAt(f, 0, 0, 'carrot');
      plantAt(f, 1, 0, 'berry');
      waterAllAndEndDay(f, 4);
      f.planting.harvest(0, 0);
      f.planting.harvest(1, 0);
      endDays(f, 5);
      return { plots: JSON.parse(JSON.stringify(f.grid.plots())), events: f.events, items: f.inventory.count('carrot') };
    };
    expect(run(42)).toEqual(run(42));
  });

  it('SeededRng stays within bounds and repeats for a seed', () => {
    const a = new SeededRng(5);
    const b = new SeededRng(5);
    for (let i = 0; i < 200; i++) {
      const value = a.int(2, 4);
      expect(value).toBe(b.int(2, 4));
      expect(value).toBeGreaterThanOrEqual(2);
      expect(value).toBeLessThanOrEqual(4);
    }
  });

  it('SimpleEventBus unsubscribes handlers', () => {
    const f = createFixture();
    const handler = jasmine.createSpy('handler');
    const off = f.bus.on('DayEnded', handler);
    f.growth.endDay();
    off();
    f.growth.endDay();
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('GrowthService fruit sets', () => {
  const BANANA = 'banana_tree';
  const lastStage = (f: ReturnType<typeof createFixture>) => f.registry.get(BANANA)!.stages.length - 1;

  /** Waters and ends days until the banana at (0, 0) is ripe. */
  function ripen(f: ReturnType<typeof createFixture>) {
    for (let day = 0; day < 30 && f.grid.get(0, 0)!.crop!.stageIndex < lastStage(f); day++) waterAllAndEndDay(f);
    return f.grid.get(0, 0)!.crop!;
  }

  it('rolls 1 to 4 bunches when a banana ripens at day end, and none before', () => {
    const f = createFixture();
    plantAt(f, 0, 0, BANANA);
    waterAllAndEndDay(f);
    expect(f.grid.get(0, 0)!.crop!.fruitCount).toBeUndefined();
    const crop = ripen(f);
    expect(crop.fruitCount).toBeGreaterThanOrEqual(1);
    expect(crop.fruitCount).toBeLessThanOrEqual(4);
  });

  it('has the bunches set before CropStageAdvanced reaches the last stage, so the renderer shows them', () => {
    const f = createFixture();
    plantAt(f, 0, 0, BANANA);
    const seen: (number | undefined)[] = [];
    f.bus.on('CropStageAdvanced', (e) => {
      if (e.newStageIndex === lastStage(f)) seen.push(f.grid.get(0, 0)!.crop!.fruitCount);
    });
    ripen(f);
    expect(seen.length).toBe(1);
    expect(seen[0]).toBeDefined();
  });

  it('rolls the bunches when a banana ripens in real time (tick)', () => {
    const f = createFixture();
    f.clock.advance(1); // real-time growth treats a start time of 0 as "not started"
    plantAt(f, 0, 0, BANANA);
    f.watering.waterAll();
    f.growth.tick();
    f.clock.advance(f.clock.msPerGameDay * 100);
    f.growth.tick();
    const crop = f.grid.get(0, 0)!.crop!;
    expect(crop.stageIndex).toBe(lastStage(f));
    expect(crop.fruitCount).toBeGreaterThanOrEqual(1);
  });

  it('gives a ripe banana that has no bunches yet (an old save) its bunches on the next tick', () => {
    const f = createFixture();
    plantAt(f, 0, 0, BANANA);
    const crop = f.grid.get(0, 0)!.crop!;
    crop.stageIndex = lastStage(f);
    f.growth.tick();
    expect(crop.fruitCount).toBeGreaterThanOrEqual(1);
  });

  it('sets more bunches in a rainy summer than in a snowy winter', () => {
    const count = (season: 'summer' | 'winter', weather: 'rainy' | 'snowy', seed: number) => {
      const f = createFixture({ season, weather, seed });
      plantAt(f, 0, 0, BANANA);
      const crop = f.grid.get(0, 0)!.crop!;
      crop.stageIndex = lastStage(f);
      f.growth.setFruit(crop);
      return crop.fruitCount!;
    };
    for (let seed = 1; seed <= 20; seed++) {
      expect(count('summer', 'rainy', seed)).toBeGreaterThanOrEqual(3);
      expect(count('winter', 'snowy', seed)).toBeLessThanOrEqual(2);
    }
  });

  it('uses the weather at the moment of ripening', () => {
    const f = createFixture({ season: 'summer', weather: 'stormy', seed: 4 });
    const g = createFixture({ season: 'summer', weather: 'stormy', seed: 4 });
    [f, g].forEach((fx) => plantAt(fx, 0, 0, BANANA));
    g.weather.weather = 'rainy';
    const a = ripen(f).fruitCount!;
    const b = ripen(g).fruitCount!;
    expect(b - a).toBe(Math.min(4, a + 2) - a);
  });

  it('leaves crops without a fruit set alone', () => {
    const f = createFixture();
    plantAt(f, 0, 0, 'carrot');
    const crop = f.grid.get(0, 0)!.crop!;
    crop.stageIndex = f.registry.get('carrot')!.stages.length - 1;
    f.growth.setFruit(crop);
    expect('fruitCount' in crop).toBeFalse();
  });

  it('does not roll for an unripe, withered or already set crop, nor without a generator', () => {
    const f = createFixture();
    plantAt(f, 0, 0, BANANA);
    const crop = f.grid.get(0, 0)!.crop!;
    f.growth.setFruit(crop);
    expect(crop.fruitCount).toBeUndefined();

    crop.stageIndex = lastStage(f);
    crop.withered = true;
    f.growth.setFruit(crop);
    expect(crop.fruitCount).toBeUndefined();

    crop.withered = false;
    crop.fruitCount = 2;
    f.growth.setFruit(crop);
    expect(crop.fruitCount).toBe(2);

    const n = createFixture({ growthRolls: false });
    plantAt(n, 0, 0, BANANA);
    const unrolled = n.grid.get(0, 0)!.crop!;
    unrolled.stageIndex = lastStage(n);
    n.growth.setFruit(unrolled);
    expect(unrolled.fruitCount).toBeUndefined();
  });
});
