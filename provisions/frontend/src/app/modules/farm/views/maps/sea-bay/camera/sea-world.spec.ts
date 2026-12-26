import { RenderConfig } from '@render/config/render.config';
import { BEACH_TILES, SEA_MARGIN, SEA_TILE, seaWorld } from './sea-world';

describe('seaWorld', () => {
  const world = seaWorld(6, 4);

  it('lays the cage grid in open sea, with tiles of the size the grid had', () => {
    // (6 + 4) tiles of 152 × 76 px across the grid's box.
    expect(world.grid.width).toBe(10 * SEA_TILE);
    expect(world.grid.height).toBe(10 * SEA_TILE * RenderConfig.isoSquash);
    expect(world.width).toBe((6 + 4 + 4 * SEA_MARGIN) * SEA_TILE);
    expect(world.grid.left).toBeGreaterThan(0);
    expect(world.grid.top).toBeGreaterThan(0);
    expect(world.grid.left + world.grid.width).toBeLessThan(world.width);
    expect(world.grid.top + world.grid.height).toBeLessThan(world.height);
  });

  it('opens the camera on the middle of the cage grid', () => {
    expect(world.focus).toEqual({ x: world.grid.left + world.grid.width / 2, y: world.grid.top + world.grid.height / 2 });
  });

  it('puts the cages at the tiles past the margin, clear of the beach', () => {
    // The top corner of the grid box is the top corner of cage (0, 0).
    const corner = world.toTile(world.grid.left + 4 * SEA_TILE, world.grid.top);
    expect(corner.x).toBeCloseTo(SEA_MARGIN, 9);
    expect(corner.y).toBeCloseTo(SEA_MARGIN, 9);
    expect(SEA_MARGIN).toBeGreaterThan(BEACH_TILES);
  });

  it('keeps the beach on the upper-left side of the world', () => {
    expect(world.beachTiles).toBe(BEACH_TILES);
    // The left corner and the top corner of the world (its upper-left side) are on tile column 0..: sand.
    expect(world.toTile(world.width * 0.2, world.height * 0.25).x).toBeLessThan(BEACH_TILES);
    // The lower-right side is far out at sea.
    expect(world.toTile(world.width * 0.8, world.height * 0.75).x).toBeGreaterThan(BEACH_TILES + 5);
  });
});
