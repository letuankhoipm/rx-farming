import { plantAt } from '@farming/testing/farming-test-kit';
import { FloodRenderer } from '@render/layers/flood-renderer';
import { createLayerKit } from '@render/tests/kits/layers-test-kit';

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

  describe('open water', () => {
    const CROSS = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]] as const;
    /** Pools are the first sprites of the layer; joints lie over them. */
    const joints = (t: ReturnType<typeof setup>) => t.layer.children.filter((sprite) => sprite.zIndex > 0);

    it('joins a plot to every flooded plot beside it, not to those across a corner', () => {
      const t = setup();
      CROSS.filter(([x, y]) => x !== 1 || y !== 1).forEach(([x, y]) => t.plant(x, y));
      expect(t.flood.activeJoints).toBe(0);

      t.plant(1, 1);
      // Four sides, each with the shore lines at its ends: no corner has water all round.
      expect(t.flood.activeJoints).toBe(8);
      joints(t).forEach((sprite) => expect(sprite.alpha).toBe(1));
      const size = t.ctx.config.tileSize;
      const places = new Set(joints(t).map(({ x, y }) => `${x / size},${y / size}`));
      expect(places).toEqual(new Set(['1,1.5', '2,1.5', '1.5,1', '1.5,2']));
    });

    it('joins plots at the edge of a field too: a pair, a row and a small square', () => {
      const t = setup();
      t.plant(0, 0);
      t.plant(1, 0);
      // One side and the shore lines at its ends.
      expect(t.flood.activeJoints).toBe(2);
      t.plant(2, 0);
      expect(t.flood.activeJoints).toBe(4);

      t.plant(0, 1);
      t.plant(1, 1);
      // Five sides with their shore lines, and the corner in the middle of the square.
      expect(t.flood.activeJoints).toBe(5 * 2 + 1);
    });

    it('keeps the bank toward dry soil and other crops', () => {
      const t = setup();
      t.plant(0, 0);
      t.farm.planting.till(1, 0);
      t.plant(0, 1, 'carrot');
      t.flood.syncAll();
      expect(t.flood.activePools).toBe(1);
      expect(t.flood.activeJoints).toBe(0);
    });

    it('puts a corner under water once all four banks there are, and drops the shore lines between two such corners', () => {
      const t = setup();
      spyOn(t.textures, 'get').and.callThrough();
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) t.plant(x, y);
      const keys = (t.textures.get as jasmine.Spy).calls.allArgs().map(([key]) => key as string);
      expect(keys.some((key) => /^water_flood_growing_corner_\d+$/.test(key))).toBeTrue();
      // 24 sides and 9 corners; only the 12 sides that reach the edge of the field have shore lines.
      expect(t.flood.activeJoints).toBe(24 + 9 + 12);
    });

    it('goes under after the pools are full and shows the bank again when a plot drains', () => {
      const t = setup(true);
      CROSS.forEach(([x, y]) => t.plant(x, y));
      t.tweens.update(t.settings.fillMs * 0.9);
      joints(t).forEach((sprite) => expect(sprite.alpha).toBe(0));
      t.tweens.update(t.settings.fillMs * 2);
      joints(t).forEach((sprite) => expect(sprite.alpha).toBe(1));

      t.farm.grid.get(1, 0)!.crop!.withered = true;
      t.flood.reconcile(1, 0);
      t.tweens.update(t.settings.fillMs / 4);
      // Only the bank beside the dead plant: its side and the shore lines.
      expect(joints(t).map((sprite) => sprite.alpha).sort()).toEqual([0.5, 0.5, 1, 1, 1, 1, 1, 1]);
      t.tweens.update(t.settings.fillMs);
      expect(t.flood.activeJoints).toBe(6);
      expect(t.flood.activePools).toBe(4);
    });

    it('ripples in step in joined plots, so the waves run on', () => {
      const t = setup(true);
      CROSS.forEach(([x, y]) => t.plant(x, y));
      t.tweens.completeAll();
      const get = spyOn(t.textures, 'get').and.callThrough();
      t.flood.update(t.settings.frameMs * 5);
      const frames = new Set(get.calls.allArgs().map(([key]) => key.split('_').pop()));
      expect(frames).toEqual(new Set(['5']));
    });

    it('never joins the puddles of ripe rice', () => {
      const t = setup();
      CROSS.forEach(([x, y]) => {
        plantAt(t.farm, x, y, 'rice_plant');
        t.farm.grid.get(x, y)!.crop!.stageIndex = t.farm.registry.get('rice_plant')!.stages.length - 1;
      });
      t.flood.syncAll();
      expect(t.flood.activePools).toBe(5);
      expect(t.flood.activeJoints).toBe(0);
    });

    it('also joins all kinds of soil in a storm', () => {
      const t = setup();
      t.plant(0, 0, 'carrot');
      t.farm.planting.till(1, 0);
      expect(t.flood.activeJoints).toBe(0);
      t.flood.setFlooded(true);
      expect(t.flood.activeJoints).toBe(2);
      t.flood.setFlooded(false);
      expect(t.flood.activeJoints).toBe(0);
    });

    it('keeps the wider joints in a storm until the smaller pools have grown', () => {
      const t = setup(true);
      CROSS.forEach(([x, y]) => t.plant(x, y));
      t.tweens.completeAll();
      const get = spyOn(t.textures, 'get').and.callThrough();
      const sides = () => get.calls.allArgs().map(([key]) => key).filter((key) => /_(east|south)_\d+$/.test(key));

      t.flood.setFlooded(true);
      t.flood.update(t.settings.frameMs);
      expect(sides().every((key) => key.startsWith('water_flood_growing_'))).toBeTrue();
      get.calls.reset();
      t.tweens.completeAll();
      expect(sides().length).toBe(4);
      expect(sides().every((key) => key.startsWith('water_flood_storm_'))).toBeTrue();

      get.calls.reset();
      t.flood.setFlooded(false);
      expect(sides().length).toBe(4);
      expect(sides().every((key) => key.startsWith('water_flood_growing_'))).toBeTrue();
      t.flood.clear();
      expect(t.layer.children.length).toBe(0);
      expect(t.tweens.activeCount).toBe(0);
    });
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
    expect(get.calls.allArgs().every(([key]) => /^water_flood_storm_/.test(key))).toBeTrue();

    t.flood.setFlooded(false);
    t.tweens.completeAll();
    // Only the rice stays wet.
    expect(t.flood.activePools).toBe(1);
    expect(t.flood.activeJoints).toBe(0);
    get.calls.reset();
    t.flood.update(t.settings.frameMs);
    expect(get.calls.allArgs().map(([key]) => key)).toEqual([jasmine.stringMatching(/^water_flood_growing_\d+$/)] as never);
  });
});
