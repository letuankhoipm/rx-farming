import { createRenderConfig } from '@render/config/render.config';
import { swayAngles, Wind } from '@render/core/wind';

describe('Wind', () => {
  const config = createRenderConfig();
  const storm = config.weather.wind.stormy!;
  const run = (wind: Wind, ms: number) => {
    for (let t = 0; t < ms; t += 50) wind.update(50);
  };

  it('is calm until a windy weather comes, then rises and settles gradually', () => {
    const wind = new Wind(config);
    run(wind, 1000);
    expect(wind.gust).toBeUndefined();
    expect(wind.timeMs).toBe(1000);

    wind.setWeather('stormy');
    run(wind, config.weather.windFadeMs / 2);
    expect(wind.gust!.strength).toBeCloseTo(0.5);
    run(wind, config.weather.windFadeMs);
    expect(wind.gust).toEqual({ strength: 1, wind: storm });

    wind.setWeather('sunny');
    run(wind, config.weather.windFadeMs / 2);
    expect(wind.gust!.strength).toBeCloseTo(0.5);
    run(wind, config.weather.windFadeMs);
    expect(wind.gust).toBeUndefined();
  });

  it('runs its clock faster in a storm without ever jumping', () => {
    const wind = new Wind(config);
    wind.setWeather('stormy');
    let previous = wind.timeMs;
    for (let t = 0; t < 4000; t += 50) {
      wind.update(50);
      expect(wind.timeMs - previous).toBeGreaterThanOrEqual(50);
      expect(wind.timeMs - previous).toBeLessThanOrEqual(50 * storm.swaySpeed + 1e-6);
      previous = wind.timeMs;
    }
    const before = wind.timeMs;
    wind.update(50);
    expect(wind.timeMs - before).toBeCloseTo(50 * storm.swaySpeed);
  });

  it('makes plants sway wider by the storm factor and lean one way', () => {
    const peak = (idle: number, gust?: Parameters<typeof swayAngles>[4]) => {
      const angles = Array.from({ length: 300 }, (_, i) => swayAngles(i * 100, 1, idle, config, gust));
      return { sway: Math.max(...angles.map((a) => a.sway)), leans: angles.map((a) => a.lean) };
    };
    const calm = peak(1);
    const full = peak(1, { strength: 1, wind: storm });
    expect(full.sway / calm.sway).toBeCloseTo(storm.swayScale, 1);
    expect(calm.leans.every((lean) => lean === 0)).toBeTrue();
    expect(full.leans.every((lean) => lean < 0)).toBeTrue();
    // A plant that stands still in calm weather moves as much as the others in the storm.
    expect(peak(0).sway).toBe(0);
    expect(peak(0, { strength: 1, wind: storm }).sway).toBeCloseTo(full.sway);
  });

  it('a season breeze blows on days without a wind of their own, and gives way to a storm only after it has settled', () => {
    const breeze = config.season.looks.autumn.breeze!;
    const wind = new Wind(config);
    wind.setBreeze(breeze);
    run(wind, config.weather.windFadeMs * 2);
    expect(wind.gust).toEqual({ strength: 1, wind: breeze });

    wind.setWeather('stormy');
    run(wind, config.weather.windFadeMs / 2);
    expect(wind.gust!.wind).toBe(breeze);
    run(wind, config.weather.windFadeMs * 3);
    expect(wind.gust).toEqual({ strength: 1, wind: storm });

    wind.setWeather('sunny');
    wind.setBreeze(undefined);
    run(wind, config.weather.windFadeMs * 2);
    expect(wind.gust).toBeUndefined();
  });
});
