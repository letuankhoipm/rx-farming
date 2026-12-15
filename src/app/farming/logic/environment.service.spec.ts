import { EnvironmentConfig, EnvironmentConfigValues, WATER_INTERVAL_MS } from '../config/environment.config';
import { Season, Weather } from '../model/types';
import { createFixture, plantAt } from '../testing/farming-test-kit';
import { EnvironmentService } from './environment.service';
import { GrowthService } from './growth.service';

describe('EnvironmentService', () => {
  function setup(config: Partial<EnvironmentConfigValues> = {}, season?: Season) {
    const f = createFixture({ season });
    const env = new EnvironmentService({ ...f, config: { ...EnvironmentConfig, ...config } });
    const waterAll = spyOn(f.watering, 'waterAll').and.callThrough();
    return { ...f, f, env, waterAll };
  }
  const always = (weather: Weather) => {
    const only = { [weather]: 1 };
    return { weatherBySeason: { spring: only, summer: only, autumn: only, winter: only } };
  };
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
      const t = setup({ ...always('sunny'), weatherChangeMinutes: Number.POSITIVE_INFINITY });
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
      const t = setup({ ...always('sunny'), weatherChangeMinutes: Number.POSITIVE_INFINITY });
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

  describe('weather', () => {
    it('only picks weathers that the season allows', () => {
      const t = setup({}, 'winter');
      const seen = new Set<Weather>();
      for (let i = 0; i < 100; i++) {
        seen.add(t.env.weather);
        t.env.advance(msPerGameHour * 6);
      }
      expect([...seen].sort()).toEqual(['cloudy', 'snowy', 'sunny']);
    });

    it('rolls every weatherChangeMinutes and on a new day', () => {
      const t = setup();
      const roll = spyOn(t.rng, 'int').and.callThrough();
      t.env.advance(msPerGameHour * 5.9);
      expect(roll).not.toHaveBeenCalled();
      t.env.advance(msPerGameHour * 0.2);
      expect(roll).toHaveBeenCalledTimes(1);
      t.growth.endDay();
      expect(roll).toHaveBeenCalledTimes(2);
    });
  });
});
