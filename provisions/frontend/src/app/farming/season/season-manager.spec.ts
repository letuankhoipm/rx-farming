import { SeasonConfig, SeasonConfigValues } from '../config/season.config';
import { PlantingEvent } from '../events/planting-events';
import { EnvironmentService } from '../logic/environment.service';
import { GrowthService } from '../logic/growth.service';
import { CropDataEntry, SEASONS, Season } from '../model/types';
import { load, serialize } from '../persistence/planting-save';
import { SeededRng } from '../ports/in-memory';
import { BERRY, createFixture, DEFAULT_CROP_DATA, plantAt, sameWeather } from '../testing/farming-test-kit';
import { CropRegistry } from '../crops/crop-registry';
import { seasonBlend, weatherOdds } from './season-date';
import { SeasonManager } from './season-manager';

describe('seasons (RXF-011)', () => {
  function setup(config: SeasonConfigValues = SeasonConfig) {
    const f = createFixture();
    const seasons = new SeasonManager({ bus: f.bus, config });
    const environment = new EnvironmentService({ ...f, calendar: seasons, seasons: config });
    const growth = new GrowthService({ ...f, calendar: seasons, weather: environment, seasons: config });
    const endDays = (n: number) => {
      for (let i = 0; i < n; i++) growth.endDay();
    };
    return { ...f, f, seasons, environment, growth, endDays };
  }

  it('runs spring, summer, autumn, winter, 15 days each, and starts over', () => {
    const t = setup();
    const seen: string[] = [];
    for (let day = 0; day < 120; day++) {
      seen.push(`${t.seasons.currentSeason} ${t.seasons.dayInSeason}`);
      t.growth.endDay();
    }
    const year = SEASONS.flatMap((season) => Array.from({ length: 15 }, (_, i) => `${season} ${i + 1}`));
    expect(seen).toEqual([...year, ...year]);
    expect(t.seasons.currentDay).toBe(121);
  });

  it('takes the length of a season from the config', () => {
    const t = setup({ ...SeasonConfig, daysPerSeason: 3 });
    t.endDays(3);
    expect(t.seasons.state).toEqual({ day: 4, season: 'summer', dayInSeason: 1 });
  });

  it('announces every new day, and a new season right after its day, once the old day is settled', () => {
    const t = setup({ ...SeasonConfig, daysPerSeason: 2 });
    const log: PlantingEvent[] = [];
    const offDay = t.seasons.onDayChanged((e) => log.push(e));
    const offSeason = t.seasons.onSeasonChanged((e) => log.push(e));
    t.endDays(2);
    expect(log).toEqual([
      { type: 'DayChanged', day: 2, season: 'spring', dayInSeason: 2 },
      { type: 'DayChanged', day: 3, season: 'summer', dayInSeason: 1 },
      { type: 'SeasonChanged', season: 'summer', previous: 'spring' },
    ]);
    offDay();
    offSeason();
    t.endDays(2);
    expect(log.length).toBe(3);
  });

  it('turns toward the next season in its last 2 days only', () => {
    const at = (dayInSeason: number, transitionDays = 2) => seasonBlend({ season: 'winter', dayInSeason }, 15, transitionDays);
    expect(at(13)).toEqual({ from: 'winter', to: 'spring', t: 0 });
    expect(at(14).t).toBeCloseTo(1 / 3);
    expect(at(15).t).toBeCloseTo(2 / 3);
    expect(at(15, 0).t).toBe(0);
  });

  it('mixes the weather of both seasons in a transition, but not their storms', () => {
    const odds = (from: Season, to: Season, t: number) => weatherOdds({ from, to, t }, SeasonConfig, 'stormy');
    expect(odds('autumn', 'winter', 0).others['snowy'] ?? 0).toBe(0);
    const late = odds('autumn', 'winter', 0.5);
    expect(late.others['snowy']).toBeCloseTo(0.25);
    expect(late.storm).toBe(0.15);
    expect(odds('summer', 'autumn', 0.5).storm).toBe(0);
    expect(Object.values(late.others).reduce((sum, n) => sum + n, 0)).toBeCloseTo(1);
  });

  it('dev: skips to the eve of any season, forward only', () => {
    const t = setup();
    SEASONS.forEach((season) => {
      const before = t.seasons.currentDay;
      t.seasons.skipToEveOf(season);
      expect(t.seasons.currentDay).toBeGreaterThanOrEqual(before);
      t.growth.endDay();
      expect(t.seasons.state).toEqual(jasmine.objectContaining({ season, dayInSeason: 1 }));
    });
  });

  describe('saving', () => {
    it('keeps the season, the day in it and the forecast through JSON', () => {
      const t = setup();
      t.endDays(38);
      const blob = JSON.parse(JSON.stringify(serialize(t.grid, t.environment.weatherState, t.seasons.state)));
      const other = setup();
      const report = load(blob, other.grid, other.registry);
      expect(report.repairs).toEqual([]);
      other.seasons.restore(report.season!);
      other.environment.restoreWeather(report.weather!);
      expect(other.seasons.state).toEqual({ day: 39, season: 'autumn', dayInSeason: 9 });
      expect(other.environment.weatherState).toEqual(t.environment.weatherState);
    });

    it('drops a broken date and keeps the current one', () => {
      const f = createFixture();
      const logger = jasmine.createSpyObj('logger', ['warn', 'error']);
      const good = { day: 20, season: 'summer', dayInSeason: 5 };
      [null, 'summer', { ...good, season: 'monsoon' }, { ...good, day: 0 }, { ...good, dayInSeason: 0 }, { ...good, dayInSeason: 1.5 }].forEach((season) => {
        const report = load({ version: 3, plots: [], season }, f.grid, f.registry, logger);
        expect(report.season).toBeNull();
        expect(report.repairs.length).toBe(1);
      });
    });

    it('puts a date past a season that became shorter on its last day', () => {
      const t = setup({ ...SeasonConfig, daysPerSeason: 5 });
      t.seasons.restore({ day: 12, season: 'spring', dayInSeason: 12 });
      expect(t.seasons.dayInSeason).toBe(5);
      t.growth.endDay();
      expect(t.seasons.currentSeason).toBe('summer');
    });
  });

  describe('growth', () => {
    const LONG: CropDataEntry = { ...BERRY, id: 'long', seedItemId: 'long_seed', seasons: [...SEASONS], regrow: undefined, stages: [{ name: 'seed', daysRequired: 500, spriteKey: 'a' }, { name: 'mature', daysRequired: 0, spriteKey: 'b' }] };

    /** Watered days a crop gains over a whole season with the default weather chances. */
    function gain(season: Season, crop: CropDataEntry = LONG, seed = 1): number {
      const f = createFixture({ season, seed, crops: [crop as never] });
      const environment = new EnvironmentService({ ...f, rng: new SeededRng(seed) });
      const growth = new GrowthService({ ...f, weather: environment });
      plantAt(f, 0, 0, crop.id!);
      for (let day = 0; day < 14; day++) {
        // Long enough for both waterings of a scorching day.
        environment.advance(120_000);
        f.watering.waterAll();
        if (f.grid.get(0, 0)!.crop!.withered) return NaN;
        growth.endDay();
      }
      return f.grid.get(0, 0)!.crop!.daysInStage;
    }
    const average = (season: Season, crop?: CropDataEntry) => {
      const gains = Array.from({ length: 80 }, (_, i) => gain(season, crop, i + 1)).filter((n) => !Number.isNaN(n));
      return gains.reduce((sum, n) => sum + n, 0) / gains.length;
    };

    it('is fastest in spring and slowest in winter', () => {
      const [spring, summer, autumn, winter] = SEASONS.map((season) => average(season));
      expect(Math.max(summer, autumn, winter)).toBeLessThan(spring);
      expect(winter).toBeLessThan(Math.min(summer, autumn));
    });

    it('is slower in a season the crop survives but does not prefer', () => {
      const summerCrop = { ...LONG, preferredSeasons: ['summer'] };
      expect(gain('spring', summerCrop) / gain('spring')).toBeCloseTo(SeasonConfig.offSeasonGrowthRate);
      expect(gain('summer', summerCrop)).toBeCloseTo(gain('summer'));
    });

    it('counts the last day of a season with the rate of that season', () => {
      const config: SeasonConfigValues = { ...sameWeather({}, 'cloudy'), daysPerSeason: 2 };
      config.seasons = { ...config.seasons, spring: { ...config.seasons.spring, growthRate: 2 } };
      const f = createFixture({ crops: [LONG as never] });
      const seasons = new SeasonManager({ bus: f.bus, config });
      const environment = new EnvironmentService({ ...f, calendar: seasons, seasons: config });
      const growth = new GrowthService({ ...f, calendar: seasons, weather: environment });
      plantAt(f, 0, 0, 'long');
      for (let i = 0; i < 3; i++) {
        f.watering.waterAll();
        growth.endDay();
      }
      expect(f.grid.get(0, 0)!.crop!.daysInStage).toBe(5);
    });

    it('keeps the preferred seasons that the crop survives, and rejects unknown ones or none', () => {
      const preferred = (preferredSeasons: string[]) => new CropRegistry([{ ...BERRY, preferredSeasons }]).get('berry')!.preferredSeasons;
      expect(() => preferred(['monsoon'])).toThrowError(/preferredSeasons \[monsoon\]/);
      expect(() => preferred([])).toThrowError(/preferredSeasons/);
      expect(preferred(['summer', 'winter'])).toEqual(['summer']);
      // Nothing left: it likes all of its seasons alike.
      expect(preferred(['winter'])).toBeUndefined();
    });

    it('every default crop has its favourite seasons', () => {
      const registry = new CropRegistry(DEFAULT_CROP_DATA);
      const crops = registry.all().filter((crop) => crop.visual);
      expect(crops.length).toBeGreaterThan(0);
      crops.forEach((crop) => expect(crop.preferredSeasons?.length).withContext(crop.id).toBeGreaterThan(0));
    });
  });
});
