import { SEAFOOD_ANIMATIONS, SeafoodCatalog, SeafoodFactory } from '@aquaculture/index';
import { PIXEL_OUTLINE } from '@render/assets/pixel-palette';
import { hexColor, paintSeafood, seafoodIcon, seafoodSprite, spriteSize } from './seafood-painter';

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

  it('paints every species with 30% more art pixels across than before (shrimp, crabs and fish 1.7 × 1.3 their first sprites)', () => {
    // First sprites: shrimp 33×22, crabs 42×28, fish 24×16 shown at 1.2, squid and shells 24×16.
    const sizes: Record<string, { w: number; h: number }> = {
      whiteleg_shrimp: { w: 73, h: 49 },
      tiger_shrimp: { w: 73, h: 49 },
      mud_crab: { w: 93, h: 62 },
      blue_crab: { w: 93, h: 62 },
      sea_bass: { w: 64, h: 43 },
      pompano: { w: 64, h: 43 },
      reef_squid: { w: 31, h: 21 },
      hard_clam: { w: 31, h: 21 },
      oyster: { w: 31, h: 21 },
      babylon_snail: { w: 31, h: 21 },
    };
    for (const [id, size] of Object.entries(sizes)) expect(spriteSize(species(id))).withContext(id).toEqual(size);
    expect(73 / 56).toBeCloseTo(1.3, 1);
    expect(93 / 71).toBeCloseTo(1.3, 1);
    expect(64 / 49).toBeCloseTo(1.3, 1);
    expect(31 / 24).toBeCloseTo(1.3, 1);
    expect(seafoodSprite(species('mud_crab'), { animation: 'idle', phase: 0 }).width).toBe(93);
  });

  it('paints every species at any size it is asked for, crisp: eyes, glints and outline kept', () => {
    expect(spriteSize(species('whiteleg_shrimp'), 0.5)).toEqual({ w: 37, h: 25 });
    expect(spriteSize(species('mud_crab'), 0.5)).toEqual({ w: 47, h: 31 });
    expect(spriteSize(species('reef_squid'), 2)).toEqual({ w: 62, h: 42 });
    for (const model of FACTORY.all()) {
      const id = model.id;
      for (const scale of [0.5, 1.6]) {
        for (const animation of SEAFOOD_ANIMATIONS) {
          const pc = paintSeafood(species(id), { animation, phase: 1 }, scale);
          expect({ w: pc.width, h: pc.height }).withContext(`${id} ${scale} ${animation}`).toEqual(spriteSize(species(id), scale));
          const px: number[] = [];
          for (let y = 0; y < pc.height; y++) for (let x = 0; x < pc.width; x++) px.push(pc.get(x, y));
          expect(px).withContext(`${id} ${scale} ${animation}`).toContain(PIXEL_OUTLINE);
          if (animation === 'idle' && species(id).visual.painter !== 'shell') {
            expect(count(px, '#ffffff')).withContext(`${id} ${scale}`).toBeGreaterThanOrEqual(id.endsWith('crab') ? 2 : 1);
          }
        }
      }
    }
  });

  it('keeps one sprite per size, sizes rounded to twentieths', () => {
    const frame = { animation: 'idle' as const, phase: 0 as const };
    expect(seafoodSprite(species('mud_crab'), frame, 0.5)).toBe(seafoodSprite(species('mud_crab'), frame, 0.51));
    expect(seafoodSprite(species('mud_crab'), frame, 0.5).width).toBe(47);
    expect(seafoodSprite(species('hard_clam'), frame, 2).width).toBe(62);
  });

  it('paints squid and shells in detail too: shaded, with fin ribs and spots, growth rings, a wound suture', () => {
    for (const id of ['reef_squid', 'hard_clam', 'oyster', 'babylon_snail']) {
      const px = pixels(id, 'idle');
      expect(new Set(px).size).withContext(id).toBeGreaterThanOrEqual(7);
      expect(filled(px)).withContext(id).toBeGreaterThan(200);
      expect(count(px, species(id).visual.accent)).withContext(id).toBeGreaterThan(8);
    }
    expect(pixels('hard_clam', 'eating')).not.toEqual(pixels('hard_clam', 'idle'));
    expect(pixels('reef_squid', 'moving', 0)).not.toEqual(pixels('reef_squid', 'moving', 1));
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
      expect(count(px, species(id).visual.accent)).withContext(id).toBeGreaterThan(100);
      expect(filled(px)).withContext(id).toBeGreaterThan(900);
    }
  });

  it('gives a shrimp a black eye and dark antennae, and a crab two eyes on stalks', () => {
    for (const id of ['whiteleg_shrimp', 'tiger_shrimp', 'mud_crab', 'blue_crab']) {
      expect(count(pixels(id, 'idle'), '#ffffff')).withContext(id).toBeGreaterThanOrEqual(id.endsWith('crab') ? 2 : 1);
    }
    expect(filled(pixels('whiteleg_shrimp', 'idle'))).toBeGreaterThan(1000);
    expect(filled(pixels('mud_crab', 'idle'))).toBeGreaterThan(2200);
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
      for (let y = 22; y <= 25; y++) {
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
    expect(seafoodSprite(species('pompano'), frame).width).toBe(64);
    expect(seafoodSprite(species('reef_squid'), frame).width).toBe(31);
  });

  it('gives an icon address per species', () => {
    expect(seafoodIcon(species('hard_clam'))).toMatch(/^data:image\/png/);
    expect(seafoodIcon(species('hard_clam'))).toBe(seafoodIcon(species('hard_clam')));
  });
});
