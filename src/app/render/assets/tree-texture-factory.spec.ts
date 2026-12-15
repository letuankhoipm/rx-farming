import { CropRegistry, DEFAULT_CROPS, TREE_TEXTURE_STATES, TreeVisualDefinition } from '@farming/index';
import { Graphics, Texture } from 'pixi.js';
import { RenderConfig } from '../config/render.config';
import { fruitKey, treeBoughsKey, treeCanopyKey, treeTrunkKey } from '../util/tree-texture-key.func';
import { treeGeometry } from '../util/tree-geometry.func';
import { treeShapeVariant } from '../util/tree-variant.func';
import { TreeTextureFactory } from './tree-texture-factory';

interface Drawn {
  width: number;
  height: number;
  instructions: number;
}

/** Runs the factory with a stub that paints into a detached `Graphics` (no GPU needed) and records what was drawn. */
function generate(visual: TreeVisualDefinition): Map<string, Drawn> {
  const result = new Map<string, Drawn>();
  const draw = (width: number, height: number, paint: (g: Graphics) => void): Texture => {
    const g = new Graphics();
    paint(g);
    pending = { width, height, instructions: g.context.instructions.length };
    g.destroy();
    return Texture.EMPTY;
  };
  let pending: Drawn = { width: 0, height: 0, instructions: 0 };
  new TreeTextureFactory(draw, RenderConfig).createTree(visual, (key) => result.set(key, pending));
  return result;
}

