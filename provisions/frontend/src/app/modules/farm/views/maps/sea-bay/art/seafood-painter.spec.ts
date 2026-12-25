import { SEAFOOD_ANIMATIONS, SeafoodCatalog, SeafoodFactory } from '@aquaculture/index';
import { PIXEL_OUTLINE } from '@render/assets/pixel-palette';
import { hexColor, paintSeafood, seafoodIcon, seafoodSprite, SPRITE_H, SPRITE_W } from './seafood-painter';

const FACTORY = SeafoodFactory.default;
const species = (id: string) => FACTORY.catalog.get(id)!;

function pixels(id: string, animation: (typeof SEAFOOD_ANIMATIONS)[number], phase: 0 | 1 = 0, clawless = false): number[] {
  const pc = paintSeafood(species(id), { animation, phase, clawless });
  const out: number[] = [];
  for (let y = 0; y < pc.height; y++) for (let x = 0; x < pc.width; x++) out.push(pc.get(x, y));
  return out;
}

const filled = (px: number[]) => px.filter((c) => c !== -1).length;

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
    expect(pc.width).toBe(SPRITE_W);
    expect(pc.height).toBe(SPRITE_H);
    let colours = 0;
    for (let y = 0; y < SPRITE_H; y++) for (let x = 0; x < SPRITE_W; x++) if (pc.get(x, y) === 0xf0d27a) colours++;
    expect(colours).toBeGreaterThan(0);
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
