import { createLayerKit } from '@render/tests/kits/layers-test-kit';
import { LightningRenderer } from '@render/layers/lightning-renderer';

describe('LightningRenderer', () => {
  const VIEW = { width: 800, height: 600 };
  function setup(animations = true) {
    const kit = createLayerKit({ animations });
    const layer = kit.layer();
    const strikes: { at: number; power: number; thunderDelayMs: number }[] = [];
    let now = 0;
    const lightning = new LightningRenderer(layer, kit.ctx, (strike) => strikes.push({ at: now, ...strike }));
    let shownMs = 0;
    const run = (ms: number) => {
      for (let t = 0; t < ms; t += 20) {
        now += 20;
        lightning.update(20, VIEW);
        if (layer.visible) shownMs += 20;
      }
    };
    return { ...kit, layer, lightning, strikes, run, shown: () => shownMs, look: kit.ctx.config.weather.lightning.stormy! };
  }

  it('strikes only in a storm', () => {
    const t = setup();
    t.lightning.setWeather('rainy');
    t.run(60_000);
    expect(t.strikes).toEqual([]);
    t.lightning.setWeather('stormy');
    t.run(60_000);
    const count = t.strikes.length;
    expect(count).toBeGreaterThan(3);
    t.lightning.setWeather('sunny');
    t.run(60_000);
    expect(t.strikes.length).toBe(count);
    expect(t.layer.visible).toBeFalse();
  });

  it('keeps the pause between strikes, flashes briefly, and announces thunder that is later the farther it is', () => {
    const t = setup();
    t.lightning.setWeather('stormy');
    t.lightning.setWeather('stormy');
    t.run(200_000);
    const { gapMs, thunderDelayMs, flashMs } = t.look;
    t.strikes.slice(1).forEach(({ at }, i) => {
      expect(at - t.strikes[i].at).toBeGreaterThanOrEqual(gapMs.min);
      expect(at - t.strikes[i].at).toBeLessThanOrEqual(gapMs.max + 20);
    });
    t.strikes.forEach((strike) => {
      expect(strike.power).toBeGreaterThan(0);
      expect(strike.power).toBeLessThanOrEqual(1);
      expect(strike.thunderDelayMs).toBeGreaterThanOrEqual(thunderDelayMs.min);
      expect(strike.thunderDelayMs).toBeLessThanOrEqual(thunderDelayMs.max);
    });
    const byPower = [...t.strikes].sort((a, b) => a.power - b.power);
    expect(byPower[0].thunderDelayMs).toBeGreaterThan(byPower[byPower.length - 1].thunderDelayMs);
    expect(t.shown()).toBeGreaterThan(0);
    expect(t.shown()).toBeLessThanOrEqual(t.strikes.length * flashMs);
  });

  it('never flashes with animations off, but still announces the strikes', () => {
    const t = setup(false);
    t.lightning.setWeather('stormy');
    t.run(60_000);
    expect(t.strikes.length).toBeGreaterThan(3);
    expect(t.shown()).toBe(0);
    t.lightning.destroy();
    expect(t.layer.children.length).toBe(0);
  });
});
