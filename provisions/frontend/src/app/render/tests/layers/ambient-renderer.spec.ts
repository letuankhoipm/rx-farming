import { AmbientRenderer } from '@render/layers/ambient-renderer';
import { createLayerKit } from '@render/tests/kits/layers-test-kit';

describe('AmbientRenderer', () => {
  const VIEW = { width: 1000, height: 600 };

  function setup({ animations = true, share = 1 } = {}) {
    const kit = createLayerKit({ animations });
    const layer = kit.layer();
    const get = spyOn(kit.textures, 'get').and.callThrough();
    const air = new AmbientRenderer(layer, kit.ctx, share);
    const run = (ms: number) => {
      for (let t = 0; t < ms; t += 100) air.update(100, VIEW);
    };
    const kinds = () => new Set(get.calls.allArgs().map(([key]) => String(key).replace(/_\d+$/, '')));
    const wanted = (density: number) => Math.round((VIEW.width * VIEW.height * density) / 10_000);
    return { ...kit, layer, air, get, run, kinds, wanted, looks: kit.ctx.config.season.looks };
  }

  it('every season has its own: petals, glints, leaves, breath', () => {
    const expected = { spring: 'fx_petal', summer: 'fx_mote', autumn: 'fx_leaf', winter: 'fx_breath' } as const;
    (Object.keys(expected) as (keyof typeof expected)[]).forEach((season) => {
      const kit = createLayerKit({ animations: true });
      const get = spyOn(kit.textures, 'get').and.callThrough();
      const air = new AmbientRenderer(kit.layer(), kit.ctx);
      air.setSeason({ from: season, to: 'spring', t: 0 });
      air.update(16, VIEW);
      expect(air.count).withContext(season).toBeGreaterThan(0);
      expect(get.calls.allArgs().every(([key]) => String(key).startsWith(expected[season]))).withContext(season).toBeTrue();
    });
  });

  it('mixes both seasons during a transition, and only the new one is left afterwards', () => {
    const t = setup();
    t.air.setSeason({ from: 'spring', to: 'autumn', t: 0.5 });
    t.run(20_000);
    expect(t.kinds()).toEqual(new Set(['fx_petal', 'fx_leaf']));
    t.air.setSeason({ from: 'autumn', to: 'winter', t: 0 });
    t.run(t.looks.spring.ambient.lifeMs);
    t.get.calls.reset();
    t.run(t.looks.autumn.ambient.lifeMs);
    expect(t.kinds()).toEqual(new Set(['fx_leaf']));
    expect(t.air.count).toBe(t.wanted(t.looks.autumn.ambient.density));
  });

  it('wet weather clears the air, each one at the end of its life', () => {
    const t = setup();
    t.run(500);
    const before = t.air.count;
    t.air.setWeather('rainy');
    t.air.update(16, VIEW);
    expect(t.air.count).toBeGreaterThan(before / 2);
    t.run(t.looks.spring.ambient.lifeMs);
    expect(t.air.count).toBe(0);
    expect(t.layer.children.length).toBe(0);
    t.air.setWeather('sunny');
    t.run(100);
    expect(t.air.count).toBe(before);
  });

  it('draws only its share, and nothing at all while animations are off', () => {
    const half = setup({ share: 0.5 });
    half.run(100);
    expect(half.air.count).toBe(Math.round((VIEW.width * VIEW.height * half.looks.spring.ambient.density * 0.5) / 10_000));
    half.air.destroy();
    expect(half.layer.children.length).toBe(0);

    const still = setup({ animations: false });
    still.run(1000);
    expect(still.air.count).toBe(0);
  });
});
