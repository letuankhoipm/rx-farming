import { GameMapConfig, PlotBlockService } from '@farming/index';
import { Graphics, Sprite } from 'pixi.js';
import { createFarmState } from '@render/core/farm-state';
import { LandRenderer } from '@render/layers/land-renderer';
import { RenderContext } from '@render/layers/render-context';
import { createLayerKit } from '@render/tests/kits/layers-test-kit';

/** A 12 x 8 world whose playable area (8 x 4 at (2, 2)) is two blocks of 4: the left one open, the right one locked. */
const MAP: GameMapConfig = { worldCols: 12, worldRows: 8, playableCols: 8, playableRows: 4, blockSize: 4, playableOrigin: { x: 2, y: 2 }, starterBlocks: [{ col: 0, row: 0 }] };

describe('LandRenderer', () => {
  function setup(animations = false) {
    const kit = createLayerKit({ width: 12, height: 8, animations });
    const blocks = new PlotBlockService({ config: MAP, bus: kit.farm.bus });
    const ctx: RenderContext = { ...kit.ctx, state: createFarmState(kit.farm.grid, kit.farm.registry, undefined, blocks) };
    const plane = kit.layer();
    const icons = kit.layer();
    const renderer = new LandRenderer(plane, icons, ctx);
    const [veil, frames, grid, flash] = plane.children as Graphics[];
    return { ...kit, ctx, blocks, plane, icons, renderer, veil, frames, grid, flash };
  }

  it('draws nothing locked for a farm without land blocks', () => {
    const kit = createLayerKit({ width: 4, height: 4 });
    const renderer = new LandRenderer(kit.layer(), kit.layer(), kit.ctx);
    renderer.build();
    expect(renderer.lockCount).toBe(0);
  });

  it('veils the whole world but the open block, and puts one lock on the block waiting to be unlocked', () => {
    const t = setup();
    t.renderer.build();
    const size = t.ctx.config.tileSize;

    expect(t.veil.getLocalBounds().width).toBe(12 * size);
    expect(t.veil.getLocalBounds().height).toBe(8 * size);
    expect(t.renderer.lockCount).toBe(1);
    const lock = t.icons.children[0] as Sprite;
    // Middle of block (1, 0): tiles 6..9 x 2..5.
    expect(lock.position.x).toBe(8 * size);
    expect(lock.position.y).toBe(4 * size);
    expect(lock.scale.x).toBe(t.ctx.config.land.lockScale);
  });

  it('frames only the blocks waiting to be unlocked, and redraws when one opens', () => {
    const t = setup();
    t.renderer.build();
    expect(t.frames.getLocalBounds().width).toBeGreaterThan(0);

    t.blocks.unlockPlotBlock('block-1-0');
    t.renderer.build();
    expect(t.renderer.lockCount).toBe(0);
    expect(t.icons.children.length).toBe(0);
  });

  it('a click on a block waiting to be unlocked shakes its lock, which comes back to its place', () => {
    const t = setup(true);
    t.renderer.build();
    const lock = t.icons.children[0] as Sprite;
    const home = lock.x;

    t.renderer.nudge(6, 2);
    const moved: number[] = [];
    for (let i = 0; i < 10; i++) {
      t.tweens.update(t.ctx.config.land.nudgeMs / 10);
      moved.push(lock.x);
    }

    expect(moved.some((x) => x !== home)).toBeTrue();
    expect(lock.x).toBe(home);
  });

  it('a click on grass outside the area flashes the tile and fades out', () => {
    const t = setup(true);
    t.renderer.build();

    t.renderer.nudge(0, 0);
    expect(t.flash.visible).toBeTrue();
    t.tweens.update(t.ctx.config.land.nudgeMs + 1);
    expect(t.flash.visible).toBeFalse();
  });

  it('a click on a path between blocks shows nothing', () => {
    const kit = createLayerKit({ width: 12, height: 8, animations: true });
    const blocks = new PlotBlockService({ config: { ...MAP, worldCols: 12, pathWidth: 1 }, bus: kit.farm.bus });
    const ctx: RenderContext = { ...kit.ctx, state: createFarmState(kit.farm.grid, kit.farm.registry, undefined, blocks) };
    const plane = kit.layer();
    const renderer = new LandRenderer(plane, kit.layer(), ctx);
    renderer.build();
    const flash = plane.children[3] as Graphics;

    expect(blocks.tileAccess(6, 3)).toBe('path');
    renderer.nudge(6, 3);
    expect(flash.visible).toBeFalse();
  });

  it('a click on land that can be used shows nothing', () => {
    const t = setup(true);
    t.renderer.build();
    const lock = t.icons.children[0] as Sprite;
    const home = lock.x;

    t.renderer.nudge(2, 2);
    t.tweens.update(t.ctx.config.land.nudgeMs / 3);
    expect(t.flash.visible).toBeFalse();
    expect(lock.x).toBe(home);
  });

  it('shows the dev tile grid over the whole world and hides it again', () => {
    const t = setup();
    t.renderer.build();
    expect(t.grid.visible).toBeFalse();

    t.renderer.setGridVisible(true);
    expect(t.grid.visible).toBeTrue();
    expect(t.grid.getLocalBounds().width).toBeGreaterThanOrEqual(12 * t.ctx.config.tileSize);

    t.renderer.setGridVisible(false);
    expect(t.grid.visible).toBeFalse();
  });

  it('destroy releases the locks and the graphics', () => {
    const t = setup();
    t.renderer.build();
    t.renderer.destroy();
    expect(t.renderer.lockCount).toBe(0);
    expect(t.veil.destroyed).toBeTrue();
  });
});
