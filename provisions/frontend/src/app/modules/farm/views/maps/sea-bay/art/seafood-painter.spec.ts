import { SEAFOOD_ANIMATIONS, SeafoodCatalog, SeafoodFactory } from '@aquaculture/index';
import { PIXEL_OUTLINE } from '@render/assets/pixel-palette';
import { hexColor, paintSeafood, paintsAtScale, seafoodIcon, seafoodSprite, SPRITE_H, SPRITE_W, spriteSize } from './seafood-painter';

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

  it('paints shrimp, crabs and fish with 70% more art pixels across than before, and the other species at the old size', () => {
    // Before: shrimp 33×22, crabs 42×28, fish 24×16 drawn at 1.2 in the Underwater View.
    expect(spriteSize(species('whiteleg_shrimp'))).toEqual({ w: 56, h: 37 });
    expect(spriteSize(species('tiger_shrimp'))).toEqual({ w: 56, h: 37 });
    expect(spriteSize(species('mud_crab'))).toEqual({ w: 71, h: 48 });
    expect(spriteSize(species('blue_crab'))).toEqual({ w: 71, h: 48 });
    expect(spriteSize(species('sea_bass'))).toEqual({ w: 49, h: 33 });
    expect(spriteSize(species('pompano'))).toEqual({ w: 49, h: 33 });
    expect(56 / 33).toBeCloseTo(1.7, 1);
    expect(71 / 42).toBeCloseTo(1.7, 1);
    expect(49 / (SPRITE_W * 1.2)).toBeCloseTo(1.7, 1);
    expect(spriteSize(species('reef_squid'))).toEqual({ w: SPRITE_W, h: SPRITE_H });
    expect(spriteSize(species('hard_clam'))).toEqual({ w: SPRITE_W, h: SPRITE_H });
    expect(seafoodSprite(species('mud_crab'), { animation: 'idle', phase: 0 }).width).toBe(71);
  });

  it('paints shrimp, crabs and fish at the size they are drawn (grown shrimp and crabs at 0.65), crisp: eyes, glints and outline kept', () => {
    expect(spriteSize(species('whiteleg_shrimp'), 0.65)).toEqual({ w: 36, h: 24 });
    expect(spriteSize(species('mud_crab'), 0.65)).toEqual({ w: 46, h: 31 });
    for (const id of ['whiteleg_shrimp', 'tiger_shrimp', 'mud_crab', 'blue_crab', 'pompano']) {
      expect(paintsAtScale(species(id))).withContext(id).toBeTrue();
      for (const animation of SEAFOOD_ANIMATIONS) {
        const pc = paintSeafood(species(id), { animation, phase: 1 }, 0.65);
        expect({ w: pc.width, h: pc.height }).withContext(`${id} ${animation}`).toEqual(spriteSize(species(id), 0.65));
        const px: number[] = [];
        for (let y = 0; y < pc.height; y++) for (let x = 0; x < pc.width; x++) px.push(pc.get(x, y));
        expect(px).withContext(`${id} ${animation}`).toContain(PIXEL_OUTLINE);
        if (animation === 'idle') expect(count(px, '#ffffff')).withContext(id).toBeGreaterThanOrEqual(id.endsWith('crab') ? 2 : 1);
      }
    }
  });

  it('keeps one sprite per size, and paints squid and shells at their one size whatever is asked', () => {
    const frame = { animation: 'idle' as const, phase: 0 as const };
    expect(seafoodSprite(species('mud_crab'), frame, 0.65)).toBe(seafoodSprite(species('mud_crab'), frame, 0.651));
    expect(seafoodSprite(species('mud_crab'), frame, 0.65).width).toBe(46);
    expect(seafoodSprite(species('mud_crab'), frame).width).toBe(71);
    expect(paintsAtScale(species('reef_squid'))).toBeFalse();
    expect(spriteSize(species('reef_squid'), 0.5)).toEqual({ w: SPRITE_W, h: SPRITE_H });
    expect(seafoodSprite(species('hard_clam'), frame, 0.5).width).toBe(SPRITE_W);
  });

  it('paints shrimp, crabs and fish in many tones (lit rims, plates, grooves, fin rays, scales)', () => {
    for (const id of ['whiteleg_shrimp', 'tiger_shrimp', 'mud_crab', 'blue_crab', 'sea_bass', 'pompano']) {
      expect(new Set(pixels(id, 'idle')).size).withContext(id).toBeGreaterThanOrEqual(11);
    }
  });

  it('draws fish differently in each animation, and between the two phases of swimming', () => {
    const frames = SEAFOOD_ANIMATIONS.map((animation) => pixels('pompano', animation, 1).join(','));
    expect(new Set(frames).size).toBe(SEAFOOD_ANIMATIONS.length);
    expect(pixels('pompano', 'moving', 0)).not.toEqual(pixels('pompano', 'moving', 1));
  });

  it('gives a fish an eye with a glint and fins in its accent colour', () => {
    for (const id of ['sea_bass', 'pompano']) {
      const px = pixels(id, 'idle');
      expect(count(px, '#ffffff')).withContext(id).toBeGreaterThanOrEqual(1);
      expect(count(px, species(id).visual.accent)).withContext(id).toBeGreaterThan(60);
      expect(filled(px)).withContext(id).toBeGreaterThan(550);
    }
  });

  it('gives a shrimp a black eye and dark antennae, and a crab two eyes on stalks', () => {
    for (const id of ['whiteleg_shrimp', 'tiger_shrimp', 'mud_crab', 'blue_crab']) {
      expect(count(pixels(id, 'idle'), '#ffffff')).withContext(id).toBeGreaterThanOrEqual(id.endsWith('crab') ? 2 : 1);
    }
    expect(filled(pixels('whiteleg_shrimp', 'idle'))).toBeGreaterThan(600);
    expect(filled(pixels('mud_crab', 'idle'))).toBeGreaterThan(1300);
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
    // The widest span of the rows the side spines of a swimmer run through.
    const width = (pc: ReturnType<typeof paintSeafood>) => {
      let widest = 0;
      for (let y = 17; y <= 19; y++) {
        const xs = [...Array(pc.width).keys()].filter((x) => pc.get(x, y) !== -1);
        if (xs.length) widest = Math.max(widest, xs[xs.length - 1] - xs[0] + 1);
      }
      return widest;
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
    expect(seafoodSprite(species('pompano'), frame).width).toBe(49);
    expect(seafoodSprite(species('reef_squid'), frame).width).toBe(SPRITE_W);
  });

  it('gives an icon address per species', () => {
    expect(seafoodIcon(species('hard_clam'))).toMatch(/^data:image\/png/);
    expect(seafoodIcon(species('hard_clam'))).toBe(seafoodIcon(species('hard_clam')));
  });
});
