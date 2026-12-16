import { createLayerKit } from '@render/tests/kits/layers-test-kit';
import { WindRenderer } from '@render/layers/wind-renderer';

describe('WindRenderer', () => {
  const VIEW = { width: 800, height: 600 };
  function setup(animations = true) {
    const kit = createLayerKit({ animations });
    const layer = kit.layer();
    const gust = { strength: 1, wind: kit.ctx.config.weather.wind.stormy! };
    return { ...kit, layer, gust, renderer: new WindRenderer(layer, kit.ctx) };
  }

  it('shows streaks and leaves while the wind blows and none in calm weather', () => {
    const t = setup();
    t.renderer.update(50, VIEW);
    expect(t.renderer.flyerCount).toBe(0);
    t.renderer.update(50, VIEW, t.gust);
    expect(t.renderer.flyerCount).toBe(Math.round(48 * t.gust.wind.streakDensity) + Math.round(48 * t.gust.wind.leafDensity));
    expect(t.layer.children.length).toBe(t.renderer.flyerCount);
    t.renderer.update(50, VIEW);
    expect(t.layer.children.length).toBe(0);
  });

  it('blows them to the left and brings them back upwind', () => {
    const t = setup();
    t.renderer.update(0, VIEW, t.gust);
    const xs = () => t.layer.children.map((child) => child.x);
    let wrapped = false;
    for (let i = 0; i < 200; i++) {
      const before = xs();
      t.renderer.update(50, VIEW, t.gust);
      xs().forEach((x, j) => {
        if (x > before[j]) {
          wrapped = true;
          expect(x).toBeGreaterThan(VIEW.width);
        }
      });
    }
    expect(wrapped).toBeTrue();
  });

  it('follows the size of the view, and shows nothing with animations off', () => {
    const t = setup();
    t.renderer.update(50, { width: 1600, height: 1200 }, t.gust);
    const large = t.renderer.flyerCount;
    t.renderer.update(50, VIEW, t.gust);
    expect(t.renderer.flyerCount).toBeLessThan(large);
    t.renderer.destroy();
    expect(t.layer.children.length).toBe(0);

    const still = setup(false);
    still.renderer.update(50, VIEW, still.gust);
    expect(still.renderer.flyerCount).toBe(0);
  });
});
