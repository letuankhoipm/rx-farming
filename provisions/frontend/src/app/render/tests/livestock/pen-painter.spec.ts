import { HOUSE_SKINS } from '@game-core/structures/house.config';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { parseColor } from '@render/livestock/animal-painter';
import { paintShelter, SHELTER_TILE_TEXELS } from '@render/livestock/pen-painter';

const LOOK = { wall: '#b2392f', roof: '#5a3b2b', trim: '#f4ead2' };
const BARN = { ground: 'straw' as const, cols: 4, look: LOOK, level: 1 };
const COOP = { ground: 'straw' as const, cols: 3, look: LOOK, level: 1 };
const DOORWAY = 0x2a1c14;

function colors(canvas: PixelCanvas): Set<number> {
  const found = new Set<number>();
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) if (canvas.filled(x, y)) found.add(canvas.get(x, y));
  return found;
}

function pixelsOf(canvas: PixelCanvas, color: number): { x: number; y: number }[] {
  const found: { x: number; y: number }[] = [];
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) if (canvas.filled(x, y) && canvas.get(x, y) === color) found.push({ x, y });
  return found;
}

describe('paintShelter', () => {
  it('paints the shelter in the pen type own colours: planks in its wall colour, shingles in its roof colour, trim', () => {
    const used = colors(paintShelter(BARN).canvas);
    expect(used.has(parseColor(LOOK.wall))).withContext('wall').toBeTrue();
    expect(used.has(parseColor(LOOK.roof))).withContext('roof').toBeTrue();
    expect(used.has(parseColor(LOOK.trim))).withContext('trim').toBeTrue();
  });

  it('does not take the materials of the house, so a pen never passes for it', () => {
    const skin = HOUSE_SKINS['domus'];
    const used = colors(paintShelter(BARN).canvas);
    for (const [name, color] of [['stucco', skin.stucco.base], ['roof tile', skin.tile.base], ['travertine', skin.travertine.base]] as const) {
      expect(used.has(color)).withContext(name).toBeFalse();
    }
  });

  it('puts the door in the front wall, the side the house door faces, so it opens onto the yard', () => {
    const { canvas, anchor } = paintShelter(COOP);
    const T = SHELTER_TILE_TEXELS;
    const L = COOP.cols * T;
    const inner = (L - 12) * 0.58;
    const bx1 = Math.round((L - inner) / 2) + Math.round(inner);
    // The front (+y) wall ends where the east wall begins: at the body's front-right corner.
    const frontRight = anchor.x + bx1 - Math.round(T * 0.72);
    const door = pixelsOf(canvas, DOORWAY);
    expect(door.length).toBeGreaterThan(20);
    expect(Math.max(...door.map((p) => p.x))).toBeLessThan(frontRight);
  });

  it('anchors on the top corner of the back row, as the house anchors on the top corner of its footprint', () => {
    const { canvas, anchor } = paintShelter(BARN);
    const T = SHELTER_TILE_TEXELS;
    let lowest = 0;
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) if (canvas.filled(x, y)) lowest = y;
    // Nothing reaches below the front corner of the row (the ramp stays inside it).
    expect(lowest).toBeLessThanOrEqual(anchor.y + (BARN.cols * T + T) / 2 + 2);
    expect(anchor.y).toBeGreaterThan(0);
  });

  it('builds a small coop and duck hut, a full-width barn and sty', () => {
    const width = (ground: 'straw' | 'water' | 'mud', cols: number) => {
      const { canvas } = paintShelter({ ground, cols, look: LOOK, level: 1 });
      let min = canvas.width;
      let max = 0;
      for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) if (canvas.filled(x, y)) [min, max] = [Math.min(min, x), Math.max(max, x)];
      return max - min;
    };
    expect(width('straw', 3)).toBeLessThan(width('mud', 3));
    expect(width('water', 3)).toBeLessThan(width('mud', 3));
  });

  it('adds a vent at level 2 and a flag at level 3', () => {
    const flag = 0xd4262c;
    const at = (level: number) => paintShelter({ ...BARN, level }).canvas;
    expect(pixelsOf(at(2), flag).length).toBe(0);
    expect(pixelsOf(at(3), flag).length).toBeGreaterThan(10);
    expect(colors(at(2)).size).toBeGreaterThan(colors(at(1)).size);
  });
});
