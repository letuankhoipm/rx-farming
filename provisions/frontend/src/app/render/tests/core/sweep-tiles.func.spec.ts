import { sweepTiles } from '@render/core/sweep-tiles.func';

describe('sweep-tiles.func', () => {
  const size = 64;
  const keys = (tiles: { x: number; y: number }[]) => tiles.map((t) => `${t.x},${t.y}`);

  it('returns only the tile under a sickle that did not move', () => {
    expect(keys(sweepTiles({ x: 100, y: 100 }, { x: 100, y: 100 }, 0, size))).toEqual(['1,1']);
  });

  it('visits every tile on a straight path, in order, none twice', () => {
    expect(keys(sweepTiles({ x: 10, y: 10 }, { x: 330, y: 10 }, 0, size))).toEqual(['0,0', '1,0', '2,0', '3,0', '4,0', '5,0']);
  });

  it('does not skip a tile on a fast diagonal drag', () => {
    const tiles = keys(sweepTiles({ x: 5, y: 5 }, { x: 600, y: 330 }, 0, size));
    expect(tiles[0]).toBe('0,0');
    expect(tiles[tiles.length - 1]).toBe('9,5');
    for (let i = 1; i < tiles.length; i++) {
      const [ax, ay] = tiles[i - 1].split(',').map(Number);
      const [bx, by] = tiles[i].split(',').map(Number);
      expect(Math.abs(ax - bx) <= 1 && Math.abs(ay - by) <= 1).withContext(`${tiles[i - 1]} -> ${tiles[i]}`).toBeTrue();
    }
    expect(new Set(tiles).size).toBe(tiles.length);
  });

  it('also cuts the neighbour tiles within the radius of the path', () => {
    const tiles = keys(sweepTiles({ x: 60, y: 32 }, { x: 60, y: 32 }, 8, size));
    expect(tiles).toEqual(jasmine.arrayContaining(['0,0', '1,0']));
    expect(tiles.length).toBe(2);
  });

  it('handles a path going left and up, through negative tiles', () => {
    expect(keys(sweepTiles({ x: 10, y: 10 }, { x: -70, y: 10 }, 0, size))).toEqual(['0,0', '-1,0', '-2,0']);
  });
});
