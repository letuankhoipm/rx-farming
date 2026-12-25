import { RenderConfig } from '@render/config/render.config';
import { ANIMAL_ANIMATIONS, AnimalPainter } from '@livestock/model/livestock.types';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { ANIMAL_FRAME_COUNTS, ANIMAL_TEXELS_PER_TILE, animalFrameKey, paintAnimal, paintPenIcon } from '@render/livestock/animal-painter';
import { paintShelter, shelterKey, shelterStyle } from '@render/livestock/pen-painter';
import { AnimalLook } from '@render/livestock/pen-view';

const LOOKS: Record<AnimalPainter, AnimalLook> = {
  bird: { painter: 'bird', color: '#f4efe2', accent: '#d4262c', detail: '#e8a33a', drawnSize: 0.8 },
  cow: { painter: 'cow', color: '#f7f4ee', accent: '#2b2522', detail: '#e7a0a0', drawnSize: 1.25 },
  pig: { painter: 'pig', color: '#f2b3ae', accent: '#d9827d', detail: '#7a4a44', drawnSize: 1 },
  sheep: { painter: 'sheep', color: '#f1ece0', accent: '#3b3330', detail: '#cfc6b4', drawnSize: 1.05 },
};

function filledCount(canvas: PixelCanvas): number {
  let n = 0;
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) if (canvas.filled(x, y)) n++;
  return n;
}

function pixels(canvas: PixelCanvas): string {
  const out: number[] = [];
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) out.push(canvas.get(x, y));
  return out.join(',');
}

describe('animal painter', () => {
  for (const painter of Object.keys(LOOKS) as AnimalPainter[]) {
    for (const animation of ANIMAL_ANIMATIONS) {
      it(`paints every frame of ${painter} ${animation}`, () => {
        for (let frame = 0; frame < ANIMAL_FRAME_COUNTS[animation]; frame++) {
          const sprite = paintAnimal(LOOKS[painter], animation, frame);
          expect(filledCount(sprite.canvas)).toBeGreaterThan(20);
          expect(sprite.anchor.y).toBeLessThanOrEqual(sprite.canvas.height);
          expect(sprite.anchor.x).toBeCloseTo(sprite.canvas.width / 2, 5);
        }
      });
    }
  }

  it('gives a frame of every painter the same canvas size, so the anchor holds across frames', () => {
    for (const look of Object.values(LOOKS)) {
      const sizes = new Set(ANIMAL_ANIMATIONS.map((a) => `${paintAnimal(look, a, 0).canvas.width}x${paintAnimal(look, a, 0).canvas.height}`));
      expect(sizes.size).toBe(1);
    }
  });

  it('draws the walk with moving legs and the sleep lying down', () => {
    const look = LOOKS.cow;
    expect(pixels(paintAnimal(look, 'walk', 0).canvas)).not.toBe(pixels(paintAnimal(look, 'walk', 1).canvas));
    expect(pixels(paintAnimal(look, 'sleep', 0).canvas)).not.toBe(pixels(paintAnimal(look, 'idle', 0).canvas));
  });

  it('tints a sick animal', () => {
    expect(pixels(paintAnimal(LOOKS.pig, 'sick', 0).canvas)).not.toBe(pixels(paintAnimal(LOOKS.pig, 'idle', 0).canvas));
  });

  it('puffs the sheep up with its fleece and draws it thin when shorn', () => {
    const full = paintAnimal(LOOKS.sheep, 'idle', 0, 1);
    const shorn = paintAnimal(LOOKS.sheep, 'idle', 0, 0);
    expect(filledCount(full.canvas)).toBeGreaterThan(filledCount(shorn.canvas));
    expect(animalFrameKey(LOOKS.sheep, 'idle', 0, 1)).not.toBe(animalFrameKey(LOOKS.sheep, 'idle', 0, 0));
  });

  it('keys other painters without the fleece', () => {
    expect(animalFrameKey(LOOKS.pig, 'idle', 0, 0)).toBe(animalFrameKey(LOOKS.pig, 'idle', 0, 1));
  });

  it('draws a chicken with a comb and a duck with a bill differently', () => {
    const duck: AnimalLook = { painter: 'bird', color: '#f6f1e4', accent: '#4f8a4a', detail: '#f0a230', drawnSize: 0.85 };
    expect(pixels(paintAnimal(duck, 'idle', 0).canvas)).not.toBe(pixels(paintAnimal(LOOKS.bird, 'idle', 0).canvas));
  });

  it('paints animals at the detail of the trees and crops: as many texels per tile as they have', () => {
    expect(ANIMAL_TEXELS_PER_TILE).toBe(RenderConfig.tileSize * RenderConfig.tree.pixelDetail);
  });

  it('shades every animal in several tones of each colour, as the crops are', () => {
    for (const look of Object.values(LOOKS)) {
      const tones = new Set<number>();
      const { canvas } = paintAnimal(look, 'idle', 0);
      for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) if (canvas.filled(x, y)) tones.add(canvas.get(x, y));
      expect(tones.size).withContext(look.painter).toBeGreaterThan(15);
    }
  });

  it('paints the four icons of the signs', () => {
    for (const icon of ['sick', 'hungry', 'dirty', 'ready'] as const) expect(filledCount(paintPenIcon(icon).canvas)).toBeGreaterThan(10);
  });

  it('paints a shelter for each ground, wider for a wider pen', () => {
    const look = { wall: '#c98d4f', roof: '#b5452f', trim: '#f2e3c2' };
    expect(shelterStyle({ ground: 'water', cols: 3 })).toBe('hut');
    expect(shelterStyle({ ground: 'mud', cols: 3 })).toBe('sty');
    expect(shelterStyle({ ground: 'straw', cols: 3 })).toBe('coop');
    expect(shelterStyle({ ground: 'straw', cols: 4 })).toBe('barn');
    for (const ground of ['straw', 'mud', 'grass', 'water'] as const) {
      expect(filledCount(paintShelter({ ground, cols: 3, look, level: 1 }).canvas)).toBeGreaterThan(100);
    }
    const narrow = paintShelter({ ground: 'grass', cols: 4, look, level: 1 });
    const wide = paintShelter({ ground: 'grass', cols: 6, look, level: 1 });
    expect(wide.canvas.width).toBeGreaterThan(narrow.canvas.width);
    expect(shelterKey({ ground: 'grass', cols: 4, look, level: 1 })).not.toBe(shelterKey({ ground: 'grass', cols: 4, look, level: 3 }));
  });
});
