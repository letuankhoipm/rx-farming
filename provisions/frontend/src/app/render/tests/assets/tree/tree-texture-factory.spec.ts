import { ClimbingVisualDefinition, CropRegistry, DEFAULT_CROPS, TREE_TEXTURE_STATES, TreeVisualDefinition } from '@farming/index';
import { Graphics, Texture } from 'pixi.js';
import { RenderConfig } from '@render/config/render.config';
import { climbHeight, supportFrame } from '@render/assets/plant/climbing-geometry.func';
import { bloomVariantId, fruitKey, treeBoughsKey, treeBoughsSeasonKey, treeCanopyKey, treeCanopySeasonKey, treeFlowerKey, treeFrontKey, treeFrontSeasonKey, treeSupportKey, treeTrunkKey, treeWitheredKey } from '@render/assets/tree/tree-texture-key.func';
import { treeGeometry, tuftDepth } from '@render/assets/tree/tree-geometry.func';
import { treeShapeVariant } from '@render/assets/tree/tree-variant.func';
import { climberVisual } from '@render/tests/kits/climbing-test-kit';
import { fallenBloomSize, flowerStemExtent } from '@render/assets/plant/flower-painter';
import { grainStalkExtent } from '@render/assets/plant/herbaceous-painter';
import { pulledRootSize, rootExtent } from '@render/assets/tree/root-painter';
import { TreeTextureFactory } from '@render/assets/tree/tree-texture-factory';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { barkTones } from '@render/assets/pixel-palette';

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

  it('draws the umbrella crown of the dragon tree for its grown state, as wide as the tree', () => {
    const dragon = visualOf('dracaena_tree');
    const drawn = generate(dragon);
    const geometry = treeGeometry(dragon, 'mature', tile);
    const canopy = drawn.get(treeCanopyKey(dragon.keyPrefix, 'mature'))!;

    expect(canopy.width).toBe(geometry.canopy.width);
    expect(canopy.height).toBe(geometry.canopy.height);
    expect(canopy.instructions).toBeGreaterThan(0);
    expect(drawn.has(treeTrunkKey(dragon.keyPrefix, 'mature'))).toBeTrue();
    expect(drawn.has(treeCanopyKey(dragon.keyPrefix, 'sapling'))).toBeTrue();
    expect([...drawn.keys()].some((key) => key.startsWith('fruit_'))).toBeFalse();
  });

  it('draws the column crown of the Italian cypress at the size of its canopy, and no fruit', () => {
    const cypress = visualOf('cypress_tree');
    const drawn = generate(cypress);
    (['sapling', 'young', 'mature'] as const).forEach((state) => {
      const geometry = treeGeometry(cypress, state, tile);
      const canopy = drawn.get(treeCanopyKey(cypress.keyPrefix, state))!;
      expect(canopy.width).toBe(geometry.canopy.width);
      expect(canopy.height).toBe(geometry.canopy.height);
      expect(canopy.instructions).toBeGreaterThan(0);
    });
    expect([...drawn.keys()].some((key) => key.startsWith('fruit_'))).toBeFalse();
  });

  it('gives a twisted trunk room for its bend, and paints an open (sparse) crown with fewer runs than a dense one', () => {
    const olive = visualOf('olive_tree');
    const straight = { ...olive, trunk: { ...olive.trunk, twisted: undefined }, canopy: { ...olive.canopy, sparse: undefined } };
    const twisted = generate(olive);
    const plain = generate(straight);
    const key = treeTrunkKey(olive.keyPrefix, 'mature');
    const crown = treeCanopyKey(olive.keyPrefix, 'mature');

    expect(twisted.get(key)!.width).toBeGreaterThan(plain.get(key)!.width);
    expect(twisted.get(key)!.height).toBe(plain.get(key)!.height);
    expect(twisted.get(crown)!.width).toBe(plain.get(crown)!.width);
    expect(twisted.get(crown)!.instructions).toBeGreaterThan(0);
    expect(twisted.get(crown)!.instructions).not.toBe(plain.get(crown)!.instructions);
  });

  it('paints the broad-leaf crown of the guava down to the ground for every variant, differently from round tufts', () => {
    const guava = visualOf('guava_tree');
    const drawn = generate(guava);
    const tufted = generate({ ...guava, canopy: { ...guava.canopy, broadLeaves: undefined }, trunk: { ...guava.trunk, lowBranches: undefined } });
    (['young', 'mature'] as const).forEach((state) => {
      for (let variant = 0; variant < RenderConfig.tree.shapeVariants; variant++) {
        const geometry = treeGeometry(guava, state, tile, treeShapeVariant(guava.keyPrefix, variant, RenderConfig.tree.shapeJitter));
        const crown = drawn.get(treeCanopyKey(guava.keyPrefix, state, variant))!;
        expect(crown.width).withContext(`${state} ${variant}`).toBe(geometry.canopy.width);
        expect(crown.height).withContext(`${state} ${variant}`).toBe(geometry.box.height);
        expect(crown.instructions).withContext(`${state} ${variant}`).toBeGreaterThan(0);
      }
    });
    const key = treeCanopyKey(guava.keyPrefix, 'mature');
    expect(drawn.get(key)!.height).toBeGreaterThan(tufted.get(key)!.height);
    expect(drawn.get(treeCanopyKey(guava.keyPrefix, 'sapling'))).toEqual(tufted.get(treeCanopyKey(guava.keyPrefix, 'sapling')));
  });

  it('paints a twig crown (apple) and its hanging boughs differently from round tufts, at the same size, with long limbs showing', () => {
    const apple = visualOf('apple_tree');
    const twiggy = generate(apple);
    const round = generate({ ...apple, canopy: { ...apple.canopy, twigLeaves: undefined } });
    const keys = [treeCanopyKey(apple.keyPrefix, 'mature'), treeCanopyKey(apple.keyPrefix, 'young'), treeBoughsKey(apple.keyPrefix, 'mature')];

    expect(apple.canopy.twigLeaves).toBeTrue();
    keys.forEach((key) => {
      expect(twiggy.get(key)!.width).withContext(key).toBe(round.get(key)!.width);
      expect(twiggy.get(key)!.height).withContext(key).toBe(round.get(key)!.height);
      // Every small leaf has its own rim, so a twig crown takes more runs of pixels than round tufts.
      expect(twiggy.get(key)!.instructions).withContext(key).toBeGreaterThan(round.get(key)!.instructions);
    });
    // The sapling keeps its own little twig.
    expect(twiggy.get(treeCanopyKey(apple.keyPrefix, 'sapling'))).toEqual(round.get(treeCanopyKey(apple.keyPrefix, 'sapling')));

    // Bark shows inside the crown, above the fork: the long limbs between the twigs.
    let last: PixelCanvas | null = null;
    const paint = PixelCanvas.prototype.paint;
    spyOn(PixelCanvas.prototype, 'paint').and.callFake(function (this: PixelCanvas, g: Graphics, scale?: number) {
      last = this;
      return paint.call(this, g, scale);
    });
    let crown: PixelCanvas | null = null;
    const draw = (_w: number, _h: number, fill: (g: Graphics) => void): Texture => {
      const g = new Graphics();
      last = null;
      fill(g);
      g.destroy();
      return Texture.EMPTY;
    };
    new TreeTextureFactory(draw, RenderConfig).createTree(apple, (key) => {
      if (key === keys[0]) crown = last;
    });
    const px = crown! as PixelCanvas;
    const bark = barkTones(apple.trunk.color);
    let limbs = 0;
    for (let y = Math.round(px.height * 0.3); y < Math.round(px.height * 0.7); y++) {
      for (let x = 0; x < px.width; x++) if ([bark.mid, bark.light, bark.shadow].includes(px.get(x, y))) limbs++;
    }
    expect(limbs).toBeGreaterThan(100);
  });

  it('narrows a tapered crown (pear) at the top and widens it low down, against the same crown without taper', () => {
    const pear = visualOf('pear_tree');
    const paint = PixelCanvas.prototype.paint;
    let last: PixelCanvas | null = null;
    spyOn(PixelCanvas.prototype, 'paint').and.callFake(function (this: PixelCanvas, g: Graphics, scale?: number) {
      last = this;
      return paint.call(this, g, scale);
    });
    const crownOf = (visual: TreeVisualDefinition): PixelCanvas => {
      let crown: PixelCanvas | null = null;
      const draw = (_w: number, _h: number, fill: (g: Graphics) => void): Texture => {
        const g = new Graphics();
        last = null;
        fill(g);
        g.destroy();
        return Texture.EMPTY;
      };
      new TreeTextureFactory(draw, RenderConfig).createTree(visual, (key) => {
        if (key === treeCanopyKey(visual.keyPrefix, 'mature')) crown = last;
      });
      return crown!;
    };
    // Mean width over a band of rows (fractions of the height), so a single twig poking out does not decide it.
    const widthAt = (px: PixelCanvas, from: number, to: number): number => {
      let sum = 0;
      let rows = 0;
      for (let y = Math.round(px.height * from); y <= Math.round(px.height * to); y++, rows++) {
        const filled = Array.from({ length: px.width }, (_, x) => x).filter((x) => px.filled(x, y));
        sum += filled.length ? filled[filled.length - 1] - filled[0] : 0;
      }
      return sum / rows;
    };
    const tapered = crownOf(pear);
    const dome = crownOf({ ...pear, canopy: { ...pear.canopy, taper: undefined } });

    expect(tapered.width).toBe(dome.width);
    expect(tapered.height).toBe(dome.height);
    const top = (px: PixelCanvas) => widthAt(px, 0.1, 0.3);
    const low = (px: PixelCanvas) => widthAt(px, 0.55, 0.75);
    expect(top(tapered)).toBeLessThan(top(dome) * 0.95);
    expect(low(tapered)).toBeGreaterThanOrEqual(low(dome));
    expect(top(tapered) / low(tapered)).toBeLessThan(top(dome) / low(dome) * 0.9);
  });

  it('paints a long-leaf crown (mango) and its hanging boughs differently from round tufts, at the same size', () => {
    const mango = visualOf('mango_tree');
    const tufted = { ...mango, canopy: { ...mango.canopy, longLeaves: undefined } };
    const long = generate(mango);
    const round = generate(tufted);
    const crown = treeCanopyKey(mango.keyPrefix, 'mature');
    const boughs = treeBoughsKey(mango.keyPrefix, 'mature');

    [crown, treeCanopyKey(mango.keyPrefix, 'young'), boughs].forEach((key) => {
      expect(long.get(key)!.width).withContext(key).toBe(round.get(key)!.width);
      expect(long.get(key)!.height).withContext(key).toBe(round.get(key)!.height);
      expect(long.get(key)!.instructions).withContext(key).toBeGreaterThan(0);
      expect(long.get(key)!.instructions).withContext(key).not.toBe(round.get(key)!.instructions);
    });
  });

  it('hangs the same compound leaves as the feathery crown on the boughs (longan), at the size of round-tufted boughs', () => {
    const longan = visualOf('longan_tree');
    const tufted = generate({ ...longan, canopy: { ...longan.canopy, pinnateLeaves: undefined } });
    const feathery = generate(longan);
    const boughs = treeBoughsKey(longan.keyPrefix, 'mature');

    expect(feathery.get(boughs)!.width).toBe(tufted.get(boughs)!.width);
    expect(feathery.get(boughs)!.height).toBe(tufted.get(boughs)!.height);
    // Every leaflet is drawn on its own, so the curtain takes more runs of pixels than round tufts, as the crown does.
    expect(feathery.get(boughs)!.instructions).toBeGreaterThan(tufted.get(boughs)!.instructions);
    expect(feathery.get(treeCanopyKey(longan.keyPrefix, 'mature'))!.instructions).toBeGreaterThan(tufted.get(treeCanopyKey(longan.keyPrefix, 'mature'))!.instructions);
  });

  it('paints a feathery crown (tamarind) differently from round tufts, at the same size, and stands a straight trunk where a plain one leans', () => {
    const tamarind = visualOf('tamarind_tree');
    const tufted = generate({ ...tamarind, canopy: { ...tamarind.canopy, pinnateLeaves: undefined } });
    const leaning = generate({ ...tamarind, trunk: { ...tamarind.trunk, straight: undefined } });
    const feathery = generate(tamarind);

    [treeCanopyKey(tamarind.keyPrefix, 'mature'), treeCanopyKey(tamarind.keyPrefix, 'young')].forEach((key) => {
      expect(feathery.get(key)!.width).withContext(key).toBe(tufted.get(key)!.width);
      expect(feathery.get(key)!.height).withContext(key).toBe(tufted.get(key)!.height);
      // Every leaflet is drawn on its own, so the crown takes far more runs of pixels than round tufts.
      expect(feathery.get(key)!.instructions).withContext(key).toBeGreaterThan(tufted.get(key)!.instructions);
    });
    const trunk = treeTrunkKey(tamarind.keyPrefix, 'mature');
    expect(feathery.get(trunk)!.width).toBe(leaning.get(trunk)!.width);
    expect(feathery.get(trunk)!.height).toBe(leaning.get(trunk)!.height);
    expect(feathery.has(treeBoughsKey(tamarind.keyPrefix, 'mature'))).toBeFalse();

    // How far the middle of the trunk wanders from row to row above its root flare, in grid px.
    let painted: PixelCanvas | undefined;
    spyOn(PixelCanvas.prototype, 'paint').and.callFake(function (this: PixelCanvas) {
      painted = this;
    });
    const trunkCanvas = (visual: TreeVisualDefinition): PixelCanvas => {
      const canvases = new Map<string, PixelCanvas>();
      const draw = (_width: number, _height: number, paint: (g: Graphics) => void): Texture => {
        painted = undefined;
        const g = new Graphics();
        paint(g);
        g.destroy();
        return Texture.EMPTY;
      };
      new TreeTextureFactory(draw, RenderConfig).createTree(visual, (key) => painted && canvases.set(key, painted));
      return canvases.get(trunk)!;
    };
    const wander = (px: PixelCanvas): number => {
      const centres: number[] = [];
      for (let y = 0; y < px.height * 0.55; y++) {
        const filled = Array.from({ length: px.width }, (_, x) => x).filter((x) => px.filled(x, y));
        if (filled.length) centres.push((filled[0] + filled[filled.length - 1]) / 2);
      }
      return Math.max(...centres) - Math.min(...centres);
    };
    expect(wander(trunkCanvas(tamarind))).toBeLessThanOrEqual(1);
    expect(wander(trunkCanvas({ ...tamarind, trunk: { ...tamarind.trunk, straight: undefined } }))).toBeGreaterThanOrEqual(2);
  });

  it('ends every limb under an open (sparse) crown in leaves, so no branch is left bare (avocado, olive)', () => {
    // Tips of the limbs under the crown, as fractions of the canopy texture (UNDER_LIMBS in the factory).
    const tips = [[0.18, 0.74], [0.82, 0.74], [0.34, 0.62], [0.66, 0.62]];
    const paint = PixelCanvas.prototype.paint;
    let last: PixelCanvas | null = null;
    spyOn(PixelCanvas.prototype, 'paint').and.callFake(function (this: PixelCanvas, g: Graphics, scale?: number) {
      last = this;
      return paint.call(this, g, scale);
    });
    for (const id of ['avocado_tree', 'olive_tree']) {
      const visual = visualOf(id);
      const crown = treeCanopyKey(visual.keyPrefix, 'mature');
      let canvas: PixelCanvas | null = null;
      const draw = (_w: number, _h: number, fill: (g: Graphics) => void): Texture => {
        const g = new Graphics();
        last = null;
        fill(g);
        g.destroy();
        return Texture.EMPTY;
      };
      new TreeTextureFactory(draw, RenderConfig).createTree(visual, (key) => {
        if (key === crown) canvas = last;
      });
      const bark = Object.values(barkTones(visual.trunk.color));
      const px = canvas!;

      expect(visual.canopy.sparse).withContext(id).toBeTrue();
      tips.forEach(([tx, ty]) => {
        const x = Math.round(px.width * tx);
        const y = Math.round(px.height * ty);
        expect(px.filled(x, y)).withContext(`${id} ${tx},${ty}`).toBeTrue();
        expect(bark).withContext(`${id} ${tx},${ty}`).not.toContain(px.get(x, y));
      });
    }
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

  it('draws the mature crown of a tree with a leafColor again in that season, in the same shape, and of no other tree', () => {
    const apple = visualOf('apple_tree');
    const drawn = generate(apple);
    for (let variant = 0; variant < RenderConfig.tree.shapeVariants; variant++) {
      const crown = drawn.get(treeCanopyKey(apple.keyPrefix, 'mature', variant));
      expect(crown).toBeDefined();
      expect(drawn.get(treeCanopySeasonKey(apple.keyPrefix, 'mature', 'autumn', variant))).toEqual(crown);
      expect(drawn.get(treeBoughsSeasonKey(apple.keyPrefix, 'mature', 'autumn', variant))).toEqual(drawn.get(treeBoughsKey(apple.keyPrefix, 'mature', variant)));
    }
    expect(drawn.has(treeCanopySeasonKey(apple.keyPrefix, 'young', 'autumn'))).toBeFalse();
    expect([...generate(visualOf('orange_tree')).keys()].some((key) => key.includes('autumn'))).toBeFalse();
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

  it('draws every tulip look again in each extra bloom colour, under its own fruit id', () => {
    const tulip = visualOf('tulip');
    const drawn = generate(tulip);
    const colours = tulip.bloom!.variantColors!;

    expect(colours.length).toBeGreaterThan(1);
    colours.forEach((_, i) => {
      const id = bloomVariantId(tulip.fruit!.fruitId, i + 1);
      (['unripe', 'ripe', 'fallen'] as const).forEach((level) => expect(drawn.has(fruitKey(id, level))).withContext(`${id} ${level}`).toBeTrue());
      tulip.fruit!.slots.filter((slot) => Math.round(slot.tilt ?? 0) !== 0).forEach((slot) => expect(drawn.has(fruitKey(id, 'ripe', slot.tilt!))).toBeTrue());
    });
    expect(bloomVariantId('tulip', 0)).toBe('tulip');
    expect(drawn.has(fruitKey(bloomVariantId('tulip', colours.length + 1), 'ripe'))).toBeFalse();
  });

  it('draws a withered woody tree at its box size, with grain and cracks along the dead limbs', () => {
    const apple = visualOf('apple_tree');
    const withered = generate(apple).get(treeTrunkKey(apple.keyPrefix, 'withered'))!;

    expect(withered).toEqual(jasmine.objectContaining(treeGeometry(apple, 'withered', tile).box));
    expect(withered.instructions).toBeGreaterThan(700);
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

  it('draws mangoes leaning, taller than wide at every ripeness, growing as they ripen, and a fallen mango wider than tall', () => {
    const drawn = generate(visualOf('mango_tree'));
    const sizes = (['unripe', 'ripening', 'ripe'] as const).map((level) => drawn.get(fruitKey('mango', level))!);
    const fallen = drawn.get(fruitKey('mango', 'fallen'))!;

    sizes.forEach((fruit) => {
      expect(fruit.height).toBeGreaterThan(fruit.width);
      expect(fruit.instructions).toBeGreaterThan(0);
    });
    expect(sizes[2].width).toBeGreaterThan(sizes[0].width);
    expect(fallen.width).toBeGreaterThan(fallen.height);
    expect(fallen.instructions).toBeGreaterThan(0);
  });

  it('draws coconuts wider than tall, with husk fibres a plain round fruit lacks', () => {
    const drawn = generate(visualOf('coconut_tree'));
    const ripe = drawn.get(fruitKey('coconut', 'ripe'))!;
    const apple = generate(visualOf('apple_tree')).get(fruitKey('apple', 'ripe'))!;

    expect(ripe.width).toBeGreaterThan(ripe.height);
    expect(ripe.instructions).toBeGreaterThan(apple.instructions);
    expect(drawn.has(fruitKey('coconut', 'fallen'))).toBeTrue();
  });

  it('draws hairy rambutans round under a stem, ringed with spines that make them wider and far more detailed than a plain round fruit of the same size', () => {
    const rambutan = visualOf('rambutan_tree');
    const round = { ...rambutan, fruit: { ...rambutan.fruit!, shape: 'round' as const } };
    const drawn = generate(rambutan);
    const plain = generate(round);

    const sizes = (['unripe', 'ripening', 'ripe'] as const).map((level) => {
      const fruit = drawn.get(fruitKey('rambutan', level))!;
      const apple = plain.get(fruitKey('rambutan', level))!;
      expect(fruit.height).withContext(level).toBe(fruit.width + 1);
      expect(fruit.width).withContext(level).toBeGreaterThan(apple.width);
      expect(fruit.instructions).withContext(level).toBeGreaterThan(apple.instructions);
      return fruit.width;
    });
    expect(sizes[2]).toBeGreaterThan(sizes[0]);
    const fallen = drawn.get(fruitKey('rambutan', 'fallen'))!;
    expect(fallen.width).toBeGreaterThan(fallen.height);
    expect(fallen.instructions).toBeGreaterThan(plain.get(fruitKey('rambutan', 'fallen'))!.instructions);
  });

  it('draws durians taller than wide when hanging, wider than tall when fallen, with far more detail than a plain round fruit', () => {
    const drawn = generate(visualOf('durian_tree'));
    const apple = generate(visualOf('apple_tree')).get(fruitKey('apple', 'ripe'))!;

    (['unripe', 'ripening', 'ripe'] as const).forEach((level) => {
      const fruit = drawn.get(fruitKey('durian', level))!;
      expect(fruit.height).withContext(level).toBeGreaterThan(fruit.width);
    });
    expect(drawn.get(fruitKey('durian', 'ripe'))!.instructions).toBeGreaterThan(apple.instructions);
    const fallen = drawn.get(fruitKey('durian', 'fallen'))!;
    expect(fallen.width).toBeGreaterThan(fallen.height);
  });

  it('draws tamarind pods as a chain of beads: taller than wide when hanging, wider than tall when fallen, longer and more detailed than a round fruit', () => {
    const drawn = generate(visualOf('tamarind_tree'));
    const apple = generate(visualOf('apple_tree')).get(fruitKey('apple', 'ripe'))!;

    (['unripe', 'ripening', 'ripe'] as const).forEach((level) => {
      const pod = drawn.get(fruitKey('tamarind', level))!;
      expect(pod.height).withContext(level).toBeGreaterThan(pod.width * 2);
    });
    const ripe = drawn.get(fruitKey('tamarind', 'ripe'))!;
    expect(ripe.height).toBeGreaterThan(apple.height);
    expect(ripe.instructions).toBeGreaterThan(apple.instructions);
    const fallen = drawn.get(fruitKey('tamarind', 'fallen'))!;
    expect(fallen.width).toBeGreaterThan(fallen.height * 2);
  });

  it('draws the rice plant as a tuft of blades that fills out as it grows and slumps when withered', () => {
    const visual = visualOf('rice_plant');
    const drawn = generate(visual);
    const geometry = treeGeometry(visual, 'mature', tile);
    const blades = (state: string) => drawn.get(treeCanopyKey(visual.keyPrefix, state as never))!.instructions;

    expect(drawn.get(treeCanopyKey(visual.keyPrefix, 'mature'))).toEqual(jasmine.objectContaining(geometry.canopy));
    // The front row of the clump is rooted on the ground before the plant's foot.
    expect(geometry.canopyBase.y).toBeGreaterThan(0);
    expect(blades('sapling')).toBeLessThan(blades('young'));
    expect(blades('young')).toBeLessThan(blades('mature'));
    expect(drawn.get(treeTrunkKey(visual.keyPrefix, 'withered'))).toEqual(jasmine.objectContaining(treeGeometry(visual, 'withered', tile).box));
  });

  it('draws one whole grain stalk per slot tilt, sized from its curve with the root at the centre, and a fallen ear lying flat', () => {
    const visual = visualOf('rice_plant');
    const drawn = generate(visual);
    const { scale, slots } = visual.fruit!;
    const size = Math.round(tile * RenderConfig.tree.appleSizeByRipeness.ripe * scale);
    const fallen = drawn.get(fruitKey('rice', 'fallen'))!;

    expect(fallen.width).toBeGreaterThan(fallen.height);
    slots.forEach((slot) => {
      (['unripe', 'ripening', 'ripe'] as const).forEach((level) => expect(drawn.has(fruitKey('rice', level, slot.tilt))).withContext(`${level} ${slot.tilt}`).toBeTrue());
      const stalk = drawn.get(fruitKey('rice', 'ripe', slot.tilt))!;
      expect(stalk).toEqual(jasmine.objectContaining(grainStalkExtent(size, slot.tilt!)));
      // The middle stalk stands well above the leaves; the outer ones arch over at about the height of the leaf tips. The leaves' own height leaves out the depth of the clump.
      const { width, height } = treeGeometry(visual, 'mature', tile).canopy;
      const leaves = height - tuftDepth(visual, width);
      expect(stalk.height / 2).toBeGreaterThan(leaves * (Math.abs(slot.tilt!) < 5 ? 1.3 : 0.9));
    });
  });

  it('draws the tomato plant as a vine tied to a pole, whose foliage fills out as it grows', () => {
    const visual = visualOf('tomato_plant') as ClimbingVisualDefinition;
    const drawn = generate(visual);
    const leaves = (state: string) => drawn.get(treeCanopyKey(visual.keyPrefix, state as never))!.instructions;
    const frame = supportFrame(visual, tile);

    expect(drawn.get(treeSupportKey(visual.keyPrefix))).toEqual(jasmine.objectContaining({ width: frame.width, height: frame.height }));
    (['sapling', 'young', 'mature'] as const).forEach((state) => {
      expect(drawn.get(treeTrunkKey(visual.keyPrefix, state))!.height).toBe(climbHeight(visual, state, tile));
      expect(drawn.get(treeCanopyKey(visual.keyPrefix, state))).toEqual(jasmine.objectContaining(treeGeometry(visual, state, tile).canopy));
    });
    expect(leaves('sapling')).toBeLessThan(leaves('young'));
    expect(leaves('young')).toBeLessThan(leaves('mature'));
    expect(drawn.has(treeFlowerKey(visual.keyPrefix))).toBeTrue();
    expect(drawn.has(fruitKey('tomato', 'fallen'))).toBeTrue();
  });

  it('draws one support for all stages of a climber, and a withered plant for each height it can die at', () => {
    const visual = visualOf('tomato_plant');
    const drawn = generate(visual);
    const withered = (['sapling', 'young', 'mature'] as const).map((stage) => drawn.get(treeWitheredKey(visual.keyPrefix, stage))!);

    expect([...drawn.keys()].filter((key) => key.includes('support'))).toEqual([treeSupportKey(visual.keyPrefix)]);
    expect(withered[0].height).toBeLessThan(withered[1].height);
    expect(withered[1].height).toBeLessThan(withered[2].height);
    expect(drawn.get(treeTrunkKey(visual.keyPrefix, 'withered'))).toEqual(withered[2]);
  });

  it('draws leaves over the fruit only where the data asks for them', () => {
    const front = (frontRatio: number) => {
      const visual = climberVisual({ leaf: { count: 20, frontRatio } });
      return generate(visual).get(treeFrontKey(visual.keyPrefix, 'mature'));
    };
    expect(front(0)).toBeUndefined();
    expect(front(0.2)!.instructions).toBeGreaterThan(0);
    expect(generate(visualOf('apple_tree')).has(treeFrontKey('tree_apple', 'mature'))).toBeFalse();
  });

  it('draws autumn leaves, for the mature plant only, where the data asks for them', () => {
    const seasonKeys = (autumnColor: boolean, frontRatio = 0.2) =>
      [...generate(climberVisual({ autumnColor, leaf: { count: 20, frontRatio } })).keys()].filter((key) => key.endsWith('_autumn'));
    const canopy = treeCanopySeasonKey('tree_test_vine', 'mature', 'autumn');

    expect(seasonKeys(true).sort()).toEqual([canopy, treeFrontSeasonKey('tree_test_vine', 'mature', 'autumn')].sort());
    expect(seasonKeys(true, 0)).toEqual([canopy]);
    expect(seasonKeys(false)).toEqual([]);
  });

  it('draws the long fruit of climbers once per slot tilt', () => {
    const slots = [{ x: -0.4, y: 0.2, tilt: 8 }, { x: 0.4, y: 0.4, tilt: -6 }];
    const keys = (shape: string) => [...generate(climberVisual({ fruit: { shape, slots, maxVisible: 2 } })).keys()];
    (['pod', 'cylinder', 'gourd', 'cluster'] as const).forEach((shape) => [8, -6].forEach((tilt) => expect(keys(shape)).toContain(fruitKey('test', 'ripe', tilt))));
    (['round', 'melon', 'dragon', 'passion'] as const).forEach((shape) => expect(keys(shape)).not.toContain(fruitKey('test', 'ripe', 8)));
  });

  it('draws a climbing cactus: stems on the post, hanging stems for leaves, and the same withered', () => {
    const visual = climberVisual({ support: { kind: 'post_ring', material: 'concrete' }, leaf: { shape: 'rib', count: 9, lobes: 3 }, fruit: { shape: 'dragon' }, flower: { shape: 'bloom', color: '#fbf6e6' } });
    const drawn = generate(visual);

    (['sapling', 'young', 'mature'] as const).forEach((state) => {
      expect(drawn.get(treeTrunkKey(visual.keyPrefix, state))!.instructions).toBeGreaterThan(0);
      expect(drawn.get(treeCanopyKey(visual.keyPrefix, state))!.instructions).toBeGreaterThan(0);
      expect(drawn.get(treeWitheredKey(visual.keyPrefix, state))!.instructions).toBeGreaterThan(0);
    });
    expect(drawn.get(treeFrontKey(visual.keyPrefix, 'mature'))!.instructions).toBeGreaterThan(0);
  });

  it('keeps every fruit of the tomato plant clear of its pole', () => {
    const visual = visualOf('tomato_plant') as ClimbingVisualDefinition;
    const { fruit } = visual;
    const half = generate(visual).get(fruitKey('tomato', 'ripe'))!.width / 2;
    fruit!.slots.forEach((slot) => expect(Math.abs(slot.x) * tile).toBeGreaterThanOrEqual(supportFrame(visual, tile).postWidth / 2 + half));
  });

  it('draws dragon fruit taller than wide, upright whatever the slot tilt, and clear of the thick post', () => {
    const visual = visualOf('dragon_fruit_plant') as ClimbingVisualDefinition;
    const drawn = generate(visual);
    const ripe = drawn.get(fruitKey('dragon_fruit', 'ripe'))!;

    expect(ripe.height).toBeGreaterThan(ripe.width);
    expect([...drawn.keys()].some((key) => /_t-?\d+$/.test(key))).toBeFalse();
    visual.fruit!.slots.forEach((slot) => expect(Math.abs(slot.x) * tile).toBeGreaterThanOrEqual(supportFrame(visual, tile).postWidth / 2 + ripe.width / 2));
  });

  it('draws the cucumber leaning for every slot tilt, and between the posts of its trellis', () => {
    const visual = visualOf('cucumber_vine') as ClimbingVisualDefinition;
    const drawn = generate(visual);
    const { span, postWidth } = supportFrame(visual, tile);

    visual.fruit!.slots.forEach((slot) => {
      const ripe = drawn.get(fruitKey('cucumber', 'ripe', slot.tilt))!;
      expect(ripe).withContext(`tilt ${slot.tilt}`).toBeDefined();
      expect(Math.abs(slot.x) * tile + ripe.width / 2).toBeLessThanOrEqual(span - postWidth / 2);
    });
  });

  it('draws the tulip leaves from the ground at the canopy size, with leaves in front of the stems once there are three', () => {
    const visual = visualOf('tulip');
    const drawn = generate(visual);

    (['sapling', 'young', 'mature'] as const).forEach((state) => {
      const geometry = treeGeometry(visual, state, tile);
      expect(geometry.canopyBase.y).toBe(0);
      expect(geometry.canopy.height).toBe(geometry.box.height);
      expect(drawn.get(treeCanopyKey(visual.keyPrefix, state))).toEqual(jasmine.objectContaining(geometry.canopy));
    });
    (['young', 'mature'] as const).forEach((state) => expect(drawn.get(treeFrontKey(visual.keyPrefix, state))).toEqual(jasmine.objectContaining(treeGeometry(visual, state, tile).canopy)));
    expect(drawn.has(treeFrontKey(visual.keyPrefix, 'sapling'))).toBeFalse();
    expect(drawn.get(treeTrunkKey(visual.keyPrefix, 'withered'))).toEqual(jasmine.objectContaining(treeGeometry(visual, 'withered', tile).box));
  });

  it('draws one whole tulip per slot tilt and ripeness, sized from its stem, and a picked one lying flat', () => {
    const visual = visualOf('tulip');
    const drawn = generate(visual);
    const { fruitId, slots } = visual.fruit!;
    const stem = { size: 9, stalk: visual.trunk.height * tile, thickness: visual.trunk.width * tile };

    (['unripe', 'ripening', 'ripe'] as const).forEach((level) =>
      [0, ...slots.map((slot) => slot.tilt!)].forEach((lean) => expect(drawn.get(fruitKey(fruitId, level, lean))).toEqual(jasmine.objectContaining(flowerStemExtent({ ...stem, lean }, 'cup', level)))),
    );
    const fallen = drawn.get(fruitKey(fruitId, 'fallen'))!;
    expect(fallen).toEqual(jasmine.objectContaining(fallenBloomSize('cup', 9)));
    expect(fallen.width).toBeGreaterThan(fallen.height);
  });

  it('draws the radish leaves from the ground with no front part, so the root stands in front of them all', () => {
    const visual = visualOf('white_radish');
    const drawn = generate(visual);

    (['sapling', 'young', 'mature'] as const).forEach((state) => {
      expect(drawn.get(treeCanopyKey(visual.keyPrefix, state))).toEqual(jasmine.objectContaining(treeGeometry(visual, state, tile).canopy));
      expect(drawn.has(treeFrontKey(visual.keyPrefix, state))).withContext(state).toBeFalse();
    });
    expect(drawn.get(treeTrunkKey(visual.keyPrefix, 'withered'))).toEqual(jasmine.objectContaining(treeGeometry(visual, 'withered', tile).box));
  });

  it('draws the potato as leafy herb stems standing on the ground, with grass at its foot and oval tubers', () => {
    const visual = visualOf('potato_plant');
    const drawn = generate(visual);

    (['sapling', 'young', 'mature'] as const).forEach((state) => {
      const g = treeGeometry(visual, state, tile);
      expect(drawn.get(treeCanopyKey(visual.keyPrefix, state))).withContext(state).toEqual(jasmine.objectContaining(g.canopy));
      expect(g.canopy.height).withContext(state).toBe(g.box.height);
      expect(drawn.get(treeTrunkKey(visual.keyPrefix, state))!.height).withContext(state).toBe(g.trunk.height);
      expect(drawn.has(treeFrontKey(visual.keyPrefix, state))).withContext(state).toBeFalse();
    });
    const d = Math.max(4, Math.round(tile * RenderConfig.tree.appleSizeByRipeness.ripe * visual.fruit!.scale));
    expect(drawn.get(fruitKey(visual.fruit!.fruitId, 'ripe'))).toEqual(jasmine.objectContaining(rootExtent('tuber', d, 'ripe')));
    expect(drawn.get(treeTrunkKey(visual.keyPrefix, 'withered'))).toEqual(jasmine.objectContaining(treeGeometry(visual, 'withered', tile).box));
  });

  it('draws one standing root per ripeness, sized from the fruit size, and a pulled one lying flat', () => {
    const visual = visualOf('white_radish');
    const drawn = generate(visual);
    const { fruitId, scale } = visual.fruit!;
    const sizes = RenderConfig.tree.appleSizeByRipeness;

    (['unripe', 'ripening', 'ripe'] as const).forEach((level) => {
      const d = Math.max(4, Math.round(tile * sizes[level] * scale));
      expect(drawn.get(fruitKey(fruitId, level))).toEqual(jasmine.objectContaining(rootExtent('taproot', d, level)));
    });
    const fallen = drawn.get(fruitKey(fruitId, 'fallen'))!;
    expect(fallen).toEqual(jasmine.objectContaining(pulledRootSize('taproot', Math.max(4, Math.round(tile * sizes.ripe * scale)))));
    expect(fallen.width).toBeGreaterThan(fallen.height);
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

  it('draws the durian cone canopy at the canopy size, laid out differently from the same crown as a round blob', () => {
    const durian = visualOf('durian_tree');
    const round = { ...durian, canopy: { ...durian.canopy, shape: 'round' as const } };
    const key = treeCanopyKey(durian.keyPrefix, 'mature');

    expect(durian.canopy.shape).toBe('cone');
    expect(generate(durian).get(key)).toEqual(jasmine.objectContaining(treeGeometry(durian, 'mature', tile).canopy));
    expect(generate(durian).get(key)!.instructions).not.toBe(generate(round).get(key)!.instructions);
  });

  it('keeps the apple tree on the woody trunk and blob canopy', () => {
    const apple = visualOf('apple_tree');

    expect(apple.trunk.style).toBe('woody');
    expect(apple.canopy.shape).toBe('round');
    expect(apple.fruit!.shape).toBe('round');
  });
});
