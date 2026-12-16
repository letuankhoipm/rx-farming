import { plantAt } from '@farming/testing/farming-test-kit';
import { FloodRenderer } from './flood-renderer';
import { createLayerKit } from './layers-test-kit';

describe('FloodRenderer', () => {
  function setup(animations = false) {
    const kit = createLayerKit({ width: 4, height: 4, level: 10, animations });
    const layer = kit.layer();
    const flood = new FloodRenderer(layer, kit.ctx);
    const plant = (x: number, y: number, cropId = 'rice_plant') => {
      plantAt(kit.farm, x, y, cropId);
      flood.reconcile(x, y);
    };
    return { ...kit, layer, flood, plant, settings: kit.ctx.config.flood };
  }

  it('floods the plots of crops with visual.flooded only', () => {
    const t = setup();
    t.plant(1, 1);
    t.plant(2, 1, 'banana_tree');
    t.flood.syncAll();

    expect(t.flood.activePools).toBe(1);
    expect(t.layer.children.length).toBe(1);
    const { x, y } = t.layer.children[0].position;
    expect([x, y]).toEqual([1.5 * t.ctx.config.tileSize, 1.5 * t.ctx.config.tileSize]);
    expect(t.layer.children[0].alpha).toBeCloseTo(t.settings.alpha);
  });

  it('spreads the water over a newly planted plot', () => {
    const t = setup(true);
    t.plant(1, 1);
    const pool = t.layer.children[0];
    expect(pool.alpha).toBe(0);
    expect(pool.scale.x).toBeCloseTo(t.settings.startScale);

    t.tweens.update(t.settings.fillMs);
    expect(pool.alpha).toBeCloseTo(t.settings.alpha);
    expect(pool.scale.x).toBeCloseTo(1);
  });

  it('recedes from the growing level to a puddle once the rice can be harvested', () => {
    const t = setup(true);
    const { growing, ripe } = t.settings.cover;
    t.plant(1, 1);
    t.tweens.update(t.settings.fillMs);
    const get = spyOn(t.textures, 'get').and.callThrough();
    const pool = t.layer.children[0];
    const crop = t.farm.grid.get(1, 1)!.crop!;
    const last = t.farm.registry.get('rice_plant')!.stages.length - 1;

    crop.stageIndex = last - 1;
    t.flood.reconcile(1, 1);
    expect(t.tweens.activeCount).toBe(0);

    crop.stageIndex = last;
    t.flood.reconcile(1, 1);
    t.tweens.update(t.settings.fillMs * 0.99);
    expect(pool.scale.x).toBeCloseTo(Math.sqrt(ripe / growing), 2);
    expect(pool.alpha).toBeCloseTo(t.settings.alpha);
    expect(get).not.toHaveBeenCalled();
    t.tweens.update(t.settings.fillMs);
    expect(pool.scale.x).toBeCloseTo(1);
    expect(get.calls.mostRecent().args[0]).toMatch(/^water_flood_ripe_\d+$/);
    expect(t.flood.activePools).toBe(1);
  });

  it('drains the plot when the crop withers or is gone, then frees the sprite', () => {
    const t = setup(true);
    t.plant(1, 1);
    t.plant(2, 2);
    t.tweens.update(t.settings.fillMs);
    t.farm.grid.get(1, 1)!.crop!.withered = true;
    const gone = t.farm.grid.get(2, 2)!;
    gone.crop = null;
    gone.state = 'tilled';
    t.flood.syncAll();

    t.tweens.update(t.settings.fillMs / 2);
    expect(t.flood.activePools).toBe(2);
    expect(t.layer.children[0].alpha).toBeLessThan(t.settings.alpha);
    expect(t.layer.children[0].alpha).toBeGreaterThan(0);
    t.tweens.update(t.settings.fillMs);
    expect(t.flood.activePools).toBe(0);
    expect(t.layer.children.length).toBe(0);
  });

  it('fills up again from where it was when the plot is replanted while draining', () => {
    const t = setup(true);
    t.plant(1, 1);
    t.tweens.update(t.settings.fillMs);
    const crop = t.farm.grid.get(1, 1)!.crop!;
    crop.withered = true;
    t.flood.reconcile(1, 1);
    t.tweens.update(t.settings.fillMs / 2);
    const halfway = t.layer.children[0].alpha;
    crop.withered = false;
    t.flood.reconcile(1, 1);

    expect(halfway).toBeLessThan(t.settings.alpha);
    expect(t.layer.children[0].alpha).toBeCloseTo(halfway);
    t.tweens.update(t.settings.fillMs);
    expect(t.flood.activePools).toBe(1);
    expect(t.layer.children[0].alpha).toBeCloseTo(t.settings.alpha);
  });

  it('loops through every ripple frame, and stands still while animations are off', () => {
    const frames = (animations: boolean) => {
      const t = setup(animations);
      t.plant(1, 1);
      const get = spyOn(t.textures, 'get').and.callThrough();
      for (let i = 1; i <= t.settings.frames; i++) t.flood.update(i * t.settings.frameMs);
      return { keys: new Set(get.calls.allArgs().map(([key]) => key)), frames: t.settings.frames };
    };
    const moving = frames(true);

    expect(moving.keys.size).toBe(moving.frames);
    expect([...moving.keys].every((key) => /^water_flood_growing_\d+$/.test(key))).toBeTrue();
    expect(frames(false).keys.size).toBe(0);
  });

  it('clear and destroy release everything', () => {
    const t = setup(true);
    t.plant(0, 0);
    t.flood.clear();
    expect(t.layer.children.length).toBe(0);
    expect(t.tweens.activeCount).toBe(0);
    t.flood.destroy();
  });

  it('puts all soil under water in a storm, also plots tilled during it, and lets it drain afterwards', () => {
    const t = setup(true);
    t.plant(1, 1);
    t.plant(2, 1, 'carrot');
    t.farm.planting.till(3, 1);
    t.farm.grid.get(2, 1)!.crop!.withered = true;
    t.tweens.completeAll();
    const get = spyOn(t.textures, 'get').and.callThrough();

    t.flood.setFlooded(true);
    t.flood.setFlooded(true);
    t.farm.planting.till(0, 1);
    t.flood.reconcile(0, 1);
    t.tweens.completeAll();
    expect(t.flood.activePools).toBe(4);
    expect(get.calls.allArgs().every(([key]) => /^water_flood_storm_\d+$/.test(key))).toBeTrue();

    t.flood.setFlooded(false);
    t.tweens.completeAll();
    // Only the rice stays wet.
    expect(t.flood.activePools).toBe(1);
    expect(get.calls.mostRecent().args[0]).toMatch(/^water_flood_growing_/);
  });
});
