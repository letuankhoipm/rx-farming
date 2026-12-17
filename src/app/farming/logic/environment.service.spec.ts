import { WATER_INTERVAL_MS } from '../config/environment.config';
import { SeasonConfig, SeasonConfigValues } from '../config/season.config';
import { SEASONS, Weather } from '../model/types';
import { createFixture, FixtureOptions, plantAt, sameWeather } from '../testing/farming-test-kit';
import { EnvironmentService } from './environment.service';
import { GrowthService } from './growth.service';

describe('EnvironmentService', () => {
  function setup(seasons: SeasonConfigValues = SeasonConfig, options: FixtureOptions = {}) {
    const f = createFixture(options);
    const env = new EnvironmentService({ ...f, seasons });
    const waterAll = spyOn(f.watering, 'waterAll').and.callThrough();
    return { ...f, f, env, waterAll };
  }
  const always = (weather: Weather) => sameWeather({}, weather);
  const msPerGameHour = 3_600_000 / 24;

  describe('automatic watering', () => {
    it('waters the crops after exactly 60 seconds and restarts the countdown', () => {
      const t = setup(always('sunny'));
      plantAt(t.f, 0, 0, 'carrot');
      expect(WATER_INTERVAL_MS).toBe(60_000);
      expect(t.env.wateringCountdown).toBe(60);
      expect(t.env.wateringInterval).toBe(60);

      t.env.advance(59_000);
      expect(t.env.wateringCountdown).toBe(1);
      expect(t.waterAll).not.toHaveBeenCalled();

      t.env.advance(1_000);
      expect(t.waterAll).toHaveBeenCalledTimes(1);
      expect(t.grid.get(0, 0)!.watered).toBeTrue();
      expect(t.env.wateringCountdown).toBe(60);
    });

    it('keeps a steady 60-second rhythm when ticks overshoot', () => {
      const t = setup(always('sunny'));
      for (let i = 0; i < 100; i++) t.env.advance(1_700); // 170 s
      expect(t.waterAll).toHaveBeenCalledTimes(2);
      expect(t.env.wateringCountdown).toBe(10);
    });

    it('waters once after a gap longer than several rounds', () => {
      const t = setup(always('sunny'));
      t.env.advance(185_000);
      expect(t.waterAll).toHaveBeenCalledTimes(1);
      expect(t.env.wateringCountdown).toBe(55);
    });

    it('ignores zero, negative and invalid time', () => {
      const t = setup(always('sunny'));
      [0, -5_000, NaN].forEach((ms) => t.env.advance(ms));
      expect(t.env.wateringCountdown).toBe(60);
    });
  });

  describe('rain', () => {
    (['rainy', 'stormy'] as const).forEach((weather) => {
      it(`${weather}: waters from the first moment and 3 times per automatic interval`, () => {
        const t = setup(always(weather));
        plantAt(t.f, 0, 0, 'carrot');
        expect(t.env.isRaining).toBeTrue();
        t.env.advance(250);
        expect(t.waterAll).toHaveBeenCalledTimes(1);
        expect(t.grid.get(0, 0)!.watered).toBeTrue();
        for (let ms = 250; ms < WATER_INTERVAL_MS - 250; ms += 250) t.env.advance(250);
        expect(t.waterAll).toHaveBeenCalledTimes(3);
      });
    });

    it('snow and dry weather do not water the field', () => {
      (['sunny', 'cloudy', 'snowy'] as const).forEach((weather) => {
        const t = setup(always(weather));
        expect(t.env.isRaining).toBeFalse();
        t.env.advance(WATER_INTERVAL_MS - 1);
        expect(t.waterAll).not.toHaveBeenCalled();
      });
    });

    it('pauses the automatic countdown and resumes it where it stopped', () => {
      const t = setup(always('sunny'));
      const weather = (value: Weather) => ((t.env as unknown as { _weather: Weather })._weather = value);
      t.env.advance(20_000);
      expect(t.env.wateringCountdown).toBe(40);
      weather('rainy');
      t.env.advance(50_000);
      expect(t.env.wateringCountdown).toBe(40);
      t.waterAll.calls.reset();
      weather('cloudy');
      t.env.advance(39_000);
      expect(t.waterAll).not.toHaveBeenCalled();
      t.env.advance(1_000);
      expect(t.waterAll).toHaveBeenCalledTimes(1);
    });

    it('makes the day worth 3 days of growth, even when the rain has stopped, and the next dry day 1 again', () => {
      const t = setup(always('sunny'));
      expect(t.env.growthDays).toBe(1);
      (t.env as unknown as { _weather: Weather })._weather = 'rainy';
      t.env.advance(250);
      (t.env as unknown as { _weather: Weather })._weather = 'sunny';
      t.env.advance(250);
      expect(t.env.growthDays).toBe(3);
      t.growth.endDay();
      expect(t.env.growthDays).toBe(1);
    });

    it('a crop rained on grows 3 days when the day ends', () => {
      const t = setup(always('rainy'));
      const growth = new GrowthService({ ...t.f, weather: t.env });
      plantAt(t.f, 0, 0, 'carrot'); // stages: 1 / 1 / 2 → mature
      t.env.advance(250);
      growth.endDay();
      const crop = t.grid.get(0, 0)!.crop!;
      expect([crop.stageIndex, crop.daysInStage]).toEqual([2, 1]);
    });

    it('wets the soil again at once when a new day also starts with rain', () => {
      const t = setup(always('rainy'));
      plantAt(t.f, 0, 0, 'carrot');
      t.env.advance(250);
      t.growth.endDay();
      expect(t.grid.get(0, 0)!.watered).toBeFalse();
      t.env.advance(250);
      expect(t.grid.get(0, 0)!.watered).toBeTrue();
    });
  });

  describe('time of day', () => {
    it('starts in the morning, turns to night and wraps at midnight without ending the day', () => {
      const t = setup();
      expect(t.env.timeOfDay).toEqual({ hour: 6, minute: 0, isNight: false });
      t.env.advance(msPerGameHour * 12);
      expect(t.env.timeOfDay).toEqual({ hour: 18, minute: 0, isNight: true });
      t.env.advance(msPerGameHour * 7.5);
      expect(t.env.timeOfDay).toEqual({ hour: 1, minute: 30, isNight: true });
      expect(t.calendar.currentDay).toBe(1);
    });

    it('goes back to the morning when the day ends', () => {
      const t = setup();
      t.env.advance(msPerGameHour * 14);
      t.growth.endDay();
      expect(t.env.timeOfDay).toEqual({ hour: 6, minute: 0, isNight: false });
    });
  });

  describe('weather (RXF-011)', () => {
    /** The weather of `days` days in a row. */
    const weathers = (t: ReturnType<typeof setup>, days: number) => Array.from({ length: days }, () => (t.growth.endDay(), t.env.weather));

    it('lasts the whole day and changes only with a new one', () => {
      const t = setup(sameWeather({ rainy: 0.5 }, 'sunny'));
      for (let day = 0; day < 20; day++) {
        const today = t.env.weather;
        for (let i = 0; i < 4; i++) {
          t.env.advance(msPerGameHour * 6);
          expect(t.env.weather).toBe(today);
        }
        t.growth.endDay();
      }
    });

    it('comes as the forecast said, storms included', () => {
      const t = setup(SeasonConfig, { season: 'autumn' });
      let storms = 0;
      for (let day = 0; day < 300; day++) {
        const { forecast, stormComing } = t.env;
        if (stormComing) storms++;
        t.growth.endDay();
        expect(t.env.weather).toBe(forecast);
      }
      expect(storms).toBeGreaterThan(0);
    });

    it('happens as often as the season says', () => {
      const days = 4000;
      const share = (season: 'spring' | 'summer' | 'autumn' | 'winter', weather: Weather) => {
        // One endless season: no transition, no change.
        const t = setup(SeasonConfig, { season, daysPerSeason: days + 10 });
        return weathers(t, days).filter((w) => w === weather).length / days;
      };
      expect(share('spring', 'rainy')).toBeCloseTo(0.4, 1);
      expect(share('summer', 'rainy')).toBeCloseTo(0.1, 1);
      expect(share('autumn', 'rainy')).toBeCloseTo(0.6, 1);
      expect(share('winter', 'snowy')).toBeCloseTo(0.5, 1);
      expect(share('winter', 'rainy')).toBeCloseTo(0.15, 1);
      expect(share('spring', 'snowy') + share('summer', 'stormy') + share('winter', 'stormy')).toBe(0);
    });

    it('a storm ends with autumn, also when it starts on the last day', () => {
      let storms = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const t = setup(SeasonConfig, { season: 'autumn', dayInSeason: 14, seed });
        t.growth.endDay();
        if (t.env.weather !== 'stormy') continue;
        storms++;
        expect(t.env.forecast).not.toBe('stormy');
        t.growth.endDay();
        expect([t.calendar.currentSeason, t.env.weather]).not.toContain('stormy');
      }
      expect(storms).toBeGreaterThan(0);
    });

    it('dev: can be changed by hand, which starts and ends storms', () => {
      const t = setup(always('sunny'));
      t.env.forceWeather('snowy');
      expect(t.env.weather).toBe('snowy');
      t.env.forceWeather('stormy');
      expect(t.env.weatherState.storm).not.toBeNull();
      t.env.forceWeather('rainy');
      expect(t.env.weatherState).toEqual({ weather: 'rainy', storm: null, tomorrow: 'sunny' });
      expect(t.events.map((e) => e.type).filter((type) => type.startsWith('Storm'))).toEqual(['StormStarted', 'StormEnded']);
    });
  });

  describe('growth of a day (RXF-011)', () => {
    it('is the season times the weather', () => {
      const rates = SEASONS.map((season) => setup(SeasonConfig, { season }).env);
      rates.forEach((env) => env.forceWeather('cloudy'));
      expect(rates.map((env) => env.growthDays)).toEqual([1.3, 1, 0.9, 0.4]);
      rates.forEach((env) => {
        env.forceWeather('rainy');
        env.advance(250);
      });
      expect(rates.map((env) => +env.growthDays.toFixed(6))).toEqual([3.9, 3, 2.7, 1.2]);
    });

    it('drops on a scorching day until the field was watered often enough', () => {
      const t = setup(SeasonConfig, { season: 'summer' });
      t.env.forceWeather('sunny');
      expect(t.env.heat).toEqual({ done: 0, needed: 2 });
      expect(t.env.growthDays).toBe(0.6);
      t.env.advance(WATER_INTERVAL_MS);
      expect([t.env.heat!.done, t.env.growthDays]).toEqual([1, 0.6]);
      t.env.advance(WATER_INTERVAL_MS);
      expect([t.env.heat!.done, t.env.growthDays]).toEqual([2, 1]);
      t.env.advance(WATER_INTERVAL_MS * 5);
      expect(t.env.heat!.done).toBe(2);
      t.growth.endDay();
      t.env.forceWeather('sunny');
      expect(t.env.heat!.done).toBe(0);
    });

    it('knows no heat outside summer or on a cloudy day', () => {
      const spring = setup(SeasonConfig, { season: 'spring' }).env;
      spring.forceWeather('sunny');
      const summer = setup(SeasonConfig, { season: 'summer' }).env;
      summer.forceWeather('cloudy');
      expect([spring.heat, summer.heat]).toEqual([null, null]);
    });
  });
});
