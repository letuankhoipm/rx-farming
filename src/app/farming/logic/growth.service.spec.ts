import { PlantingEvent } from '../events/planting-events';
import { InMemoryCalendar, SeededRng } from '../ports/in-memory';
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
    const f = createFixture();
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
      return { plots: JSON.parse(JSON.stringify(f.grid.plots)), events: f.events, items: f.inventory.count('carrot') };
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
