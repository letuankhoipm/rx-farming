import { createLayerKit } from '@render/tests/kits/layers-test-kit';
import { WeatherRenderer } from '@render/layers/weather-renderer';

describe('WeatherRenderer', () => {
  const VIEW = { width: 800, height: 600 };
  function setup(animations = true) {
    const kit = createLayerKit({ animations });
    const layer = kit.layer();
    const weather = new WeatherRenderer(layer, kit.ctx);
    const run = (ms: number) => {
      for (let t = 0; t < ms; t += 50) weather.update(50, VIEW);
    };
    return { ...kit, layer, weather, run };
  }

  it('shows nothing in dry weather', () => {
    const t = setup();
    (['sunny', 'cloudy'] as const).forEach((dry) => {
      t.weather.setWeather(dry);
      t.run(3000);
      expect(t.weather.particleCount).toBe(0);
      expect(t.layer.visible).toBeFalse();
    });
  });

  it('gives every wet weather its own look: a storm is denser, darker and more slanted than rain', () => {
    const { rainy, stormy, snowy } = setup().ctx.config.weather.precipitation;
    expect(stormy!.density).toBeGreaterThan(rainy!.density);
    expect(stormy!.tintAlpha).toBeGreaterThan(rainy!.tintAlpha);
    expect(stormy!.slant).toBeGreaterThan(rainy!.slant);
    expect(new Set([rainy!.kind, stormy!.kind, snowy!.kind]).size).toBe(3);
  });

  it('fades the old weather out before the next one starts, and clears up again', () => {
    const t = setup();
    t.weather.setWeather('rainy');
    t.run(3000);
    const rain = t.weather.particleCount;
    expect(rain).toBeGreaterThan(0);
    expect(t.layer.alpha).toBe(1);

    t.weather.setWeather('stormy');
    t.weather.update(50, VIEW);
    expect(t.layer.alpha).toBeLessThan(1);
    expect(t.weather.particleCount).toBe(rain);
    t.run(3000);
    expect(t.weather.particleCount).toBeGreaterThan(rain);

    t.weather.setWeather('sunny');
    t.run(3000);
    expect(t.weather.particleCount).toBe(0);
    expect(t.layer.visible).toBeFalse();
  });

  it('drops fall, splash and start over', () => {
    const t = setup();
    const get = spyOn(t.textures, 'get').and.callThrough();
    t.weather.setWeather('rainy');
    t.run(3000);
    const keys = new Set(get.calls.allArgs().map(([key]) => key));
    expect([...keys].sort()).toEqual(['fx_rain', 'fx_splash']);
  });

  it('caps the particles on a huge view', () => {
    const t = setup();
    t.weather.setWeather('stormy');
    for (let i = 0; i < 20; i++) t.weather.update(100, { width: 8000, height: 5000 });
    expect(t.weather.particleCount).toBe(t.ctx.config.weather.maxParticles);
  });

  it('keeps only the sky tint when animations are off, and destroys its sprites', () => {
    const t = setup(false);
    t.weather.setWeather('rainy');
    t.run(3000);
    expect(t.weather.particleCount).toBe(0);
    expect(t.layer.visible).toBeTrue();
    t.weather.destroy();
    expect(t.layer.children.length).toBe(0);
  });

  it('rain is a drizzle in spring and heavy in autumn', () => {
    const drops = (season: 'spring' | 'summer' | 'autumn') => {
      const t = setup();
      t.weather.setSeason(season);
      t.weather.setWeather('rainy');
      t.run(3000);
      return t.weather.particleCount;
    };
    expect(drops('spring')).toBeLessThan(drops('summer'));
    expect(drops('autumn')).toBeGreaterThan(drops('summer'));
  });

  it('draws fewer particles when it is told to save', () => {
    const kit = createLayerKit({ animations: true });
    const weather = new WeatherRenderer(kit.layer(), kit.ctx, 0.5);
    weather.setWeather('stormy');
    for (let i = 0; i < 60; i++) weather.update(50, VIEW);
    const { density } = kit.ctx.config.weather.precipitation.stormy!;
    expect(weather.particleCount).toBe(Math.round((VIEW.width * VIEW.height * density * 0.5) / 10_000));
  });
});