describe('TreeTextureFactory (species traits)', () => {
  const registry = new CropRegistry([...DEFAULT_CROPS]);
  const visualOf = (id: string) => registry.get(id)!.visual!;
  const tile = RenderConfig.tree.unitPx;

  it('draws every texture key a species needs, for any trunk/canopy/fruit style', () => {
    ['apple_tree', 'banana_tree'].forEach((id) => {
      const visual = visualOf(id);
      const keys = [...generate(visual).keys()];

      TREE_TEXTURE_STATES.forEach((state) => expect(keys).toContain(treeTrunkKey(visual.keyPrefix, state)));
      (['sapling', 'young', 'mature'] as const).forEach((state) => expect(keys).toContain(treeCanopyKey(visual.keyPrefix, state)));
      ['unripe', 'ripening', 'ripe', 'fallen'].forEach((level) => expect(keys).toContain(fruitKey(visual.fruit!.fruitId, level as never)));
    });
  });

  it('draws hanging boughs only where the data asks for them (the apple tree), mature only, standing on the ground under the crown', () => {
    const apple = visualOf('apple_tree');
    const drawn = generate(apple);
    const geometry = treeGeometry(apple, 'mature', tile);
    const boughs = drawn.get(treeBoughsKey(apple.keyPrefix, 'mature'))!;

    expect(boughs.width).toBeGreaterThanOrEqual(geometry.box.width - 1);
    expect(boughs.height).toBeGreaterThan(geometry.trunk.height);
    expect(boughs.instructions).toBeGreaterThan(0);
    (['sapling', 'young'] as const).forEach((state) => expect(drawn.has(treeBoughsKey(apple.keyPrefix, state))).toBeFalse());
    ['orange_tree', 'banana_tree', 'tomato_plant'].forEach((id) => expect(generate(visualOf(id)).has(treeBoughsKey(visualOf(id).keyPrefix, 'mature'))).toBeFalse());
  });

  it('draws every shape variant of every species canopy at the variant size, and bough variants for the apple tree only', () => {
    const { shapeVariants, shapeJitter } = RenderConfig.tree;
    expect(shapeVariants).toBeGreaterThan(1);
    ['apple_tree', 'orange_tree', 'banana_tree', 'tomato_plant'].forEach((id) => {
      const visual = visualOf(id);
      const drawn = generate(visual);
      for (let v = 0; v < shapeVariants; v++) {
        (['sapling', 'young', 'mature'] as const).forEach((state) => {
          const geometry = treeGeometry(visual, state, tile, treeShapeVariant(visual.keyPrefix, v, shapeJitter));
          expect(drawn.get(treeCanopyKey(visual.keyPrefix, state, v))).toEqual(jasmine.objectContaining(geometry.canopy));
        });
        expect(drawn.has(treeBoughsKey(visual.keyPrefix, 'mature', v))).toBe(id === 'apple_tree');
      }
      expect(drawn.has(treeCanopyKey(visual.keyPrefix, 'mature', shapeVariants))).toBeFalse();
    });
  });

  it('draws a single shape when variants are turned off', () => {
    const visual = visualOf('apple_tree');
    const result = new Set<string>();
    const draw = (): Texture => Texture.EMPTY;
    new TreeTextureFactory(draw, { ...RenderConfig, tree: { ...RenderConfig.tree, shapeVariants: 1 } }).createTree(visual, (key) => result.add(key));
    expect(result.has(treeCanopyKey(visual.keyPrefix, 'mature'))).toBeTrue();
    expect(result.has(treeCanopyKey(visual.keyPrefix, 'mature', 1))).toBeFalse();
  });

  it('sizes the banana parts from its geometry, the stem texture a little wider for its flared foot and grass', () => {
    const visual = visualOf('banana_tree');
    const drawn = generate(visual);
    const geometry = treeGeometry(visual, 'mature', tile);
    const trunk = drawn.get(treeTrunkKey(visual.keyPrefix, 'mature'))!;

    expect(trunk.height).toBe(geometry.trunk.height);
    expect(trunk.width).toBeGreaterThan(geometry.trunk.width);
    expect(trunk.width).toBeLessThan(geometry.trunk.width * 2);
    expect(drawn.get(treeCanopyKey(visual.keyPrefix, 'mature'))).toEqual(jasmine.objectContaining(geometry.canopy));
  });

  it('makes the banana stem tall and slim and its crown wider than the stem', () => {
    const visual = visualOf('banana_tree');
    const trunk = treeGeometry(visual, 'mature', tile).trunk;
    const canopy = treeGeometry(visual, 'mature', tile).canopy;

    expect(trunk.height).toBeGreaterThan(trunk.width * 3);
    expect(canopy.width).toBeGreaterThan(trunk.width * 4);
  });

  it('draws more fronds as the banana plant grows', () => {
    const visual = visualOf('banana_tree');
    const drawn = generate(visual);
    const strokes = (state: string) => drawn.get(treeCanopyKey(visual.keyPrefix, state as never))!.instructions;

    expect(strokes('sapling')).toBeLessThan(strokes('young'));
    expect(strokes('young')).toBeLessThan(strokes('mature'));
  });

  it('caps the frond count with the data', () => {
    const visual = visualOf('banana_tree');
    const few = generate({ ...visual, canopy: { ...visual.canopy, fronds: { count: 2, droop: 0.5, drape: 0.25 } } });
    const many = generate(visual);
    const key = treeCanopyKey(visual.keyPrefix, 'mature');

    expect(few.get(key)!.instructions).toBeLessThan(many.get(key)!.instructions);
  });

  it('bakes one leaning bunch texture per distinct banana slot tilt, wider than the upright bunch, and none for round fruit', () => {
    const banana = generate(visualOf('banana_tree'));
    const upright = banana.get(fruitKey('banana', 'ripe'))!;
    const tilts = [...new Set((visualOf('banana_tree').fruit!.slots ?? []).map((s) => Math.round(s.tilt ?? 0)).filter((t) => t !== 0))];
    expect(tilts.length).toBeGreaterThan(0);
    tilts.forEach((tilt) =>
      (['unripe', 'ripening', 'ripe'] as const).forEach((level) => {
        const leaning = banana.get(fruitKey('banana', level, tilt))!;
        expect(leaning).withContext(`${level} ${tilt}`).toBeDefined();
        expect(leaning.width).toBeGreaterThan(upright.width);
      }),
    );
    expect([...generate(visualOf('apple_tree')).keys()].some((key) => /_t-?\d+$/.test(key))).toBeFalse();
  });

  it('draws banana fruit as hanging bunches and a fallen hand lying flat, and apples as a round fruit', () => {
    const banana = generate(visualOf('banana_tree'));
    const bunch = banana.get(fruitKey('banana', 'ripe'))!;
    const fallen = banana.get(fruitKey('banana', 'fallen'))!;
    const round = generate(visualOf('apple_tree')).get(fruitKey('apple', 'ripe'))!;

    expect(bunch.width).toBeGreaterThan(round.width);
    expect(bunch.instructions).toBeGreaterThan(0);
    expect(fallen.width).toBeGreaterThan(fallen.height);
    expect(round.width).toBe(round.height);
  });

  it('still draws a crescent fruit, wider than tall, when the data asks for it', () => {
    const banana = visualOf('banana_tree');
    const crescent = generate({ ...banana, fruit: { ...banana.fruit!, shape: 'crescent' } }).get(fruitKey('banana', 'ripe'))!;

    expect(crescent.width).toBeGreaterThan(crescent.height);
  });

  it('draws a withered herbaceous plant as a dead stem with hanging dry leaves', () => {
    const visual = visualOf('banana_tree');
    const withered = generate(visual).get(treeTrunkKey(visual.keyPrefix, 'withered'))!;

    expect(withered).toEqual(jasmine.objectContaining(treeGeometry(visual, 'withered', tile).box));
    expect(withered.instructions).toBeGreaterThan(0);
  });

  it('draws sugarcane as a cane clump wider than the banana stem, and withers it to dry canes', () => {
    const cane = visualOf('sugarcane_plant');
    const banana = visualOf('banana_tree');
    const drawn = generate(cane);
    const trunk = drawn.get(treeTrunkKey(cane.keyPrefix, 'mature'))!;
    const withered = drawn.get(treeTrunkKey(cane.keyPrefix, 'withered'))!;

    expect(trunk.height).toBe(treeGeometry(cane, 'mature', tile).trunk.height);
    expect(trunk.width).toBeGreaterThan(generate(banana).get(treeTrunkKey(banana.keyPrefix, 'mature'))!.width);
    expect(trunk.instructions).toBeGreaterThan(0);
    expect(withered).toEqual(jasmine.objectContaining(treeGeometry(cane, 'withered', tile).box));
    expect(withered.instructions).toBeGreaterThan(0);
  });

  it('draws sugarcane plumes standing upright (panicles turned near a half turn), one texture per slot tilt', () => {
    const cane = visualOf('sugarcane_plant');
    const drawn = generate(cane);
    const tilts = cane.fruit!.slots.map((s) => s.tilt ?? 0);
    tilts.forEach((tilt) => {
      expect(Math.abs(tilt)).withContext(`${tilt}`).toBeGreaterThanOrEqual(150);
      expect(drawn.has(fruitKey('sugarcane', 'ripe', tilt))).withContext(`${tilt}`).toBeTrue();
    });
    // Upright, the plume is taller than wide, like the hanging ear it is turned from.
    const upright = drawn.get(fruitKey('sugarcane', 'ripe', tilts[0]))!;
    expect(upright.height).toBeGreaterThan(upright.width);
  });

  it('draws pears taller than wide, and a fallen pear lying wider than tall', () => {
    const drawn = generate(visualOf('pear_tree'));
    const ripe = drawn.get(fruitKey('pear', 'ripe'))!;
    const fallen = drawn.get(fruitKey('pear', 'fallen'))!;

    expect(ripe.height).toBeGreaterThan(ripe.width);
    expect(fallen.width).toBeGreaterThan(fallen.height);
  });

  it('draws coconuts wider than tall, with husk fibres a plain round fruit lacks', () => {
    const drawn = generate(visualOf('coconut_tree'));
    const ripe = drawn.get(fruitKey('coconut', 'ripe'))!;
    const apple = generate(visualOf('apple_tree')).get(fruitKey('apple', 'ripe'))!;

    expect(ripe.width).toBeGreaterThan(ripe.height);
    expect(ripe.instructions).toBeGreaterThan(apple.instructions);
    expect(drawn.has(fruitKey('coconut', 'fallen'))).toBeTrue();
  });

  it('draws the rice plant as a tuft of blades that fills out as it grows and slumps when withered', () => {
    const visual = visualOf('rice_plant');
    const drawn = generate(visual);
    const geometry = treeGeometry(visual, 'mature', tile);
    const blades = (state: string) => drawn.get(treeCanopyKey(visual.keyPrefix, state as never))!.instructions;

    expect(drawn.get(treeCanopyKey(visual.keyPrefix, 'mature'))).toEqual(jasmine.objectContaining(geometry.canopy));
    // The tuft hides the short stem almost down to the ground.
    expect(-geometry.canopyBase.y).toBeLessThanOrEqual(2);
    expect(blades('sapling')).toBeLessThan(blades('young'));
    expect(blades('young')).toBeLessThan(blades('mature'));
    expect(drawn.get(treeTrunkKey(visual.keyPrefix, 'withered'))).toEqual(jasmine.objectContaining(treeGeometry(visual, 'withered', tile).box));
  });

  it('draws ears of rice taller than wide, one arched texture per slot tilt, and a fallen ear lying flat', () => {
    const drawn = generate(visualOf('rice_plant'));
    const upright = drawn.get(fruitKey('rice', 'ripe'))!;
    const fallen = drawn.get(fruitKey('rice', 'fallen'))!;

    expect(upright.height).toBeGreaterThan(upright.width * 2);
    expect(fallen.width).toBeGreaterThan(fallen.height);
    visualOf('rice_plant').fruit!.slots.forEach((slot) =>
      (['unripe', 'ripening', 'ripe'] as const).forEach((level) => {
        const ear = drawn.get(fruitKey('rice', level, slot.tilt))!;
        expect(ear).withContext(`${level} ${slot.tilt}`).toBeDefined();
        expect(ear.width).toBeGreaterThan(upright.width);
      }),
    );
  });

  it('draws a longer ear with fruit.length, keeping its width', () => {
    const rice = visualOf('rice_plant');
    const long = generate(rice).get(fruitKey('rice', 'ripe'))!;
    const plain = generate({ ...rice, fruit: { ...rice.fruit!, length: undefined } }).get(fruitKey('rice', 'ripe'))!;

    expect(long.height / plain.height).toBeCloseTo(rice.fruit!.length!, 1);
    expect(long.width).toBe(plain.width);
    expect(long.instructions).toBeGreaterThan(plain.instructions);
  });

  it('draws the tomato plant as a thin vine under a low bush that fills out as it grows', () => {
    const visual = visualOf('tomato_plant');
    const drawn = generate(visual);
    const trunk = treeGeometry(visual, 'mature', tile).trunk;
    const canopy = treeGeometry(visual, 'mature', tile).canopy;
    const leaves = (state: string) => drawn.get(treeCanopyKey(visual.keyPrefix, state as never))!.instructions;

    expect(drawn.get(treeTrunkKey(visual.keyPrefix, 'mature'))).toEqual(jasmine.objectContaining(trunk));
    expect(drawn.get(treeCanopyKey(visual.keyPrefix, 'mature'))).toEqual(jasmine.objectContaining(canopy));
    expect(trunk.height).toBeGreaterThan(trunk.width * 2);
    expect(leaves('sapling')).toBeLessThan(leaves('young'));
    expect(leaves('young')).toBeLessThan(leaves('mature'));
    expect(drawn.has(treeTrunkKey(visual.keyPrefix, 'withered'))).toBeTrue();
    expect(drawn.has(fruitKey('tomato', 'fallen'))).toBeTrue();
  });

  it('draws the pixel-art apple and banana trees at pixelDetail resolution', () => {
    const resolutions = (visual: TreeVisualDefinition) => {
      const seen = new Map<string, number>();
      let last = 1;
      const draw = (width: number, height: number, paint: (g: Graphics) => void, resolution = 1): Texture => {
        last = resolution;
        return Texture.EMPTY;
      };
      new TreeTextureFactory(draw, RenderConfig).createTree(visual, (key) => seen.set(key, last));
      return seen;
    };
    const apple = visualOf('apple_tree');
    const banana = visualOf('banana_tree');

    expect(new Set(resolutions(apple).values())).toEqual(new Set([RenderConfig.tree.pixelDetail]));
    expect(new Set(resolutions(banana).values())).toEqual(new Set([RenderConfig.tree.pixelDetail]));
  });

  it('leaves the hollow and knot off a smooth trunk, alive and withered, at the same texture size', () => {
    const orange = visualOf('orange_tree');
    const smooth = generate(orange);
    const gnarled = generate({ ...orange, trunk: { ...orange.trunk, smooth: false } });
    const key = (state: 'young' | 'mature' | 'withered') => treeTrunkKey(orange.keyPrefix, state);

    (['mature', 'withered'] as const).forEach((state) => {
      expect(smooth.get(key(state))!.width).toBe(gnarled.get(key(state))!.width);
      expect(smooth.get(key(state))!.instructions).withContext(state).not.toBe(gnarled.get(key(state))!.instructions);
    });
    expect(smooth.get(key('young'))).toEqual(gnarled.get(key('young'))!);
  });

  it('keeps the apple tree on the woody trunk and blob canopy', () => {
    const apple = visualOf('apple_tree');

    expect(apple.trunk.style).toBe('woody');
    expect(apple.canopy.shape).toBe('round');
    expect(apple.fruit!.shape).toBe('round');
  });
});
