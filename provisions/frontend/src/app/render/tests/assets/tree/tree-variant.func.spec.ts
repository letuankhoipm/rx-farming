import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { canopyCentre, treeGeometry } from '@render/assets/tree/tree-geometry.func';
import { boughFrame, boughPoint, hasHangingBoughs, treeShapeVariant, treeVariantIndex, variantSlotPosition } from '@render/assets/tree/tree-variant.func';

describe('tree shape variants', () => {
  const registry = new CropRegistry([...DEFAULT_CROPS]);
  const apple = registry.get('apple_tree')!.visual!;
  const unit = 32;
  const jitter = 0.15;

  it('keeps variant 0 (and a zero jitter) as the species shape', () => {
    const own = treeShapeVariant('tree_apple', 0, jitter);
    expect(own.width).toBe(1);
    expect(own.height).toBe(1);
    expect(treeShapeVariant('tree_apple', 3, 0)).toEqual(own);
  });

  it('varies canopy size and bough start, reach and length within ±15%, the same way every time', () => {
    const own = treeShapeVariant('tree_apple', 0, jitter);
    for (let index = 1; index < 12; index++) {
      const v = treeShapeVariant('tree_apple', index, jitter);
      expect(v).toEqual(treeShapeVariant('tree_apple', index, jitter));
      [v.width, v.height].forEach((f) => expect(Math.abs(f - 1)).toBeLessThanOrEqual(jitter + 1e-9));
      v.boughs.forEach((b, i) => {
        const o = own.boughs[i];
        expect(b.side).toBe(o.side);
        expect(b.wide).toBe(o.wide);
        expect(Math.abs(b.start / o.start - 1)).toBeLessThanOrEqual(jitter + 1e-9);
        expect(b.reach / o.reach).toBeLessThanOrEqual(1 + jitter + 1e-9);
        expect(b.reach / o.reach).toBeGreaterThanOrEqual(1 - jitter - 1e-9);
        expect(Math.abs(b.length / o.length - 1)).toBeLessThanOrEqual(jitter + 1e-9);
      });
    }
    expect(treeShapeVariant('tree_apple', 1, jitter)).not.toEqual(treeShapeVariant('tree_apple', 2, jitter));
    expect(treeShapeVariant('tree_apple', 1, jitter)).not.toEqual(treeShapeVariant('tree_orange', 1, jitter));
  });

  it('picks a variant per tile and planting day, inside the variant count', () => {
    const picks = new Set<number>();
    for (let day = 1; day <= 40; day++) {
      const index = treeVariantIndex(7, 3, 4, day, 6);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(6);
      expect(treeVariantIndex(7, 3, 4, day, 6)).toBe(index);
      picks.add(index);
    }
    expect(picks.size).toBeGreaterThan(1);
    expect(treeVariantIndex(7, 3, 4, 5, 1)).toBe(0);
  });

  it('draws hanging boughs only where the data asks for them on a woody, round-crowned tree', () => {
    expect(hasHangingBoughs(apple)).toBeTrue();
    expect(hasHangingBoughs(registry.get('orange_tree')!.visual!)).toBeFalse();
    expect(hasHangingBoughs({ ...apple, canopy: { ...apple.canopy, shape: 'bush' } })).toBeFalse();
    expect(hasHangingBoughs(registry.get('banana_tree')!.visual!)).toBeFalse();
    expect(hasHangingBoughs(registry.get('tomato_plant')!.visual!)).toBeFalse();
  });

  it('places fruit as before on the species shape', () => {
    const base = treeGeometry(apple, 'mature', unit);
    const own = treeShapeVariant('tree_apple', 0, jitter);
    const centre = canopyCentre(base);
    apple.fruit!.slots.forEach((slot) => {
      const at = variantSlotPosition(slot, unit, base, base, own, true);
      expect(at.x).toBeCloseTo(centre.x + slot.x * unit, 6);
      expect(at.y).toBeCloseTo(centre.y + slot.y * unit, 6);
    });
  });

  it('scales canopy fruit with the varied canopy and moves bough fruit with its bough', () => {
    const base = treeGeometry(apple, 'mature', unit);
    const shape = treeShapeVariant('tree_apple', 2, jitter);
    const varied = treeGeometry(apple, 'mature', unit, shape);

    const top = apple.fruit!.slots.reduce((a, b) => (b.y < a.y ? b : a));
    const atTop = variantSlotPosition(top, unit, base, varied, shape, true);
    expect(atTop.x).toBeCloseTo(canopyCentre(varied).x + top.x * unit * shape.width, 6);
    expect(atTop.y).toBeCloseTo(canopyCentre(varied).y + top.y * unit * shape.height, 6);

    // The tip of the long bough on the species shape, in crown px, as a fruit slot.
    const frame = boughFrame(base);
    const own = treeShapeVariant('tree_apple', 0, jitter);
    const tip = boughPoint(own.boughs[0], frame, 1);
    const crown = { x: tip.x - frame.width / 2 - base.canopyBase.x, y: tip.y - frame.height - base.canopyBase.y };
    const slot = { x: (crown.x - canopyCentre(base).x) / unit, y: (crown.y - canopyCentre(base).y) / unit };
    const moved = variantSlotPosition(slot, unit, base, varied, shape, true);
    const variedFrame = boughFrame(varied);
    const variedTip = boughPoint(shape.boughs[0], variedFrame, 1);
    expect(moved.x).toBeCloseTo(variedTip.x - variedFrame.width / 2 - varied.canopyBase.x, 6);
    expect(moved.y).toBeCloseTo(variedTip.y - variedFrame.height - varied.canopyBase.y, 6);
  });
});
