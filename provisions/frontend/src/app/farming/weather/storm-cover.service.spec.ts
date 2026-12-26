import { createFixture, FixtureOptions, plantAt } from '../testing/farming-test-kit';
import { StormCoverService } from './storm-cover.service';

describe('StormCoverService (RXF-011)', () => {
  function setup(options: FixtureOptions = {}) {
    const f = createFixture({ width: 10, height: 10, energy: 10_000, ...options });
    const forecast = { stormComing: true };
    const cover = new StormCoverService({ ...f, forecast });
    const plant = (count: number) => {
      for (let i = 0; i < count; i++) plantAt(f, i % 10, Math.floor(i / 10), 'carrot');
    };
    const crops = () => [...f.grid.plots()].flatMap((plot) => plot.crop ?? []);
    return { ...f, f, forecast, cover, plant, crops };
  }

  it('keeps the storm from killing the covered crops, and only those', () => {
    const t = setup();
    t.plant(60);
    expect(t.cover.coverAll()).toEqual({ ok: true, value: 60 });
    for (let i = 60; i < 100; i++) plantAt(t.f, i % 10, Math.floor(i / 10), 'carrot');
    t.storm.start(1);
    t.storm.advance(3_600_000);
    const dead = t.crops().filter((crop) => crop.withered);
    expect(dead.length).toBeGreaterThan(0);
    expect(dead.length).toBeLessThanOrEqual(6);
    expect(dead.some((crop) => crop.covered)).toBeFalse();
  });

  it('takes the nets off when the storm is over', () => {
    const t = setup();
    t.plant(3);
    t.cover.coverAll();
    t.storm.start(1);
    expect(t.crops().every((crop) => crop.covered)).toBeTrue();
    t.storm.stop(2);
    expect(t.crops().some((crop) => 'covered' in crop)).toBeFalse();
    expect(t.events.filter((e) => e.type === 'CropUncovered').length).toBe(3);
  });

  it('costs energy per crop and stops when that runs out', () => {
    const t = setup();
    t.plant(5);
    t.stats.energy = 2;
    expect(t.cover.coverAll()).toEqual({ ok: true, value: 2 });
    expect([t.stats.energy, t.cover.uncoveredCount]).toEqual([0, 3]);
    expect(t.cover.coverAll()).toEqual({ ok: false, reason: 'INSUFFICIENT_ENERGY' });
  });

  it('refuses without a storm ahead or without a living crop, which changes nothing', () => {
    const t = setup();
    expect(t.cover.coverAll()).toEqual({ ok: false, reason: 'NO_CROP' });
    t.plant(1);
    t.forecast.stormComing = false;
    const { energy } = t.stats;
    expect(t.cover.coverAll()).toEqual({ ok: false, reason: 'NO_STORM_COMING' });
    expect([t.stats.energy, t.cover.uncoveredCount]).toEqual([energy, 1]);
  });
});
