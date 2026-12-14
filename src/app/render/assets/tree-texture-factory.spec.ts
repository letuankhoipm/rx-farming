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

  it('sizes the banana parts from its geometry', () => {
    const visual = visualOf('banana_tree');
    const drawn = generate(visual);
    const geometry = treeGeometry(visual, 'mature', tile);

    expect(drawn.get(treeTrunkKey(visual.keyPrefix, 'mature'))).toEqual(jasmine.objectContaining(geometry.trunk));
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
    const few = generate({ ...visual, canopy: { ...visual.canopy, fronds: { count: 2, droop: 0.5 } } });
    const many = generate(visual);
    const key = treeCanopyKey(visual.keyPrefix, 'mature');

    expect(few.get(key)!.instructions).toBeLessThan(many.get(key)!.instructions);
  });

  it('draws banana fruit as a crescent wider than tall and apples as a round fruit', () => {
    const banana = visualOf('banana_tree');
    const apple = visualOf('apple_tree');
    const crescent = generate(banana).get(fruitKey('banana', 'ripe'))!;
    const round = generate(apple).get(fruitKey('apple', 'ripe'))!;

    expect(crescent.width).toBeGreaterThan(crescent.height);
    expect(round.width).toBe(round.height);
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

  it('draws the pixel-art apple tree at pixelDetail resolution and keeps the vector banana parts at 1', () => {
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
    expect(resolutions(banana).get(treeCanopyKey(banana.keyPrefix, 'mature'))).toBe(1);
  });

  it('keeps the apple tree on the woody trunk and blob canopy', () => {
    const apple = visualOf('apple_tree');

    expect(apple.trunk.style).toBe('woody');
    expect(apple.canopy.shape).toBe('round');
    expect(apple.fruit!.shape).toBe('round');
  });
});
