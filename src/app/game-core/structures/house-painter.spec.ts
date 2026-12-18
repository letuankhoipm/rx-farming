import { HOUSE_CONFIG, HOUSE_SKINS } from './house.config';
import { houseSpriteSize, paintHouse } from './house-painter';

const options = (cols = 5, rows = 3, skin = 'domus') => ({
  footprint: { cols, rows },
  doorOffset: { x: Math.floor(cols / 2), y: rows - 1 },
  skin: HOUSE_SKINS[skin],
  tileTexels: 64,
  groundHeight: HOUSE_CONFIG.groundHeight,
  upperHeight: HOUSE_CONFIG.upperHeight,
  decor: HOUSE_CONFIG.decor,
  smokeFrames: 5,
});

const filled = (sprite: { canvas: { width: number; height: number; filled(x: number, y: number): boolean } }): number => {
  let n = 0;
  for (let y = 0; y < sprite.canvas.height; y++) for (let x = 0; x < sprite.canvas.width; x++) if (sprite.canvas.filled(x, y)) n++;
  return n;
};

describe('paintHouse', () => {
  const set = paintHouse(options());

  it('paints the layers and the vines on canvases of one size and one anchor', () => {
    for (const layer of [set.glow, set.roof, ...Object.values(set.vine)]) {
      expect(layer.canvas.width).toBe(set.base.canvas.width);
      expect(layer.canvas.height).toBe(set.base.canvas.height);
      expect(layer.anchor).toEqual(set.base.anchor);
    }
  });

  it('paints walls, roof and glow, and a smoke loop of the configured length', () => {
    expect(filled(set.base)).toBeGreaterThan(20000);
    expect(filled(set.roof)).toBeGreaterThan(20000);
    expect(filled(set.glow)).toBeGreaterThan(500);
    expect(set.smoke.length).toBe(5);
  });

  it('puts the kitchen vent (there is no chimney) inside the canvas, above the footprint corner', () => {
    expect(set.ventTop.x).toBeGreaterThan(0);
    expect(set.ventTop.x).toBeLessThan(set.base.canvas.width);
    expect(set.ventTop.y).toBeGreaterThan(0);
    expect(set.ventTop.y).toBeLessThan(set.base.anchor.y + 64);
  });

  it('paints a vine for each season: bare stems in winter, leaves in summer, other colours in autumn', () => {
    expect(filled(set.vine.winter)).toBeGreaterThan(20);
    expect(filled(set.vine.summer)).toBeGreaterThan(filled(set.vine.winter) * 2);
    expect(filled(set.vine.spring)).toBeLessThan(filled(set.vine.summer));
    let differing = 0;
    for (let y = 0; y < set.base.canvas.height; y++) for (let x = 0; x < set.base.canvas.width; x++) if (set.vine.summer.canvas.get(x, y) !== set.vine.autumn.canvas.get(x, y)) differing++;
    expect(differing).toBeGreaterThan(20);
  });

  it('paints a low garden wall section along the columns and along the rows', () => {
    expect(filled(set.wallX)).toBeGreaterThan(300);
    expect(filled(set.wallY)).toBeGreaterThan(300);
  });

  it('the footprint corner is the anchor, and the sprite is as wide as the footprint plus the roof overhang', () => {
    // 5 columns and 3 rows: the diamond is (5 + 3) tiles wide.
    expect(set.base.canvas.width).toBeGreaterThanOrEqual((5 + 3) * 64);
    expect(set.base.anchor.x).toBeGreaterThanOrEqual(3 * 64);
  });

  it('is painted in the colours of the skin (the other skin has a Pompeian red upper storey)', () => {
    const other = paintHouse(options(5, 3, 'domus_pompeian'));
    let differing = 0;
    for (let y = 0; y < set.base.canvas.height; y++) for (let x = 0; x < set.base.canvas.width; x++) if (set.base.canvas.get(x, y) !== other.base.canvas.get(x, y)) differing++;
    expect(differing).toBeGreaterThan(300);
  });

  it('grows with the footprint: a size change needs only the config', () => {
    const wide = houseSpriteSize({ cols: 7, rows: 3 }, 64, HOUSE_CONFIG.groundHeight, HOUSE_CONFIG.upperHeight);
    const base = houseSpriteSize({ cols: 5, rows: 3 }, 64, HOUSE_CONFIG.groundHeight, HOUSE_CONFIG.upperHeight);
    expect(wide.width).toBe(base.width + 2 * 64);
  });

  it('paints no entrance furniture that the config turns off', () => {
    const bare = paintHouse({ ...options(), decor: { amphorae: false, pots: false, bench: false, brazier: false, lararium: false, vine: false, lowWall: false, mosaic: false, pavedForecourt: false } });
    let differing = 0;
    for (let y = 0; y < set.base.canvas.height; y++) for (let x = 0; x < set.base.canvas.width; x++) if (set.base.canvas.get(x, y) !== bare.base.canvas.get(x, y)) differing++;
    expect(differing).toBeGreaterThan(50);
  });
});
