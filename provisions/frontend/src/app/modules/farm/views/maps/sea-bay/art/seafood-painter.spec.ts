import { SEAFOOD_ANIMATIONS, SeafoodCatalog, SeafoodFactory } from '@aquaculture/index';
import { PIXEL_OUTLINE } from '@render/assets/pixel-palette';
import { hexColor, paintSeafood, seafoodIcon, seafoodSprite, SPRITE_H, SPRITE_W, spriteSize } from './seafood-painter';

const FACTORY = SeafoodFactory.default;
const species = (id: string) => FACTORY.catalog.get(id)!;

function pixels(id: string, animation: (typeof SEAFOOD_ANIMATIONS)[number], phase: 0 | 1 = 0, clawless = false): number[] {
  const pc = paintSeafood(species(id), { animation, phase, clawless });
  const out: number[] = [];
  for (let y = 0; y < pc.height; y++) for (let x = 0; x < pc.width; x++) out.push(pc.get(x, y));
  return out;
}

const filled = (px: number[]) => px.filter((c) => c !== -1).length;
const count = (px: number[], color: string) => px.filter((c) => c === hexColor(color)).length;

describe('seafood painter', () => {
  it('reads colours from the data, and grey for a bad one', () => {
    expect(hexColor('#e8694f')).toBe(0xe8694f);
    expect(hexColor('nope')).toBe(0x888888);
  });

  it('paints every species of the data in every animation, outlined in the art style of the crops', () => {
    for (const model of FACTORY.all()) {
      for (const animation of SEAFOOD_ANIMATIONS) {
        const px = pixels(model.id, animation);
        expect(filled(px)).withContext(`${model.id} ${animation}`).toBeGreaterThan(40);
        expect(px).withContext(`${model.id} ${animation}`).toContain(PIXEL_OUTLINE);
      }
    }
  });

  it('draws shrimp and crab differently in each animation (idle, moving, eating, molting, sick)', () => {
    for (const id of ['whiteleg_shrimp', 'mud_crab']) {
      const frames = SEAFOOD_ANIMATIONS.map((animation) => pixels(id, animation, 1).join(','));
      expect(new Set(frames).size).withContext(id).toBe(SEAFOOD_ANIMATIONS.length);
    }
  });

  it('moves between the two phases of the moving animation', () => {
    expect(pixels('whiteleg_shrimp', 'moving', 0)).not.toEqual(pixels('whiteleg_shrimp', 'moving', 1));
    expect(pixels('mud_crab', 'moving', 0)).not.toEqual(pixels('mud_crab', 'moving', 1));
  });

  it('leaves the old shell behind a molting crustacean', () => {
    expect(filled(pixels('mud_crab', 'molting'))).toBeGreaterThan(filled(pixels('mud_crab', 'idle')));
  });

  it('draws a crab that lost a claw with one claw only', () => {
    expect(filled(pixels('mud_crab', 'idle', 0, true))).toBeLessThan(filled(pixels('mud_crab', 'idle')));
  });

  it('paints a crustacean added through data alone with the painter and colours it names', () => {
    const catalog = new SeafoodCatalog([{ id: 'spiny_lobster', prototype: 'crab', name: { en: 'Spiny lobster', vi: 'Tôm hùm' }, seedCost: 30, packSize: 4, sellPrice: 120, growthMinutes: 40, visual: { color: '#b04a2a', accent: '#f0d27a' } }]);
    expect(catalog.problems).toEqual([]);
    const lobster = catalog.get('spiny_lobster')!;
    const pc = paintSeafood(lobster, { animation: 'idle', phase: 0 });
    expect(pc.width).toBe(spriteSize(lobster).w);
    expect(pc.height).toBe(spriteSize(lobster).h);
    let colours = 0;
    for (let y = 0; y < pc.height; y++) for (let x = 0; x < pc.width; x++) if (pc.get(x, y) === 0xf0d27a) colours++;
    expect(colours).toBeGreaterThan(0);
  });

  it('paints shrimp and crabs 1.5 times larger than they used to be drawn, and the other species at the old size', () => {
    // The Underwater View drew a 24×16 sprite at 0.9 for shrimp and 1.15 for crabs; it now draws these at 1 to 1.
    expect(spriteSize(species('whiteleg_shrimp'))).toEqual({ w: 33, h: 22 });
    expect(spriteSize(species('tiger_shrimp'))).toEqual({ w: 33, h: 22 });
    expect(spriteSize(species('mud_crab'))).toEqual({ w: 42, h: 28 });
    expect(spriteSize(species('blue_crab'))).toEqual({ w: 42, h: 28 });
    expect(33 / (SPRITE_W * 0.9)).toBeCloseTo(1.5, 1);
    expect(42 / (SPRITE_W * 1.15)).toBeCloseTo(1.5, 1);
    expect(spriteSize(species('pompano'))).toEqual({ w: SPRITE_W, h: SPRITE_H });
    expect(seafoodSprite(species('mud_crab'), { animation: 'idle', phase: 0 }).width).toBe(42);
  });

  it('gives a shrimp a black eye and dark antennae, and a crab two eyes on stalks', () => {
    for (const id of ['whiteleg_shrimp', 'tiger_shrimp', 'mud_crab', 'blue_crab']) {
      expect(count(pixels(id, 'idle'), '#ffffff')).withContext(id).toBeGreaterThanOrEqual(id.endsWith('crab') ? 2 : 1);
    }
    expect(filled(pixels('whiteleg_shrimp', 'idle'))).toBeGreaterThan(200);
    expect(filled(pixels('mud_crab', 'idle'))).toBeGreaterThan(450);
  });

  it('stripes a banded shrimp (tiger shrimp) in its accent colour, far more than a plain one', () => {
    const tiger = count(pixels('tiger_shrimp', 'idle'), species('tiger_shrimp').visual.accent);
    const whiteleg = count(pixels('whiteleg_shrimp', 'idle'), species('whiteleg_shrimp').visual.accent);
    expect(species('tiger_shrimp').visual.markings).toBe('banded');
    expect(tiger).toBeGreaterThan(whiteleg + 15);
  });

  it('draws a swimming crab wider (side spines) and spotted, and a mud crab with heavier claws', () => {
    const blue = species('blue_crab');
    expect(blue.visual.crab).toBe('swimmer');
    const asMud = { ...blue, visual: { ...blue.visual, crab: 'mud' as const, markings: 'plain' as const } };
    const width = (pc: ReturnType<typeof paintSeafood>) => {
      let row = 0;
      for (let x = 0; x < pc.width; x++) if (pc.get(x, 12) !== -1) row++;
      return row;
    };
    const swimmer = paintSeafood(blue, { animation: 'idle', phase: 0 });
    const mud = paintSeafood(asMud, { animation: 'idle', phase: 0 });
    expect(width(swimmer)).toBeGreaterThan(width(mud));
    const accent = (pc: ReturnType<typeof paintSeafood>) => {
      let n = 0;
      for (let y = 0; y < pc.height; y++) for (let x = 0; x < pc.width; x++) if (pc.get(x, y) === hexColor(blue.visual.accent)) n++;
      return n;
    };
    expect(accent(swimmer)).toBeGreaterThan(accent(mud));
  });

  it('paints each frame once and keeps it', () => {
    const frame = { animation: 'eating' as const, phase: 1 as const };
    expect(seafoodSprite(species('pompano'), frame)).toBe(seafoodSprite(species('pompano'), frame));
    expect(seafoodSprite(species('pompano'), frame).width).toBe(SPRITE_W);
  });

  it('gives an icon address per species', () => {
    expect(seafoodIcon(species('hard_clam'))).toMatch(/^data:image\/png/);
    expect(seafoodIcon(species('hard_clam'))).toBe(seafoodIcon(species('hard_clam')));
  });
});
