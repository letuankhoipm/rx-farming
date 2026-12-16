import { StormConfig } from '../config/weather.config';
import { CropRegistry } from '../logic/crop-registry';
import { EnvironmentService } from '../logic/environment.service';
import { EnvironmentConfig } from '../config/environment.config';
import { RawCropDefinition, Weather } from '../model/types';
import { load, serialize } from '../persistence/planting-save';
import { SeededRng } from '../ports/in-memory';
import { BERRY, createFixture, DEFAULT_CROP_DATA, Fixture, FixtureOptions, plantAt } from '../testing/farming-test-kit';
import { StormService } from './storm.service';

describe('storm (RXF-009)', () => {
  const big = (options: FixtureOptions = {}) => createFixture({ width: 10, height: 10, energy: 10_000, ...options });
  /** Plants `count` crops from plot `from` on, in row-major order. */
  const plantMany = (f: Fixture, cropId: string, count: number, from = 0) => {
    for (let i = from; i < from + count; i++) plantAt(f, i % f.grid.width, Math.floor(i / f.grid.width), cropId);
  };
  const dead = (f: Fixture, cropId?: string) => f.grid.plots.filter((p) => p.crop?.withered && (!cropId || p.crop.cropId === cropId));
  const at = (f: Fixture) => dead(f).map((p) => `${p.x},${p.y}`);
  /** An environment whose only weathers are the given ones, so a day start rolls them for sure. */
  const environment = (f: Fixture, weights: Partial<Record<Weather, number>>, durationDays = StormConfig.durationDays) => {
    const storm = new StormService({ ...f, rng: new SeededRng(5), config: { ...StormConfig, durationDays } });
    const weatherBySeason = { spring: weights, summer: weights, autumn: weights, winter: weights };
    return new EnvironmentService({ ...f, storm, config: { ...EnvironmentConfig, weatherBySeason } });
  };
  const withRate = (stormDeathRate: { min: number; max: number }): RawCropDefinition[] => [...DEFAULT_CROP_DATA, { ...BERRY, stormDeathRate }];

  describe('deaths', () => {
    it('kills 10% to 15% of every crop type, whatever the seed (edge 1)', () => {
      const counts = new Set<number>();
      for (let seed = 1; seed <= 60; seed++) {
        const f = createFixture({ width: 20, height: 20, energy: 10_000, seed });
        plantMany(f, 'carrot', 200);
        plantMany(f, 'berry', 100, 200);
        f.storm.start(1);
        const carrots = dead(f, 'carrot').length;
        expect(carrots).toBeGreaterThanOrEqual(20);
        expect(carrots).toBeLessThanOrEqual(30);
        expect(dead(f, 'berry').length).toBeGreaterThanOrEqual(10);
        expect(dead(f, 'berry').length).toBeLessThanOrEqual(15);
        counts.add(carrots);
      }
      expect(counts.size).toBeGreaterThan(5);
    });

    it('gives the same storm for the same seed, and another one for another seed (edge 2)', () => {
      const run = (seed: number) => {
        const f = big({ seed });
        plantMany(f, 'carrot', 100);
        f.storm.start(1);
        return { at: at(f), state: f.storm.state };
      };
      expect(run(3)).toEqual(run(3));
      expect(run(3).at).not.toEqual(run(4).at);
    });

    it('passes over an empty field without an error (edge 3)', () => {
      const f = createFixture();
      f.planting.till(0, 0);
      expect(() => f.storm.start(1)).not.toThrow();
      expect(f.events.filter((e) => e.type === 'CropWithered')).toEqual([]);
    });

    it('spares a crop type with 3 plants or fewer (edge 4)', () => {
      for (let seed = 1; seed <= 30; seed++) {
        const f = big({ seed });
        plantMany(f, 'carrot', 3);
        plantMany(f, 'berry', 1, 3);
        f.storm.start(1);
        expect(dead(f).length).toBe(0);
      }
    });

    it('neither counts nor hits crops that are already dead (edge 5)', () => {
      const f = big();
      plantMany(f, 'carrot', 100);
      f.grid.plots.slice(0, 97).forEach((plot) => (plot.crop!.withered = true));
      f.storm.start(1);
      // Only 3 are alive: too few for a death.
      expect(dead(f).length).toBe(97);
      expect(f.events.some((e) => e.type === 'CropWithered')).toBeFalse();
    });

    it('turns living crops withered and keeps them on the grid, seeds included (edge 6)', () => {
      const f = big();
      plantMany(f, 'carrot', 100);
      f.storm.start(1);
      expect(dead(f).length).toBeGreaterThan(0);
      expect(dead(f).every((plot) => plot.state === 'planted' && plot.crop!.stageIndex === 0)).toBeTrue();
      expect(f.grid.plots.filter((plot) => plot.crop).length).toBe(100);
    });

    it("uses a crop's own stormDeathRate instead of the default (edge 7)", () => {
      const safe = big({ crops: withRate({ min: 0, max: 0 }) });
      const weak = big({ crops: withRate({ min: 1, max: 1 }) });
      [safe, weak].forEach((f) => {
        plantMany(f, 'berry', 50);
        plantMany(f, 'carrot', 50, 50);
        f.storm.start(1);
        expect(dead(f, 'carrot').length).toBeGreaterThan(0);
        expect(dead(f, 'carrot').length).toBeLessThan(9);
      });
      expect(dead(safe, 'berry').length).toBe(0);
      expect(dead(weak, 'berry').length).toBe(50);
    });

    it('rejects a stormDeathRate outside 0 <= min <= max <= 1', () => {
      [{ min: -0.1, max: 0.1 }, { min: 0.2, max: 0.1 }, { min: 0, max: 1.1 }, {}, null].forEach((rate) =>
        expect(() => new CropRegistry(withRate(rate as never))).toThrowError(/stormDeathRate/),
      );
      expect(new CropRegistry(withRate({ min: 0.2, max: 0.3 })).get('berry')!.stormDeathRate).toEqual({ min: 0.2, max: 0.3 });
    });

    it('hits once per storm: the second day and crops planted during it are safe', () => {
      const f = big();
      plantMany(f, 'carrot', 90);
      environment(f, { stormy: 1 }, { min: 4, max: 4 });
      f.growth.endDay();
      f.growth.endDay();
      f.events.length = 0;
      const before = at(f);
      plantMany(f, 'carrot', 10, 90);
      f.growth.endDay();
      expect(at(f)).toEqual(before);
    });
  });

  describe('life', () => {
    it('emits DayEnded, StormEnded, WeatherChanged, StormStarted, then the deaths row by row (edge 8)', () => {
      const f = big();
      const env = environment(f, { sunny: 1 });
      plantMany(f, 'carrot', 50);
      plantMany(f, 'berry', 50, 50);
      f.events.length = 0;
      expect(env.startStorm().ok).toBeTrue();
      const days = f.storm.state ?? env.weatherState.storm!;
      expect(f.events.slice(0, 2)).toEqual([
        { type: 'WeatherChanged', weather: 'stormy', previous: 'sunny' },
        { type: 'StormStarted', day: 1, days: days.daysLeft },
      ]);
      const deaths = f.events.slice(2) as { type: string; reason: string; x: number; y: number }[];
      expect(deaths.length).toBeGreaterThan(1);
      expect(deaths.every((e) => e.type === 'CropWithered' && e.reason === 'storm')).toBeTrue();
      const order = deaths.map((e) => e.y * 10 + e.x);
      expect(order).toEqual([...order].sort((a, b) => a - b));

      f.events.length = 0;
      for (let i = 0; i < days.daysLeft; i++) f.growth.endDay();
      expect(f.events.map((e) => e.type).filter((type) => type !== 'CropWithered').slice(-3)).toEqual(['DayEnded', 'StormEnded', 'WeatherChanged']);
    });

    it('ends after exactly its number of days (edge 11)', () => {
      [1, 2, 4].forEach((length) => {
        const f = createFixture();
        const env = environment(f, { sunny: 1 }, { min: length, max: length });
        env.startStorm();
        for (let day = 1; day < length; day++) {
          f.growth.endDay();
          expect([env.weather, env.weatherState.storm!.daysLeft]).toEqual(['stormy', length - day]);
        }
        f.growth.endDay();
        expect(env.weatherState).toEqual({ weather: 'sunny', storm: null });
      });
    });

    it('lasts 1 or 2 days', () => {
      const lengths = new Set<number>();
      const f = createFixture();
      for (let i = 0; i < 40; i++) {
        f.storm.start(1);
        lengths.add(f.storm.state!.daysLeft);
      }
      expect([...lengths].sort()).toEqual([1, 2]);
    });

    it('starts only with a new day, never opens the game, and never follows another storm', () => {
      const f = createFixture();
      const env = environment(f, { sunny: 1, stormy: 9 }, { min: 1, max: 1 });
      let previous: Weather = env.weather;
      let storms = 0;
      expect(previous).toBe('sunny');
      for (let day = 0; day < 40; day++) {
        f.growth.endDay();
        const today = env.weather;
        if (today === 'stormy') storms++;
        if (previous === 'stormy') expect(today).toBe('sunny');
        // Three weather changes within the day: they neither bring a storm nor end one.
        for (let i = 0; i < 3; i++) {
          env.advance(3_600_000 / 4);
          expect(env.weather).toBe(today);
        }
        previous = today;
      }
      expect(storms).toBeGreaterThan(10);
    });

    it('cannot be started again while it rages, which changes nothing (edge 12)', () => {
      const f = big();
      const env = environment(f, { sunny: 1 });
      plantMany(f, 'carrot', 100);
      env.startStorm();
      const before = [env.weatherState, at(f)];
      f.events.length = 0;
      expect(env.startStorm()).toEqual({ ok: false, reason: 'STORM_ACTIVE' });
      expect([env.weatherState, at(f)]).toEqual(before as never);
      expect(f.events).toEqual([]);
    });

    it('waters every tilled plot, empty and dead ones too, but rain does not', () => {
      const check = (storm: boolean) => {
        const f = createFixture();
        const env = environment(f, { rainy: 1 });
        plantAt(f, 0, 0, 'carrot');
        plantAt(f, 1, 0, 'carrot');
        f.grid.get(1, 0)!.crop!.withered = true;
        f.planting.till(2, 0);
        if (storm) env.startStorm();
        env.advance(250);
        return [0, 1, 2, 3].map((x) => f.grid.get(x, 0)!.watered);
      };
      expect(check(true)).toEqual([true, true, true, false]);
      expect(check(false)).toEqual([true, false, false, false]);
    });
  });

  it('goes on after saving and loading, without hitting the crops again (edge 9)', () => {
    const f = big();
    const env = environment(f, { sunny: 1 }, { min: 2, max: 2 });
    plantMany(f, 'carrot', 100);
    env.startStorm();
    const blob = JSON.parse(JSON.stringify(serialize(f.grid, env.weatherState)));

    const g = big();
    const other = environment(g, { cloudy: 1 });
    const { weather, repairs } = load(blob, g.grid, g.registry);
    other.restoreWeather(weather!);
    expect(repairs).toEqual([]);
    expect(other.weatherState).toEqual({ weather: 'stormy', storm: { startedOnDay: 1, daysLeft: 2 } });
    expect(at(g)).toEqual(at(f));
    expect(g.events.map((e) => e.type)).toEqual(['WeatherChanged']);
    g.growth.endDay();
    expect(other.weather).toBe('stormy');
    g.growth.endDay();
    expect(other.weatherState).toEqual({ weather: 'cloudy', storm: null });
  });
});
