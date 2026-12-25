import { blendLooks, css, mixRgb, SEA_LOOKS, SEA_WAVE_SCALE, SEA_WEATHER_FADE_MS, SeaWeatherMix } from './sea-weather-look';

const brightness = (rgb: readonly number[]) => rgb[0] + rgb[1] + rgb[2];

describe('sea weather look', () => {
  it('makes the waves 100%, 130% and 160% of a clear day', () => {
    expect(SEA_WAVE_SCALE).toEqual({ clear: 1, rain: 1.3, storm: 1.6 });
    expect(SEA_LOOKS.clear.waves).toBe(1);
    expect(SEA_LOOKS.rain.waves).toBe(1.3);
    expect(SEA_LOOKS.storm.waves).toBe(1.6);
  });

  it('keeps the three weathers clearly apart: calm and sunny, rain with some thunder, a dark storm', () => {
    const { clear, rain, storm } = SEA_LOOKS;
    expect(clear.rain).toBe(0);
    expect(clear.strikes).toBe(0);
    expect(clear.sun).toBe(1);
    expect(clear.chop).toBe(0);
    expect(rain.rain).toBeGreaterThan(0);
    expect(rain.ripples).toBeGreaterThan(0);
    expect(rain.strikes).toBeGreaterThan(0);
    expect(storm.rain).toBeGreaterThan(rain.rain * 2);
    expect(storm.strikes).toBeGreaterThan(rain.strikes * 3);
    expect(storm.spray).toBeGreaterThan(0);
    expect(rain.spray).toBe(0);
    expect(storm.rainSlant).toBeGreaterThan(rain.rainSlant);
    expect(brightness(clear.skyTop)).toBeGreaterThan(brightness(rain.skyTop));
    expect(brightness(rain.skyTop)).toBeGreaterThan(brightness(storm.skyTop));
    expect(storm.whitecap).toBeLessThan(rain.whitecap);
    expect(rain.whitecap).toBeLessThan(1);
    expect(clear.whitecap).toBeGreaterThan(1);
  });

  it('dims the light, strengthens the current and muddies the water underwater as the weather worsens', () => {
    const { clear, rain, storm } = SEA_LOOKS;
    expect(clear.uwLight).toBeGreaterThan(rain.uwLight);
    expect(rain.uwLight).toBeGreaterThan(storm.uwLight);
    expect(rain.uwCurrent).toBeGreaterThan(clear.uwCurrent);
    expect(storm.uwCurrent).toBeGreaterThan(rain.uwCurrent);
    expect(storm.uwMurk).toBeGreaterThan(rain.uwMurk);
    expect(storm.uwDrift).toBeGreaterThan(rain.uwDrift);
    expect(storm.uwSway).toBeGreaterThan(rain.uwSway);
  });

  it('blends two looks field by field', () => {
    const half = blendLooks({ clear: 0.5, rain: 0, storm: 0.5 });
    expect(half.waves).toBeCloseTo(1.3, 6);
    expect(half.skyTop[0]).toBeCloseTo((SEA_LOOKS.clear.skyTop[0] + SEA_LOOKS.storm.skyTop[0]) / 2, 6);
  });

  it('cross-fades a change of weather over a few seconds, never at once', () => {
    const mix = new SeaWeatherMix('clear');
    mix.set('storm', 1000);
    expect(mix.look(1000).waves).toBeCloseTo(1, 6);
    let last = 1;
    for (let t = 1000; t <= 1000 + SEA_WEATHER_FADE_MS; t += 100) {
      const waves = mix.look(t).waves;
      expect(waves).toBeGreaterThanOrEqual(last - 1e-9);
      // No step bigger than a small share of the change in a tenth of a second.
      expect(waves - last).toBeLessThan(0.05);
      last = waves;
    }
    expect(mix.look(1000 + SEA_WEATHER_FADE_MS).waves).toBeCloseTo(1.6, 6);
    expect(mix.settled(1000 + SEA_WEATHER_FADE_MS)).toBeTrue();
    expect(mix.settled(1000 + SEA_WEATHER_FADE_MS / 2)).toBeFalse();
    expect(SEA_WEATHER_FADE_MS).toBeGreaterThanOrEqual(2000);
  });

  it('turns from where it is when the weather changes again half way', () => {
    const mix = new SeaWeatherMix('clear');
    mix.set('storm', 0);
    const before = mix.weights(SEA_WEATHER_FADE_MS / 2);
    mix.set('rain', SEA_WEATHER_FADE_MS / 2);
    expect(mix.weights(SEA_WEATHER_FADE_MS / 2)).toEqual(before);
    const after = mix.weights(SEA_WEATHER_FADE_MS * 2);
    expect(after.rain).toBeCloseTo(1, 6);
    const w = mix.weights(SEA_WEATHER_FADE_MS);
    expect(w.clear + w.rain + w.storm).toBeCloseTo(1, 6);
  });

  it('shows a weather at once when told to snap, and ignores a change to the weather it already shows', () => {
    const mix = new SeaWeatherMix('clear');
    mix.snap('rain');
    expect(mix.target).toBe('rain');
    expect(mix.look(0).waves).toBeCloseTo(1.3, 6);
    mix.set('rain', 50);
    expect(mix.settled(50)).toBeTrue();
  });

  it('writes colours for the canvas', () => {
    expect(css([10.4, 300, -5])).toBe('rgb(10, 255, 0)');
    expect(css([1, 2, 3], 0.5)).toBe('rgba(1, 2, 3, 0.500)');
    expect(mixRgb([0, 0, 0], [100, 200, 50], 0.5)).toEqual([50, 100, 25]);
  });
});
