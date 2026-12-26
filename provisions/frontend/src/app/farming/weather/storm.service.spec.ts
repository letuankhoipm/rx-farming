import { StormConfig } from '../config/weather.config';
import { CropRegistry } from '../crops/crop-registry';
import { EnvironmentService } from '../logic/environment.service';
import { RawCropDefinition, Weather } from '../model/types';
import { load, serialize } from '../persistence/planting-save';
import { SeededRng } from '../ports/in-memory';
import { BERRY, createFixture, DEFAULT_CROP_DATA, Fixture, FixtureOptions, plantAt, sameWeather } from '../testing/farming-test-kit';
import { StormService } from './storm.service';

describe('storm (RXF-009)', () => {
  const big = (options: FixtureOptions = {}) => createFixture({ width: 10, height: 10, energy: 10_000, ...options });
  /** Plants `count` crops from plot `from` on, in row-major order. */
  const plantMany = (f: Fixture, cropId: string, count: number, from = 0) => {
    for (let i = from; i < from + count; i++) plantAt(f, i % f.grid.width, Math.floor(i / f.grid.width), cropId);
  };
  const dead = (f: Fixture, cropId?: string) => [...f.grid.plots()].filter((p) => p.crop?.withered && (!cropId || p.crop.cropId === cropId));
  const at = (f: Fixture) => dead(f).map((p) => `${p.x},${p.y}`);
  /** An environment that is always `calm`, but for the share of days on which a storm starts. */
  const environment = (f: Fixture, calm: Weather, durationDays = StormConfig.durationDays, stormy = 0) => {
    const storm = new StormService({ ...f, rng: new SeededRng(5), config: { ...StormConfig, durationDays } });
    return new EnvironmentService({ ...f, storm, seasons: sameWeather({ stormy }, calm) });
  };
  /** Starts a storm and lets it rage until every crop it picked is dead. */
  const strike = (f: Fixture, day = 1) => {
    f.storm.start(day);
    f.storm.advance(3_600_000);
  };
  const withRate = (stormDeathRate: { min: number; max: number }): RawCropDefinition[] => [...DEFAULT_CROP_DATA, { ...BERRY, stormDeathRate }];

  describe('deaths', () => {
    it('kills 10% to 15% of every crop type, whatever the seed (edge 1)', () => {
      const counts = new Set<number>();
      for (let seed = 1; seed <= 60; seed++) {
        const f = createFixture({ width: 20, height: 20, energy: 10_000, seed });
        plantMany(f, 'carrot', 200);
        plantMany(f, 'berry', 100, 200);
        strike(f);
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
        strike(f);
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
      [...f.grid.plots()].slice(0, 97).forEach((plot) => (plot.crop!.withered = true));
      f.storm.start(1);
      // Only 3 are alive: too few for a death.
      expect(dead(f).length).toBe(97);
      expect(f.events.some((e) => e.type === 'CropWithered')).toBeFalse();
    });

    it('turns living crops withered and keeps them on the grid, seeds included (edge 6)', () => {
      const f = big();
      plantMany(f, 'carrot', 100);
      strike(f);
      expect(dead(f).length).toBeGreaterThan(0);
      expect(dead(f).every((plot) => plot.state === 'planted' && plot.crop!.stageIndex === 0)).toBeTrue();
      expect([...f.grid.plots()].filter((plot) => plot.crop).length).toBe(100);
    });

    it("uses a crop's own stormDeathRate instead of the default (edge 7)", () => {
      const safe = big({ crops: withRate({ min: 0, max: 0 }) });
      const weak = big({ crops: withRate({ min: 1, max: 1 }) });
      [safe, weak].forEach((f) => {
        plantMany(f, 'berry', 50);
        plantMany(f, 'carrot', 50, 50);
        strike(f);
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
      environment(f, 'sunny', { min: 4, max: 4 }, 1);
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
    it('emits DayEnded, StormEnded, WeatherChanged, StormStarted, then the deaths one at a time (edge 8)', () => {
      const f = big();
      const env = environment(f, 'sunny');
      plantMany(f, 'carrot', 50);
      plantMany(f, 'berry', 50, 50);
      f.events.length = 0;
      expect(env.startStorm().ok).toBeTrue();
      const days = f.storm.state ?? env.weatherState.storm!;
      expect(f.events).toEqual([
        { type: 'WeatherChanged', weather: 'stormy', previous: 'sunny' },
        { type: 'StormStarted', day: 1, days: days.daysLeft },
      ]);
      env.advance(StormConfig.firstDeathMs - 1);
      expect(dead(f).length).withContext('nothing dies before the field has stood under water').toBe(0);

      const deaths: { at: number; x: number; y: number; cropId: string }[] = [];
      f.bus.on('CropWithered', (e) => deaths.push({ at: elapsed, ...e }));
      let elapsed = StormConfig.firstDeathMs - 1;
      while (env.weatherState.storm?.doomed) {
        env.advance(100);
        elapsed += 100;
      }
      expect(deaths.length).toBeGreaterThan(1);
      expect(deaths.every((e) => (e as never as { reason: string }).reason === 'storm')).toBeTrue();
      expect(deaths[0].at).toBeLessThanOrEqual(StormConfig.firstDeathMs + 100);
      const { min, max } = StormConfig.deathGapMs;
      deaths.slice(1).forEach((death, i) => {
        const gap = death.at - deaths[i].at;
        expect(gap).toBeGreaterThanOrEqual(min - 100);
        expect(gap).toBeLessThanOrEqual(max + 100);
      });
      // Random places, the types mixed.
      const order = deaths.map((e) => e.y * 10 + e.x);
      expect(order).not.toEqual([...order].sort((a, b) => a - b));
      expect(deaths.slice(0, deaths.length / 2).some((e) => e.cropId === 'carrot')).toBeTrue();
      expect(deaths.slice(0, deaths.length / 2).some((e) => e.cropId === 'berry')).toBeTrue();

      f.events.length = 0;
      for (let i = 0; i < days.daysLeft; i++) f.growth.endDay();
      expect(f.events.map((e) => e.type).filter((type) => type !== 'CropWithered').slice(-3)).toEqual(['DayEnded', 'StormEnded', 'WeatherChanged']);
    });

    it('kills the crops still standing in the night when the day ends', () => {
      const f = big();
      const env = environment(f, 'sunny', { min: 2, max: 2 });
      plantMany(f, 'carrot', 100);
      env.startStorm();
      const doomed = env.weatherState.storm!.doomed!.length;
      env.advance(StormConfig.firstDeathMs);
      expect(dead(f).length).toBe(1);
      f.growth.endDay();
      expect(dead(f).length).toBe(doomed);
      expect(env.weatherState.storm).toEqual({ startedOnDay: 1, daysLeft: 1 });
    });

    it('spares a picked crop that was cleared, replaced or has died before its turn, and all of them when stopped by hand', () => {
      const f = big();
      plantMany(f, 'carrot', 100);
      f.storm.start(1);
      const [cleared, replaced, gone, ...rest] = f.storm.state!.doomed!;
      f.grid.get(cleared.x, cleared.y)!.crop = null;
      f.grid.get(replaced.x, replaced.y)!.crop!.plantedOnDay = 2;
      f.grid.get(gone.x, gone.y)!.crop!.withered = true;
      f.events.length = 0;
      f.storm.advance(3_600_000);
      const killed = f.events.filter((e) => e.type === 'CropWithered') as { x: number; y: number }[];
      expect(killed.map(({ x, y }) => `${x},${y}`)).toEqual(rest.map(({ x, y }) => `${x},${y}`));

      const g = big();
      plantMany(g, 'carrot', 100);
      g.storm.start(1);
      g.storm.stop(1);
      g.storm.advance(3_600_000);
      expect(dead(g).length).toBe(0);
    });

    it('ends after exactly its number of days (edge 11)', () => {
      [1, 2, 4].forEach((length) => {
        const f = createFixture();
        const env = environment(f, 'sunny', { min: length, max: length });
        env.startStorm();
        for (let day = 1; day < length; day++) {
          f.growth.endDay();
          expect([env.weather, env.weatherState.storm!.daysLeft]).toEqual(['stormy', length - day]);
        }
        f.growth.endDay();
        expect(env.weatherState).toEqual({ weather: 'sunny', storm: null, tomorrow: 'sunny' });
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
      const env = environment(f, 'sunny', { min: 1, max: 1 }, 0.9);
      let previous: Weather = env.weather;
      let storms = 0;
      expect(previous).toBe('sunny');
      for (let day = 0; day < 40; day++) {
        f.growth.endDay();
        const today = env.weather;
        if (today === 'stormy') storms++;
        if (previous === 'stormy') expect(today).toBe('sunny');
        env.advance(3_600_000 * 0.9);
        expect(env.weather).toBe(today);
        previous = today;
      }
      expect(storms).toBeGreaterThan(10);
    });

    it('cannot be started again while it rages, which changes nothing (edge 12)', () => {
      const f = big();
      const env = environment(f, 'sunny');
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
        const env = environment(f, 'rainy');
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

  it('goes on after saving and loading: the crops it had yet to kill die, no other (edge 9)', () => {
    const f = big();
    const env = environment(f, 'sunny', { min: 2, max: 2 });
    plantMany(f, 'carrot', 100);
    env.startStorm();
    env.advance(StormConfig.firstDeathMs);
    const pending = env.weatherState.storm!.doomed!;
    expect(pending.length).toBeGreaterThan(0);
    const blob = JSON.parse(JSON.stringify(serialize(f.grid, env.weatherState)));

    const g = big();
    const other = environment(g, 'cloudy');
    const { weather, repairs } = load(blob, g.grid, g.registry);
    other.restoreWeather(weather!);
    expect(repairs).toEqual([]);
    expect(other.weatherState).toEqual(env.weatherState);
    expect(at(g)).toEqual(at(f));
    expect(g.events.map((e) => e.type)).toEqual(['WeatherChanged']);

    other.advance(3_600_000);
    env.advance(3_600_000);
    expect(at(g)).toEqual(at(f));
    expect(other.weatherState.storm).toEqual({ startedOnDay: 1, daysLeft: 2 });
    g.growth.endDay();
    expect(other.weather).toBe('stormy');
    g.growth.endDay();
    expect(other.weatherState).toEqual({ weather: 'cloudy', storm: null, tomorrow: 'cloudy' });
  });

  it('drops broken crops of a saved storm, and dies at once after a broken wait', () => {
    const f = big();
    plantMany(f, 'carrot', 10);
    const blob = JSON.parse(JSON.stringify(serialize(f.grid, { weather: 'stormy', storm: { startedOnDay: 1, daysLeft: 1 } })));
    const good = { x: 2, y: 0, cropId: 'carrot', plantedOnDay: 1 };
    blob.weather.storm.doomed = [good, { x: -1, y: 0, cropId: 'carrot', plantedOnDay: 1 }, { x: 1, y: 0 }, null];
    blob.weather.storm.msToNextDeath = 'soon';
    expect(load(blob, f.grid, f.registry).weather!.storm).toEqual({ startedOnDay: 1, daysLeft: 1, doomed: [good], msToNextDeath: 0 });
    blob.weather.storm.doomed = 'all';
    expect(load(blob, f.grid, f.registry).weather!.storm).toEqual({ startedOnDay: 1, daysLeft: 1 });
  });
});
