import { Container } from 'pixi.js';
import { SoilSnowRenderer } from '@render/layers/soil-snow-renderer';
import { createLayerKit } from '@render/tests/kits/layers-test-kit';
import { soilSnowKey } from '@render/assets/season-look.func';

describe('SoilSnowRenderer', () => {
  function setup(animations = false) {
    const kit = createLayerKit({ width: 4, height: 4, animations });
    const layer = kit.layer();
    const snow = new SoilSnowRenderer(layer, kit.ctx);
    const till = (x: number, y: number) => (kit.farm.grid.get(x, y)!.state = 'tilled');
    const [base, top] = layer.children as Container[];
    const get = spyOn(kit.textures, 'get').and.callThrough();
    /** Texture keys asked for since the last call. */
    const keys = () => {
      const asked = get.calls.allArgs().map(([key]) => key);
      get.calls.reset();
      return asked;
    };
    return { ...kit, layer, snow, till, base, top, keys, settings: kit.ctx.config.season.soilSnow };
  }

  it('lies on tilled beds only, in the art of its season, cover and the bed outline', () => {
    const t = setup();
    t.till(1, 1);
    t.till(2, 1);
    t.snow.setCover('winter', 0.2, true);

    expect(t.snow.activeSprites).toBe(2);
    expect(t.base.children.length).toBe(2);
    expect(t.top.children.length).toBe(0);
    const keys = t.keys();
    expect(keys.every((key) => /^soil_snow_20_\d+_winter$/.test(key))).toBeTrue();
    expect(new Set(keys).size).toBe(2);
    const { x, y } = t.base.children[0].position;
    expect([x, y]).toEqual([1.5 * t.ctx.config.tileSize, 1.5 * t.ctx.config.tileSize]);
    expect(t.snow.cover).toBe(0.2);
  });

  it('settles slowly as it starts to snow: the deeper snow fades in over what lies there', () => {
    const t = setup(true);
    t.till(1, 1);
    t.snow.setCover('winter', 0.2, true);
    t.keys();
    t.snow.setCover('winter', 0.8);

    expect(t.snow.activeSprites).toBe(2);
    expect(t.top.alpha).toBe(0);
    expect(t.keys()).toEqual([soilSnowKey(0, 0.2, 'winter'), soilSnowKey(0, 0.8, 'winter')]);
    t.tweens.update(t.settings.settleMs / 2);
    expect(t.top.alpha).toBeCloseTo(0.5);
    t.tweens.update(t.settings.settleMs);
    expect(t.snow.activeSprites).toBe(1);
    expect(t.top.children.length).toBe(0);
    expect(t.top.alpha).toBe(1);
    expect(t.snow.cover).toBe(0.8);
  });

  it('melts slowly when it stops: what stays lies below, the rest fades out', () => {
    const t = setup(true);
    t.till(1, 1);
    t.snow.setCover('winter', 0.8, true);
    t.snow.setCover('winter', 0.2);
    t.snow.setCover('winter', 0.2);

    expect(t.top.alpha).toBe(1);
    expect(t.snow.activeSprites).toBe(2);
    t.tweens.update(t.settings.meltMs);
    expect(t.snow.activeSprites).toBe(1);

    t.snow.setCover('spring', 0);
    expect(t.base.children.length).toBe(0);
    expect(t.top.children.length).toBe(1);
    t.tweens.update(t.settings.meltMs);
    expect(t.snow.activeSprites).toBe(0);
  });

  it('a change during a fade first finishes the fade', () => {
    const t = setup(true);
    t.till(1, 1);
    t.snow.setCover('winter', 0.2, true);
    t.snow.setCover('winter', 0.8);
    t.tweens.update(t.settings.settleMs / 4);
    t.keys();
    t.snow.setCover('winter', 0);
    expect(t.top.alpha).toBe(1);
    expect(t.base.children.length).toBe(0);
    expect(new Set(t.keys())).toEqual(new Set([soilSnowKey(0, 0.8, 'winter')]));
    t.tweens.update(t.settings.meltMs);
    expect(t.snow.activeSprites).toBe(0);
  });

  it('changes at once while animations are off', () => {
    const t = setup(false);
    t.till(1, 1);
    t.snow.setCover('winter', 0.8);
    expect(t.snow.activeSprites).toBe(1);
    expect(t.top.children.length).toBe(0);
  });

  it('follows the beds: a tilled plot gets snow, a cleared one loses it, neighbours change outline', () => {
    const t = setup();
    t.snow.setCover('winter', 0.8, true);
    expect(t.snow.activeSprites).toBe(0);
    t.till(1, 1);
    t.snow.reconcileWithNeighbours(1, 1);
    t.till(2, 1);
    t.snow.reconcileWithNeighbours(2, 1);
    expect(t.snow.activeSprites).toBe(2);
    // The bed on the left now runs on to the east.
    expect(t.keys()).toContain(soilSnowKey(2, 0.8, 'winter'));

    t.farm.grid.get(2, 1)!.state = 'untilled';
    t.snow.reconcileWithNeighbours(2, 1);
    expect(t.snow.activeSprites).toBe(1);
    t.snow.clear();
    expect(t.base.children.length).toBe(0);
    t.snow.destroy();
  });
});
