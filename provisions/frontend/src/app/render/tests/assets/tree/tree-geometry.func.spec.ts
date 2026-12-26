import { CropRegistry, DEFAULT_CROPS, TreeVisualDefinition } from '@farming/index';
import { climberVisual } from '@render/tests/kits/climbing-test-kit';
import { climbHeight } from '@render/assets/plant/climbing-geometry.func';
import { canopyCentre, crownReachesGround, treeGeometry } from '@render/assets/tree/tree-geometry.func';

describe('treeGeometry', () => {
  const visual: TreeVisualDefinition = new CropRegistry([...DEFAULT_CROPS]).get('apple_tree')!.visual!;

  it('reproduces the brief boxes at tileSize 32', () => {
    expect(treeGeometry(visual, 'sapling', 32).box).toEqual({ width: 16, height: 28 });
    expect(treeGeometry(visual, 'young', 32).box).toEqual({ width: 28, height: 44 });
    expect(treeGeometry(visual, 'mature', 32).box).toEqual({ width: 110, height: 100 });
    expect(treeGeometry(visual, 'withered', 32).box).toEqual({ width: 40, height: 52 });
  });

  it('scales proportionally with tileSize', () => {
    expect(treeGeometry(visual, 'mature', 64).box).toEqual({ width: 221, height: 200 });
  });

  it('scales only the canopy for a shape variant, keeping the trunk and its base', () => {
    for (const state of ['sapling', 'young', 'mature'] as const) {
      const base = treeGeometry(visual, state, 32);
      const varied = treeGeometry(visual, state, 32, { width: 1.15, height: 0.85 });
      expect(varied.trunk).toEqual(base.trunk);
      expect(varied.canopyBase).toEqual(base.canopyBase);
      expect(varied.canopy.width).toBe(Math.round(base.canopy.width * 1.15));
      expect(varied.canopy.height).toBe(Math.round(base.canopy.height * 0.85));
      expect(varied.box.width).toBe(varied.canopy.width);
      expect(varied.box.height - varied.canopy.height).toBe(base.box.height - base.canopy.height);
    }
    expect(treeGeometry(visual, 'withered', 32, { width: 1.15, height: 1.15 })).toEqual(treeGeometry(visual, 'withered', 32));
  });

  it('stacks the canopy on the trunk so trunk + canopy spans the box', () => {
    for (const state of ['sapling', 'young', 'mature'] as const) {
      const g = treeGeometry(visual, state, 32);
      expect(-g.canopyBase.y + g.canopy.height).toBe(g.box.height);
      expect(g.trunk.height).toBeLessThan(g.box.height);
    }
  });

  it('lets a frond crown hang further down the stem with fronds.drape, keeping the box', () => {
    const banana = new CropRegistry([...DEFAULT_CROPS]).get('banana_tree')!.visual!;
    const usual = { ...banana, canopy: { ...banana.canopy, fronds: { ...banana.canopy.fronds, drape: 0.25 } } };
    const g = treeGeometry(banana, 'mature', 32);
    const base = treeGeometry(usual, 'mature', 32);

    expect(g.box.height).toBe(base.box.height);
    const drape = banana.canopy.fronds.drape;
    expect(drape).toBeGreaterThan(0.25);
    expect(g.canopy.height - base.canopy.height).toBe(Math.round(g.trunk.height * drape) - Math.round(g.trunk.height * 0.25));
    expect(-g.canopyBase.y).toBe(g.trunk.height - Math.round(g.trunk.height * drape));
    expect(treeGeometry({ ...visual, canopy: { ...visual.canopy, fronds: { ...visual.canopy.fronds, drape: 0.8 } } }, 'mature', 32)).toEqual(
      treeGeometry(visual, 'mature', 32),
    );
  });

  it('stands upright herb stems (potato) on the ground: the canopy covers the whole box, so tubers on slot y = height / 2 sit on the soil', () => {
    const potato = new CropRegistry([...DEFAULT_CROPS]).get('potato_plant')!.visual!;
    const g = treeGeometry(potato, 'mature', 32);

    expect(potato.canopy.shape).toBe('stems');
    expect(g.canopyBase.y).toBe(0);
    expect(g.canopy.height).toBe(g.box.height);
    expect(canopyCentre(g).y + potato.fruit!.slots[0].y * 32).toBeCloseTo(0, -1);
  });

  it('lets a broad-leaf crown on a low-branching trunk (guava) reach the ground when young and mature, so limbs can leave the trunk near its foot', () => {
    const guava = new CropRegistry([...DEFAULT_CROPS]).get('guava_tree')!.visual!;
    (['young', 'mature'] as const).forEach((state) => {
      const g = treeGeometry(guava, state, 32);
      expect(crownReachesGround(guava, state)).withContext(state).toBeTrue();
      expect(g.canopyBase.y).withContext(state).toBe(0);
      expect(g.canopy.height).withContext(state).toBe(g.box.height);
    });
    expect(crownReachesGround(guava, 'sapling')).toBeFalse();
    expect(treeGeometry(guava, 'sapling', 32).canopyBase.y).toBeLessThan(0);
    // Low branches need the broad-leaf crown.
    const plain = { ...guava, canopy: { ...guava.canopy, broadLeaves: undefined } };
    expect(crownReachesGround(plain, 'mature')).toBeFalse();
    expect(treeGeometry(plain, 'mature', 32).canopyBase.y).toBeLessThan(0);
  });

  it('trunks get thicker as the tree grows', () => {
    const widths = (['sapling', 'young', 'mature'] as const).map((s) => treeGeometry(visual, s, 32).trunk.width);
    expect(widths[0]).toBeLessThanOrEqual(widths[1]);
    expect(widths[1]).toBeLessThanOrEqual(widths[2]);
  });

  it('a withered tree is all trunk texture with no canopy part', () => {
    const g = treeGeometry(visual, 'withered', 32);
    expect(g.trunk).toEqual(g.box);
    expect(g.canopy.height).toBe(0);
  });

  it('applies the canopy offset and finds the canopy centre', () => {
    const shifted = { ...visual, canopy: { ...visual.canopy, offset: { x: 0.25, y: -0.5 } } };
    const base = treeGeometry(visual, 'mature', 32);
    const g = treeGeometry(shifted, 'mature', 32);
    expect(g.canopyBase.x).toBe(8);
    expect(g.canopyBase.y).toBe(base.canopyBase.y - 16);
    expect(canopyCentre(g)).toEqual({ x: 0, y: -g.canopy.height / 2 });
  });

  describe('climbing plants', () => {
    it('hang from the top of their vine down to a bare foot, whatever the shape variant', () => {
      const visual = climberVisual();
      (['sapling', 'young', 'mature'] as const).forEach((state) => {
        [0.85, 1, 1.15].forEach((height) => {
          const geometry = treeGeometry(visual, state, 32, { width: 1, height });
          const top = geometry.canopyBase.y - geometry.canopy.height;
          expect(top).toBe(-geometry.box.height);
          expect(geometry.canopyBase.y).toBeLessThanOrEqual(0);
        });
        expect(treeGeometry(visual, state, 32).box.height).toBeGreaterThanOrEqual(climbHeight(visual, state, 32));
        expect(treeGeometry(visual, state, 32).canopyBase.y).toBeLessThan(0);
      });
    });

    it('keep a young plant beside the post it climbs and centre the grown one on the trellis', () => {
      const visual = climberVisual({ support: { kind: 'trellis' } });
      expect(treeGeometry(visual, 'sapling', 32).canopyBase.x).toBeLessThan(treeGeometry(visual, 'young', 32).canopyBase.x);
      expect(Math.abs(treeGeometry(visual, 'mature', 32).canopyBase.x)).toBe(0);
    });
  });
});
