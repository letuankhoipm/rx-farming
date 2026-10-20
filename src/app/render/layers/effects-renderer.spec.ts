import { EffectsRenderer } from './effects-renderer';
import { createLayerKit } from './layers-test-kit';

describe('EffectsRenderer', () => {
  function setup(animations = true, maxEffectSprites?: number) {
    const kit = createLayerKit({ animations, renderConfig: maxEffectSprites ? { maxEffectSprites } : undefined });
    const layer = kit.layer();
    return { ...kit, layer, fx: new EffectsRenderer(layer, kit.ctx) };
  }

  it('spawns 3–5 sparkles per harvest and returns them to the pool when done', () => {
    const t = setup();
    t.fx.sparkles(1, 1);
    expect(t.fx.activeCount).toBeGreaterThanOrEqual(t.ctx.config.harvestSparkleMin);
    expect(t.fx.activeCount).toBeLessThanOrEqual(t.ctx.config.harvestSparkleMax);
    t.tweens.update(1000);
    expect(t.fx.activeCount).toBe(0);
    expect(t.layer.children.length).toBe(0);
  });

  it('caps concurrent effect sprites, dropping the oldest', () => {
    const t = setup(true, 6);
    for (let i = 0; i < 10; i++) t.fx.sparkles(i % 5, 0);
    expect(t.fx.activeCount).toBeLessThanOrEqual(6);
    expect(t.layer.children.length).toBe(t.fx.activeCount);
  });

  it('does nothing when animations are disabled', () => {
    const t = setup(false);
    t.fx.sparkles(0, 0);
    expect(t.fx.activeCount).toBe(0);
  });

  it('clear and destroy remove every effect', () => {
    const t = setup();
    t.fx.sparkles(0, 0);
    t.fx.clear();
    expect(t.fx.activeCount).toBe(0);
    t.fx.destroy();
  });
});
