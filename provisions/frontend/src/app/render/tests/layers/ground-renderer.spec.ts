import { PlotBlockService } from '@farming/index';
import { createFarmState } from '@render/core/farm-state';
import { GroundRenderer } from '@render/layers/ground-renderer';
import { RenderContext } from '@render/layers/render-context';
import { createLayerKit } from '@render/tests/kits/layers-test-kit';

describe('GroundRenderer', () => {
  function setup() {
    const kit = createLayerKit({ width: 24, height: 16 });
    const ground = kit.layer();
    const decor = kit.layer();
    return { ...kit, ground, decor, renderer: new GroundRenderer(ground, decor, kit.ctx) };
  }

  it('lays one grass sprite per tile and seeded decor on some tiles', () => {
    const t = setup();
    t.renderer.build();
    expect(t.ground.children.length).toBe(24 * 16);
    expect(t.renderer.decorCount).toBeGreaterThan(0);
    expect(t.decor.children.length).toBe(t.renderer.decorCount);
  });

  it('paves the paths between blocks with split stone instead of grass, and puts no decor on them', () => {
    const kit = createLayerKit({ width: 24, height: 16 });
    // Two blocks of 8 x 8 with a path of one tile between them: column 10, rows 2..9.
    const blocks = new PlotBlockService({
      config: { worldCols: 24, worldRows: 16, playableCols: 16, playableRows: 8, blockSize: 8, pathWidth: 1, playableOrigin: { x: 2, y: 2 }, starterBlocks: [{ col: 0, row: 0 }] },
      bus: kit.farm.bus,
    });
    const ctx: RenderContext = { ...kit.ctx, state: createFarmState(kit.farm.grid, kit.farm.registry, undefined, blocks) };
    const get = spyOn(kit.textures, 'get').and.callThrough();
    const ground = kit.layer();
    const decor = kit.layer();
    const renderer = new GroundRenderer(ground, decor, ctx);
    renderer.build();

    const keys = get.calls.allArgs().map(([key]) => key);
    expect(keys.filter((key) => key.startsWith('path_')).length).toBe(8);
    expect(keys.filter((key) => key.startsWith('grass_') && !key.startsWith('grass_decor')).length).toBe(24 * 16 - 8);
    expect(ground.children.length).toBe(24 * 16);
    const size = ctx.config.tileSize;
    expect(decor.children.every((sprite) => Math.floor(sprite.x / size) !== 10 || Math.floor(sprite.y / size) < 2 || Math.floor(sprite.y / size) > 9)).toBeTrue();
  });

  it('paves the tiles it is told to (the forecourt of the house) with the same stone, and repaves them on a new build', () => {
    const kit = createLayerKit({ width: 10, height: 6 });
    let forecourt = (x: number, y: number) => y === 4 && x >= 2 && x < 7;
    const get = spyOn(kit.textures, 'get').and.callThrough();
    const decor = kit.layer();
    const renderer = new GroundRenderer(kit.layer(), decor, kit.ctx, (x, y) => forecourt(x, y));
    const pathKeys = () => get.calls.allArgs().filter(([key]) => key.startsWith('path_')).length;

    renderer.build();
    expect(pathKeys()).toBe(5);
    get.calls.reset();
    forecourt = (x, y) => y === 1 && x < 3;
    renderer.build();
    expect(pathKeys()).toBe(3);
  });

  it('is identical across rebuilds with the same seed', () => {
    const t = setup();
    t.renderer.build();
    const first = t.decor.children.map((c) => `${c.x},${c.y}`);
    t.renderer.build();
    expect(t.decor.children.map((c) => `${c.x},${c.y}`)).toEqual(first);
    expect(t.ground.children.length).toBe(24 * 16);
  });

  it('hides decor on tilled tiles and shows it again when untilled', () => {
    const t = setup();
    t.renderer.build();
    const sprite = t.decor.children[0];
    const x = Math.floor(sprite.x / t.ctx.config.tileSize);
    const y = Math.floor(sprite.y / t.ctx.config.tileSize);
    t.farm.grid.get(x, y)!.state = 'tilled';
    t.renderer.reconcile(x, y);
    expect(sprite.visible).toBeFalse();
    t.farm.grid.get(x, y)!.state = 'untilled';
    t.renderer.reconcile(x, y);
    expect(sprite.visible).toBeTrue();
  });

  it('edge case 11: clear destroys the old display objects', () => {
    const t = setup();
    t.renderer.build();
    t.renderer.clear();
    expect(t.ground.children.length).toBe(0);
    expect(t.decor.children.length).toBe(0);
    expect(t.renderer.decorCount).toBe(0);
  });

  it('isometric: adds a bank under every front-edge tile and stands grass at the projected tile centre', () => {
    const kit = createLayerKit({ width: 4, height: 3, renderConfig: { viewMode: 'isometric' } });
    const ground = kit.layer();
    new GroundRenderer(ground, kit.layer(), kit.ctx).build();
    const banks = 4 + 3;
    expect(ground.children.length).toBe(4 * 3 + banks);
    const size = kit.ctx.config.tileSize;
    const center = kit.ctx.projection.toScreen(size / 2, size / 2);
    expect({ x: ground.children[banks].x, y: ground.children[banks].y }).toEqual(center);
  });

  it('optionally adds a border', () => {
    const kit = createLayerKit({ width: 4, height: 4, renderConfig: { gridBorder: true } });
    const ground = kit.layer();
    new GroundRenderer(ground, kit.layer(), kit.ctx).build();
    expect(ground.children.length).toBe(4 * 4 + 1);
  });

  describe('seasons', () => {
    function seasonal(animations = true) {
      const kit = createLayerKit({ width: 24, height: 16, animations });
      const get = spyOn(kit.textures, 'get').and.callThrough();
      const ground = kit.layer();
      const decor = kit.layer();
      const renderer = new GroundRenderer(ground, decor, kit.ctx);
      const keys = () => get.calls.allArgs().map(([key]) => String(key));
      return { ...kit, get, keys, ground, decor, renderer };
    }

    it('lays the ground of the season that was set before it is built', () => {
      const t = seasonal();
      t.renderer.setSeason({ from: 'winter', to: 'spring', t: 0 });
      t.renderer.build();
      expect(t.keys()).toContain('grass_0_winter');
      expect(t.keys()).not.toContain('grass_0');
    });

    it('fades the next season in during a transition, then takes it over without a second lawn left behind', () => {
      const t = seasonal();
      t.renderer.build();
      const tiles = t.ground.children.length;
      t.renderer.setSeason({ from: 'spring', to: 'summer', t: 0.5 });
      expect(t.renderer.turned).toBe(0);
      t.tweens.update(t.ctx.config.season.fadeMs);
      expect(t.renderer.turned).toBeCloseTo(0.5);
      expect(t.ground.children.length).toBe(tiles + 1);

      t.renderer.setSeason({ from: 'summer', to: 'autumn', t: 0 });
      t.tweens.update(t.ctx.config.season.fadeMs);
      expect(t.renderer.season).toBe('summer');
      expect(t.renderer.turned).toBe(0);
      expect(t.ground.children.length).toBe(tiles);
    });

    it('turns back when a transition is called off', () => {
      const t = seasonal(false);
      t.renderer.build();
      const tiles = t.ground.children.length;
      t.renderer.setSeason({ from: 'spring', to: 'summer', t: 0.5 });
      t.renderer.setSeason({ from: 'spring', to: 'summer', t: 0 });
      expect(t.renderer.season).toBe('spring');
      expect(t.ground.children.length).toBe(tiles);
    });

    it('jumping to a season further on settles on that season, also in the middle of a fade', () => {
      const t = seasonal();
      t.renderer.build();
      t.renderer.setSeason({ from: 'spring', to: 'summer', t: 0.5 });
      t.tweens.update(100);
      t.renderer.setSeason({ from: 'autumn', to: 'winter', t: 0 });
      t.tweens.update(100);
      t.renderer.setSeason({ from: 'winter', to: 'spring', t: 0 });
      t.tweens.completeAll();
      expect(t.renderer.season).toBe('winter');
      expect(t.renderer.turned).toBe(0);
    });

    it('has flowers only in the seasons that have them', () => {
      const t = seasonal(false);
      t.renderer.build();
      const shown = () => t.decor.children.filter((c) => c.visible).length;
      const all = shown();
      t.renderer.setSeason({ from: 'winter', to: 'spring', t: 0 });
      expect(shown()).toBeLessThan(all);
      expect(shown()).toBeGreaterThan(0);
      t.renderer.setSeason({ from: 'spring', to: 'summer', t: 0 });
      expect(shown()).toBe(all);
    });
  });
});
