import { SeasonLightRenderer } from '@render/layers/season-light-renderer';
import { createLayerKit } from '@render/tests/kits/layers-test-kit';

describe('SeasonLightRenderer', () => {
  const VIEW = { width: 400, height: 300 };

  function setup({ animations = true, haze = true } = {}) {
    const kit = createLayerKit({ animations });
    const world = kit.layer();
    const layer = kit.layer();
    const shadow = jasmine.createSpy('shadow');
    const light = new SeasonLightRenderer(world, layer, kit.ctx, shadow, haze);
    return { ...kit, world, layer, light, shadow, glow: layer.children[0], season: kit.ctx.config.season };
  }

  it('the first light is there at once, the next one fades in', () => {
    const t = setup();
    const { summer, winter } = t.season.looks;
    t.light.setSeason({ from: 'summer', to: 'autumn', t: 0 });
    expect(t.world.tint).toBe(summer.light.tint);
    expect(t.glow.alpha).toBeCloseTo(summer.light.glowAlpha);
    expect(t.shadow).toHaveBeenCalledWith(summer.shadow);

    t.light.setSeason({ from: 'winter', to: 'spring', t: 0 });
    t.tweens.update(t.season.fadeMs / 2);
    expect(t.world.tint).not.toBe(summer.light.tint);
    expect(t.world.tint).not.toBe(winter.light.tint);
    t.tweens.update(t.season.fadeMs);
    expect(t.world.tint).toBe(winter.light.tint);
    expect(t.shadow.calls.mostRecent().args).toEqual([winter.shadow]);
  });

  it('mixes the light of two seasons during a transition', () => {
    const t = setup();
    t.light.setSeason({ from: 'summer', to: 'autumn', t: 0.5 });
    const { summer, autumn } = t.season.looks;
    expect(t.shadow.calls.mostRecent().args[0]).toBeCloseTo((summer.shadow + autumn.shadow) / 2);
  });

  it('hot air only in summer sunshine, and no filter is left when it is gone', () => {
    const t = setup();
    t.light.setSeason({ from: 'summer', to: 'autumn', t: 0 });
    t.light.setWeather('sunny');
    t.tweens.completeAll();
    expect(t.light.hazeActive).toBeTrue();
    expect((t.world.filters as unknown[]).length).toBe(1);
    const waves = t.layer.children[1];
    const y = waves.y;
    t.light.update(1000, VIEW);
    expect(waves.y).toBeLessThan(y);
    expect(t.glow.width).toBeCloseTo(VIEW.width);

    t.light.setWeather('cloudy');
    t.tweens.completeAll();
    expect(t.light.hazeActive).toBeFalse();
    expect((t.world.filters as unknown[]).length).toBe(0);
    expect(t.layer.children.length).toBe(1);
  });

  it('no hot air on touch devices or while animations are off', () => {
    [setup({ haze: false }), setup({ animations: false })].forEach((t) => {
      t.light.setSeason({ from: 'summer', to: 'autumn', t: 0 });
      t.light.setWeather('sunny');
      t.tweens.completeAll();
      expect(t.light.hazeActive).toBeFalse();
      t.light.destroy();
      expect(t.layer.children.length).toBe(0);
    });
  });
});
