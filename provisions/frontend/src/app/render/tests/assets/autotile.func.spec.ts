import { affectedTiles, computeSoilMask, soilTextureKey } from '@render/assets/autotile.func';

describe('autotile', () => {
  const soilSet = (...tiles: [number, number][]) => (x: number, y: number) =>
    tiles.some(([tx, ty]) => tx === x && ty === y);

  // Centre tile (1,1) of a 3x3 grid, with each neighbour combination.
  for (let mask = 0; mask < 16; mask++) {
    it(`computes mask ${mask} from neighbours`, () => {
      const tiles: [number, number][] = [];
      if (mask & 1) tiles.push([1, 0]);
      if (mask & 2) tiles.push([2, 1]);
      if (mask & 4) tiles.push([1, 2]);
      if (mask & 8) tiles.push([0, 1]);
      expect(computeSoilMask(1, 1, 3, 3, soilSet(...tiles))).toBe(mask);
      expect(soilTextureKey(mask)).toBe(`soil_tilled_${mask}`);
    });
  }

  it('edge case 1: out-of-bounds neighbours count as not tilled', () => {
    const everything = () => true;
    expect(computeSoilMask(0, 0, 3, 3, everything)).toBe(2 | 4);
    expect(computeSoilMask(2, 2, 3, 3, everything)).toBe(1 | 8);
    expect(computeSoilMask(0, 0, 1, 1, everything)).toBe(0);
  });

  it('edge case 2: a tile between two tilled tiles updates all three masks', () => {
    const row = soilSet([0, 0], [1, 0], [2, 0]);
    expect(computeSoilMask(0, 0, 3, 1, row)).toBe(2);
    expect(computeSoilMask(1, 0, 3, 1, row)).toBe(2 | 8);
    expect(computeSoilMask(2, 0, 3, 1, row)).toBe(8);
  });

  it('edge case 3: un-tilling recomputes neighbours', () => {
    const before = soilSet([0, 0], [1, 0]);
    const after = soilSet([0, 0]);
    expect(computeSoilMask(0, 0, 2, 1, before)).toBe(2);
    expect(computeSoilMask(0, 0, 2, 1, after)).toBe(0);
  });

  it('affectedTiles returns the tile and its in-bounds neighbours only', () => {
    expect(affectedTiles(1, 1, 3, 3).length).toBe(5);
    expect(affectedTiles(0, 0, 3, 3)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ]);
  });
});
