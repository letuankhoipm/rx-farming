import { Texture } from 'pixi.js';
import { FruitSprite } from '@render/trees/fruit-sprite';
import { createTreeKit } from '@render/tests/kits/trees-test-kit';

describe('FruitSprite', () => {
  function setup(animations = true) {
    const kit = createTreeKit({ animations });
    const fruit = new FruitSprite(kit.tweens, kit.textures, kit.ctx.config);
    fruit.configure('apple', 'ripe');
    return { ...kit, fruit };
  }

  it('swaps the texture key when the ripeness changes', () => {
    const t = setup();
    const get = spyOn(t.textures, 'get').and.callThrough();
    t.fruit.setRipeness('unripe');
    t.fruit.setRipeness('ripening');
    expect(get.calls.allArgs().map(([key]) => key)).toEqual(['fruit_apple_unripe', 'fruit_apple_ripening']);
    expect(t.fruit.ripeness).toBe('ripening');
  });

  it('uses an atlas frame for the fruit with no code change', () => {
    const t = setup();
    t.textures.registerAtlas('fruit_apple_ripe', Texture.EMPTY);
    t.fruit.setRipeness('ripe');
    expect(t.fruit.texture).toBe(Texture.EMPTY);
  });

  it('pops in from scale 0, overshoots, and settles at exactly 1', () => {
    const t = setup();
    t.fruit.scale.set(0);
    void t.fruit.playPopIn();
    expect(t.fruit.scale.x).toBe(0);
    t.tweens.update(t.ctx.config.tree.applePopMs * 0.6);
    expect(t.fruit.scale.x).toBeCloseTo(t.ctx.config.tree.applePopOvershoot, 1);
    t.tweens.update(t.ctx.config.tree.applePopMs);
    expect(t.fruit.scale.x).toBe(1);
  });

  it('pick lifts and fades out, then resolves', async () => {
    const t = setup();
    t.fruit.y = 10;
    let resolved = false;
    const done = t.fruit.playPick().then(() => (resolved = true));
    t.tweens.update(1000);
    await done;
    expect(resolved).toBeTrue();
    expect(t.fruit.alpha).toBe(0);
    expect(t.fruit.y).toBe(10 - t.ctx.config.tree.applePickLiftPx);
  });

  it('fall drops to the ground and fades out', () => {
    const t = setup();
    t.fruit.y = -20;
    let done = false;
    void t.fruit.playFall(0, 0, () => (done = true));
    t.tweens.update(1000);
    expect(done).toBeTrue();
    expect(t.fruit.y).toBe(0);
    expect(t.fruit.alpha).toBe(0);
  });

  it('applies the final state at once when animations are off', async () => {
    const t = setup(false);
    t.fruit.scale.set(0);
    await t.fruit.playPopIn(500);
    expect(t.fruit.scale.x).toBe(1);
    await t.fruit.playPick();
    expect(t.fruit.alpha).toBe(0);
  });

  it('staggers with the tween delay instead of timers', () => {
    const t = setup();
    t.fruit.scale.set(0);
    void t.fruit.playPopIn(100);
    t.tweens.update(50);
    expect(t.fruit.scale.x).toBe(0);
    t.tweens.update(1000);
    expect(t.fruit.scale.x).toBe(1);
  });

  it('uses one tween key per apple, so no per-apple tickers pile up', () => {
    const t = setup();
    void t.fruit.playPopIn();
    void t.fruit.playPopIn();
    expect(t.tweens.activeCount).toBe(1);
  });

  it('resetState drops the animation and settles a pending promise', async () => {
    const t = setup();
    const pending = t.fruit.playPick();
    t.fruit.resetState();
    await pending;
    expect(t.tweens.activeCount).toBe(0);
    expect([t.fruit.alpha, t.fruit.scale.x, t.fruit.rotation]).toEqual([1, 1, 0]);
  });

  it('sways within the configured angle only while enabled', () => {
    const t = setup();
    t.fruit.applySway(500);
    expect(t.fruit.rotation).toBe(0);
    t.fruit.swayPhase = 1;
    t.fruit.idleSway(true);
    t.fruit.applySway(500);
    const limit = (t.ctx.config.tree.idleSwayDegrees * Math.PI) / 180;
    expect(Math.abs(t.fruit.rotation)).toBeLessThanOrEqual(limit);
    expect(t.fruit.rotation).not.toBe(0);
    t.fruit.idleSway(false);
    expect(t.fruit.rotation).toBe(0);
  });

  it('picks the texture drawn already leaning by the slot tilt, never rotating, and drops the tilt on reset', () => {
    const t = setup();
    const get = spyOn(t.textures, 'get').and.callThrough();
    t.fruit.configure('banana', 'ripe', 35);
    t.fruit.setRipeness('unripe');
    expect(get.calls.allArgs().map(([key]) => key)).toEqual(['fruit_banana_ripe_t35', 'fruit_banana_unripe_t35']);
    expect(t.fruit.rotation).toBe(0);
    t.fruit.resetState();
    get.calls.reset();
    t.fruit.configure('banana', 'ripe');
    expect(get.calls.mostRecent().args[0]).toBe('fruit_banana_ripe');
  });
});
