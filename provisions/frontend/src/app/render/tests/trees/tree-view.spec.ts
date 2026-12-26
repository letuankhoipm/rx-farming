import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { Texture, TextureSource } from 'pixi.js';
import { TextureProvider } from '@render/core/texture-provider';
import { ObjectPool } from '@render/core/object-pool';
import { FruitSprite } from '@render/trees/fruit-sprite';
import { fruitKey, treeBoughsKey, treeBoughsSeasonKey, treeCanopyKey, treeCanopySeasonKey } from '@render/assets/tree/tree-texture-key.func';
import { treeGeometry } from '@render/assets/tree/tree-geometry.func';
import { treeShapeVariant, treeVariantIndex } from '@render/assets/tree/tree-variant.func';
import { TreeView } from '@render/trees/tree-view';
import { createTreeKit, registerTreePlaceholders } from '@render/tests/kits/trees-test-kit';
import { rootLeafLift } from '@render/assets/tree/root-painter';

describe('TreeView', () => {
  function setup(options?: Parameters<typeof createTreeKit>[0]) {
    const kit = createTreeKit(options);
    const fruitPool = new ObjectPool<FruitSprite>(
      () => new FruitSprite(kit.tweens, kit.textures, kit.ctx.config),
      (f) => f.resetState(),
      (f) => f.destroy(),
    );
    const make = (x = 1, y = 2) => {
      const view = new TreeView(kit.ctx, fruitPool);
      view.bind(kit.visual, x, y);
      return view;
    };
    return { ...kit, fruitPool, make };
  }

  it('does not take pointer events (hit-testing stays on the tile)', () => {
    expect(setup().make().eventMode).toBe('none');
  });

  it('draws trunk and canopy from the per-state keys, and fruiting reuses the mature textures', () => {
    const t = setup();
    const get = spyOn(t.textures, 'get').and.callThrough();
    const view = t.make();
    for (const state of ['sapling', 'young', 'mature', 'fruiting'] as const) view.setState(state);
    const keys = get.calls.allArgs().map(([k]) => k);
    expect(keys).toContain('tree_apple_trunk_sapling');
    expect(keys).toContain('tree_apple_canopy_young');
    expect(keys.filter((k) => k === 'tree_apple_trunk_mature').length).toBe(2);
  });

  it('hangs the boughs in the swaying crown behind the canopy, on the ground, tinted like the canopy (mature only)', () => {
    const t = setup();
    const view = t.make();
    view.setState('young');
    expect(view.boughs.visible).toBeFalse();

    view.setState('fruiting');
    const geometry = view.geometry!;
    expect(view.boughs.visible).toBeTrue();
    expect(view.boughs.parent).toBe(view.crown);
    expect(view.crown.getChildIndex(view.boughs)).toBeLessThan(view.crown.getChildIndex(view.canopy));
    expect(view.crown.y + view.boughs.y).toBe(0);
    expect(view.crown.x + view.boughs.x).toBe(0);
    expect(view.boughs.tint).toBe(view.canopy.tint);

    view.setFoliageTint(0x123456);
    expect(view.boughs.tint).toBe(0x123456);
    expect(view.canopy.tint).toBe(0x123456);

    view.setState('withered');
    expect(view.boughs.visible).toBeFalse();
  });

  describe('shape variants', () => {
    const variantSetup = () => {
      const t = setup();
      const count = t.ctx.config.tree.shapeVariants;
      for (let v = 1; v < count; v++) {
        (['sapling', 'young', 'mature'] as const).forEach((state) => t.textures.registerPlaceholder(treeCanopyKey(t.visual.keyPrefix, state, v), Texture.WHITE));
        t.textures.registerPlaceholder(treeBoughsKey(t.visual.keyPrefix, 'mature', v), Texture.WHITE);
      }
      // A planting day whose variant is not the species' own shape.
      const day = Array.from({ length: 50 }, (_, d) => d + 1).find((d) => treeVariantIndex(t.ctx.config.worldSeed, 1, 2, d, count) > 0)!;
      const variant = treeVariantIndex(t.ctx.config.worldSeed, 1, 2, day, count);
      return { t, day, variant };
    };

    it("draws the tree's own variant canopy at the variant size", () => {
      const { t, day, variant } = variantSetup();
      const get = spyOn(t.textures, 'get').and.callThrough();
      const view = new TreeView(t.ctx, t.fruitPool);
      view.bind(t.visual, 1, 2, day);
      view.setState('fruiting');

      const keys = get.calls.allArgs().map(([k]) => k);
      expect(keys).toContain(treeCanopyKey(t.visual.keyPrefix, 'mature', variant));
      expect(keys).toContain(treeBoughsKey(t.visual.keyPrefix, 'mature', variant));
      const shape = treeShapeVariant(t.visual.keyPrefix, variant, t.ctx.config.tree.shapeJitter);
      expect(view.geometry).toEqual(treeGeometry(t.visual, 'mature', t.ctx.config.tree.unitPx, shape));
      expect(view.fruitCount).toBe(t.visual.fruit!.maxVisible);
    });

    it('keeps the variant as the tree grows, and lets a tree planted on another day pick again', () => {
      const { t, day } = variantSetup();
      const view = new TreeView(t.ctx, t.fruitPool);
      view.bind(t.visual, 1, 2, day);
      view.setState('young');
      const young = view.geometry!;
      view.setState('young');
      expect(view.geometry).toEqual(young);

      const widths = new Set<number>();
      for (let d = 1; d <= 30; d++) {
        view.bind(t.visual, 1, 2, d);
        view.setState('mature');
        widths.add(view.geometry!.canopy.width);
      }
      expect(widths.size).toBeGreaterThan(1);
    });

    it('falls back to the species shape when the variant texture is missing', () => {
      const t = setup();
      const view = t.make();
      view.bind(t.visual, 1, 2, 7);
      view.setState('mature');
      expect(view.geometry).toEqual(treeGeometry(t.visual, 'mature', t.ctx.config.tree.unitPx));
    });
  });

  it('a withered tree shows only the bare-branch trunk texture and no apples', () => {
    const t = setup();
    const view = t.make();
    view.setState('fruiting');
    view.setState('withered');
    expect(view.canopy.visible).toBeFalse();
    expect(view.fruitCount).toBe(0);
  });

  it('uses the leaning fruit texture of a slot tilt when it exists, the upright one otherwise, and never rotates', () => {
    const t = setup();
    const fruit = t.visual.fruit!;
    const slots = fruit.slots.map((s, i) => ({ ...s, tilt: i === 0 ? 30 : i === 1 ? -20 : undefined }));
    t.textures.registerPlaceholder(fruitKey(fruit.fruitId, 'ripe', 30), Texture.WHITE);
    const get = spyOn(t.textures, 'get').and.callThrough();
    const view = new TreeView(t.ctx, t.fruitPool);
    view.bind({ ...t.visual, fruit: { ...fruit, maxVisible: slots.length, slots } }, 1, 2);
    view.setState('fruiting', undefined, slots.length);
    const keys = get.calls.allArgs().map(([key]) => key).filter((k) => k.startsWith('fruit_'));

    expect(keys.filter((k) => k === fruitKey(fruit.fruitId, 'ripe', 30)).length).toBe(1);
    expect(keys).not.toContain(fruitKey(fruit.fruitId, 'ripe', -20));
    expect((view.fruits.children as FruitSprite[]).every((f) => f.rotation === 0)).toBeTrue();
  });

  it('shows 0..maxVisible apples and never more', () => {
    const t = setup();
    const view = t.make();
    const max = t.visual.fruit!.maxVisible;
    for (let n = 0; n <= max + 3; n++) {
      view.setState('fruiting', undefined, n);
      expect(view.fruitCount).toBe(Math.min(n, max));
      expect(view.fruits.children.length).toBe(Math.min(n, max));
    }
  });

  it('fills grain stalk slots in data order, so a fan listed centre first stays even for any count', () => {
    const t = setup();
    const fruit = t.visual.fruit!;
    const slots = [2, -13, 13, -6, 6].map((tilt) => ({ x: tilt / 100, y: 1, tilt }));
    slots.forEach(({ tilt }) => t.textures.registerPlaceholder(fruitKey(fruit.fruitId, 'ripe', tilt), Texture.WHITE));
    const get = spyOn(t.textures, 'get').and.callThrough();
    for (const tile of [1, 2, 3]) {
      get.calls.reset();
      const view = new TreeView(t.ctx, t.fruitPool);
      view.bind({ ...t.visual, fruit: { ...fruit, shape: 'stalk', maxVisible: slots.length, slots } }, tile, 2);
      view.setState('fruiting', undefined, 3);
      const leaning = get.calls.allArgs().map(([key]) => key).filter((key) => /^fruit_.*_t-?\d+$/.test(key));

      expect(leaning).toEqual([2, -13, 13].map((tilt) => fruitKey(fruit.fruitId, 'ripe', tilt)));
    }
  });

  it('shows buds on a flower plant until it blooms, rooted on the ground at every size, then open flowers', () => {
    const t = setup();
    const visual = new CropRegistry([...DEFAULT_CROPS]).get('tulip')!.visual!;
    const view = new TreeView(t.ctx, t.fruitPool);
    view.bind(visual, 1, 2);
    const root = () => view.fruitSprites.map((sprite) => view.crown.y + sprite.y);
    // The rows of a clump stand behind one another, the first one on the foot of the plant.
    const expectRooted = (state: string) => root().forEach((y) => {
      expect(y).withContext(state).toBeGreaterThan(-14);
      expect(y).withContext(state).toBeLessThan(3);
    });

    view.setState('sapling');
    expect(view.fruitCount).toBe(0);
    for (const state of ['young', 'mature'] as const) {
      view.setState(state);
      expect(view.fruitSprites.map((sprite) => sprite.ripeness)).withContext(state).toEqual(Array(8).fill('unripe'));
      expectRooted(state);
    }
    view.setState('fruiting', undefined, 12);
    expect(view.fruitSprites.map((sprite) => sprite.ripeness)).toEqual(Array(12).fill('ripe'));
    expectRooted('fruiting');
    view.setState('withered');
    expect(view.fruitCount).toBe(0);
  });

  it('shows a small root on a young radish, the ripe root once it can be pulled, standing on the ground at its foot', () => {
    const t = setup();
    const visual = new CropRegistry([...DEFAULT_CROPS]).get('white_radish')!.visual!;
    const view = new TreeView(t.ctx, t.fruitPool);
    view.bind(visual, 1, 2);
    const foot = () => view.fruitSprites.map((sprite) => view.crown.y + sprite.y);

    view.setState('sapling');
    expect(view.fruitCount).toBe(0);
    for (const state of ['young', 'mature'] as const) {
      view.setState(state);
      expect(view.fruitSprites.map((sprite) => sprite.ripeness)).withContext(state).toEqual(['unripe']);
      foot().forEach((y) => expect(Math.abs(y)).withContext(state).toBeLessThan(3));
    }
    view.setState('fruiting', undefined, 1);
    expect(view.fruitSprites.map((sprite) => sprite.ripeness)).toEqual(['ripe']);
    foot().forEach((y) => expect(Math.abs(y)).toBeLessThan(3));
    view.setState('withered');
    expect(view.fruitCount).toBe(0);
  });

  it('raises the radish leaves onto the crown of the root they grow from, higher once the root is ripe', () => {
    const t = setup();
    const visual = new CropRegistry([...DEFAULT_CROPS]).get('white_radish')!.visual!;
    const sized = (height: number) => new Texture({ source: new TextureSource({ width: 12, height }) });
    t.textures.registerPlaceholder(fruitKey('white_radish', 'unripe'), sized(14));
    t.textures.registerPlaceholder(fruitKey('white_radish', 'ripe'), sized(40));
    const view = new TreeView(t.ctx, t.fruitPool);
    view.bind(visual, 1, 2);

    view.setState('sapling');
    expect(view.canopy.y).toBe(0);
    view.setState('young');
    expect(view.canopy.y).toBe(-rootLeafLift(14));
    view.setState('fruiting', undefined, 1);
    expect(view.canopy.y).toBe(-rootLeafLift(40));
    expect(view.canopy.y).toBeLessThan(-rootLeafLift(14));
    view.setState('withered');
    expect(view.canopy.y).toBe(0);
  });

  it('keeps the canopy of other plants on its base', () => {
    const view = setup().make();
    view.setState('fruiting');
    expect(view.canopy.y).toBe(0);
  });

  it('draws every bloom of a plant in the one colour it was planted with, and a missing colour as the plant\'s own', () => {
    const t = setup();
    const visual = new CropRegistry([...DEFAULT_CROPS]).get('tulip')!.visual!;
    registerTreePlaceholders(t.textures, visual);
    const get = spyOn(t.textures, 'get').and.callThrough();
    const looks = (colorIndex: number): string[] => {
      get.calls.reset();
      const view = new TreeView(t.ctx, t.fruitPool);
      view.bind(visual, 1, 3);
      view.colorIndex = colorIndex;
      view.setState('fruiting', undefined, 12);
      return get.calls.allArgs().map(([key]) => String(key)).filter((key) => key.startsWith('fruit_tulip') && key.endsWith('_ripe'));
    };

    expect(new Set(looks(3)).size).toBe(1);
    expect(looks(3)[0]).toContain('~c3');
    expect(new Set(looks(0)).size).toBe(1);
    expect(looks(0)[0]).not.toContain('~c');
    expect(looks(99)[0]).not.toContain('~c');
  });

  it('only fruiting trees carry apples', () => {
    const t = setup();
    const view = t.make();
    for (const state of ['sapling', 'young', 'mature', 'withered'] as const) {
      view.setState(state, undefined, 4);
      expect(view.fruitCount).toBe(0);
    }
  });

  it('places apples deterministically for the same (seed, x, y) and differently for another tile', () => {
    const t = setup();
    const positions = (x: number, y: number) => {
      const view = t.make(x, y);
      view.setState('fruiting');
      return view.fruitSprites.map((f) => [f.x, f.y]);
    };
    expect(positions(3, 4)).toEqual(positions(3, 4));
    expect(positions(3, 4)).not.toEqual(positions(4, 3));
  });

  it('keeps the apples clear of the trunk for the default slot set', () => {
    const t = setup();
    // Fill every slot the data gives so none of them can hide behind the trunk.
    const slots = t.visual.fruit!.slots.length;
    const view = new TreeView(t.ctx, t.fruitPool);
    view.bind({ ...t.visual, fruit: { ...t.visual.fruit!, maxVisible: slots } }, 1, 2);
    view.setState('fruiting');
    expect(view.fruitCount).toBe(slots);
    const g = view.geometry!;
    for (const fruit of view.fruitSprites) {
      const x = view.crown.x + fruit.x;
      const y = view.crown.y + fruit.y;
      const insideTrunk = Math.abs(x) < g.trunk.width / 2 && y > -g.trunk.height && y < 0;
      expect(insideTrunk).withContext(`apple at ${x},${y}`).toBeFalse();
    }
  });

  it('stays within the canopy bounds', () => {
    const t = setup();
    const view = t.make();
    view.setState('fruiting');
    const g = view.geometry!;
    for (const fruit of view.fruitSprites) {
      expect(Math.abs(fruit.x)).toBeLessThan(g.canopy.width / 2);
      expect(fruit.y).toBeLessThan(0);
      expect(fruit.y).toBeGreaterThan(-g.canopy.height);
    }
  });

  it('applies a per-tree canopy tint from the data variants, stable for a tile', () => {
    const t = setup();
    const tints = new Set<number>();
    for (let x = 0; x < 12; x++) {
      const view = t.make(x, 0);
      view.setState('mature');
      tints.add(view.canopy.tint);
      expect(t.visual.canopy.variantColors).toContain(view.canopy.tint);
    }
    expect(tints.size).toBeGreaterThan(1);
  });

  it('edge case 5: maxVisible above the available slots uses the slots it has and warns once', () => {
    const t = setup();
    const warn = spyOn(console, 'warn');
    const visual = {
      ...t.visual,
      keyPrefix: 'tree_many',
      fruit: { ...t.visual.fruit!, maxVisible: 20, slots: [] },
    };
    for (let i = 0; i < 3; i++) {
      const view = new TreeView(t.ctx, t.fruitPool);
      view.bind(visual, i, 0);
      view.setState('fruiting');
      expect(view.fruitCount).toBe(t.ctx.config.tree.defaultFruitSlots.length);
    }
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('edge case 6: empty slots fall back to the default slot set', () => {
    const t = setup();
    const view = new TreeView(t.ctx, t.fruitPool);
    const defaults = t.ctx.config.tree.defaultFruitSlots;
    view.bind({ ...t.visual, fruit: { ...t.visual.fruit!, maxVisible: defaults.length, slots: [] } }, 0, 0);
    view.setState('fruiting');
    expect(view.fruitCount).toBe(defaults.length);
    const g = view.geometry!;
    const tile = t.ctx.config.tree.unitPx;
    const near = view.fruitSprites.every((f) =>
      defaults.some((s) => Math.abs(f.x - s.x * tile) <= t.ctx.config.tree.slotJitter * tile + 1e-6 && Math.abs(f.y - (-g.canopy.height / 2 + s.y * tile)) <= t.ctx.config.tree.slotJitter * tile + 1e-6),
    );
    expect(near).toBeTrue();
  });

  it('edge case 7: a tree definition without fruit renders without any apple logic', () => {
    const t = setup();
    const { fruit: _unused, ...bare } = t.visual;
    const view = new TreeView(t.ctx, t.fruitPool);
    view.bind(bare, 0, 0);
    expect(() => view.setState('fruiting')).not.toThrow();
    expect(view.fruitCount).toBe(0);
  });

  it('apples are returned to the pool, not leaked, when the state drops them', () => {
    const t = setup();
    const view = t.make();
    view.setState('fruiting');
    const created = t.fruitPool.created;
    view.setState('mature');
    expect(t.fruitPool.size).toBe(created);
    view.setState('fruiting');
    expect(t.fruitPool.created).toBe(created);
  });

  it('detaching apples animates them out and returns them to the pool when done', () => {
    const t = setup({ animations: true });
    const view = t.make();
    view.setState('fruiting');
    const count = view.fruitCount;
    view.detachFruits('pick', 50);
    expect(view.fruitCount).toBe(0);
    expect(view.leavingFruitCount).toBe(count);
    t.tweens.update(5000);
    expect(view.leavingFruitCount).toBe(0);
    expect(t.fruitPool.size).toBe(t.fruitPool.created);
    expect(view.fruits.children.length).toBe(0);
  });

  it('reset returns every apple and clears animation leftovers', () => {
    const t = setup({ animations: true });
    const view = t.make();
    view.setState('fruiting');
    view.popInFruits(60);
    view.reset();
    expect(view.fruits.children.length).toBe(0);
    expect(t.fruitPool.size).toBe(t.fruitPool.created);
    expect(t.tweens.activeCount).toBe(0);
  });

  it('atlas frames override placeholders: composite, split parts and fruit', () => {
    const t = setup();
    const view = t.make();
    t.textures.registerAtlas('tree_apple_mature', Texture.EMPTY);
    view.setState('mature');
    expect(view.trunk.texture).toBe(Texture.EMPTY);
    expect(view.canopy.visible).toBeFalse();

    const other = new Texture();
    t.textures.registerAtlas('tree_apple_trunk_mature', other);
    view.setState('mature');
    expect(view.trunk.texture).toBe(other);
    expect(view.canopy.visible).toBeTrue();

    t.textures.registerAtlas('fruit_apple_ripe', Texture.EMPTY);
    view.setState('fruiting');
    expect(view.fruitSprites.every((f) => f.texture === Texture.EMPTY)).toBeTrue();
  });

  it('edge case 14: a key missing everywhere gets the fallback and one warning per key', () => {
    const kit = createTreeKit();
    const warn = jasmine.createSpy('warn');
    const textures = new TextureProvider<Texture>(() => Texture.WHITE, warn);
    const ctx = { ...kit.ctx, textures };
    const pool = new ObjectPool<FruitSprite>(
      () => new FruitSprite(kit.tweens, textures, ctx.config),
      (f) => f.resetState(),
      (f) => f.destroy(),
    );
    const view = new TreeView(ctx, pool);
    view.bind(kit.visual, 0, 0);
    view.setState('mature');
    view.setState('mature');
    const warned = warn.calls.allArgs().map(([m]) => m as string);
    expect(warned.length).toBe(new Set(warned).size);
    expect(warned.some((m) => m.includes('tree_apple_mature'))).toBeTrue();
  });

  describe('seasonal visuals', () => {
    const seasonal = { renderConfig: { tree: { enableSeasonalVisuals: true } as never } };

    it('spring: blossoms on the canopy; autumn: tint; winter: bare', () => {
      const t = setup(seasonal);
      const view = t.make();
      view.setState('mature', 'spring');
      expect(view.blossom.visible).toBeTrue();
      expect(view.blossom.children.length).toBe(t.ctx.config.tree.blossomCount);

      view.setState('mature', 'autumn');
      expect(view.canopy.tint).toBe(t.visual.seasonal!.autumn!.tint!);
      expect(view.boughs.tint).toBe(t.visual.seasonal!.autumn!.tint!);
      expect(view.blossom.visible).toBeFalse();

      view.setState('mature', 'winter');
      expect(view.canopy.visible).toBeFalse();
      expect(view.boughs.visible).toBeFalse();
    });

    it('ripe fruit shows in every season: never behind blossom, never on a bare tree', () => {
      const t = setup(seasonal);
      const view = t.make();
      (['spring', 'summer', 'autumn', 'winter'] as const).forEach((season) => {
        view.setState('fruiting', season);
        expect(view.fruitCount).withContext(season).toBe(t.visual.fruit!.maxVisible);
        expect(view.canopy.visible).withContext(season).toBeTrue();
        expect(view.blossom.visible).withContext(season).toBeFalse();
      });
    });

    it('leafColor: the crown turns in its own shape, ripe or not, and back again', () => {
      const t = setup(seasonal);
      t.visual.seasonal = { ...t.visual.seasonal, autumn: { leafColor: 0xdda02c } };
      const { keyPrefix } = t.visual;
      const view = t.make();
      const variant = (view as unknown as { _variant: number })._variant;
      const textures = [treeCanopyKey(keyPrefix, 'mature', variant), treeCanopySeasonKey(keyPrefix, 'mature', 'autumn'), treeCanopySeasonKey(keyPrefix, 'mature', 'autumn', variant), treeBoughsSeasonKey(keyPrefix, 'mature', 'autumn', variant)];
      const [green, , turned, boughs] = textures.map((key) => {
        const texture = new Texture();
        t.textures.registerPlaceholder(key, texture);
        return t.textures.get(key);
      });
      view.setState('fruiting', 'summer');
      expect(view.canopy.texture).toBe(green);
      view.setState('fruiting', 'autumn');
      expect(view.canopy.texture).toBe(turned);
      expect(view.boughs.texture).toBe(boughs);
      expect(view.fruitCount).toBe(t.visual.fruit!.maxVisible);
      view.setState('fruiting', 'summer');
      expect(view.canopy.texture).toBe(green);
    });

    it('does not apply seasonal looks to young trees', () => {
      const t = setup(seasonal);
      const view = t.make();
      view.setState('young', 'winter');
      expect(view.canopy.visible).toBeTrue();
    });

    it('flag off: seasons change nothing and no blossom sprites are ever created', () => {
      const t = setup({ renderConfig: { tree: { enableSeasonalVisuals: false } as never } });
      const view = t.make();
      view.setState('mature', 'spring');
      expect(view.blossom.visible).toBeFalse();
      expect(view.blossom.children.length).toBe(0);
    });
  });

  describe('climbing plants', () => {
    function climber(cropId = 'tomato_plant', options: Parameters<typeof setup>[0] = {}) {
      const t = setup(options);
      const visual = t.farm.registry.get(cropId)!.visual!;
      registerTreePlaceholders(t.textures, visual);
      const get = spyOn(t.textures, 'get').and.callThrough();
      const view = t.make();
      view.bind(visual, 1, 2);
      return { ...t, visual, view, keys: () => get.calls.allArgs().map(([key]) => key) };
    }

    it('stands the support behind the plant in every state, untinted when the plant withers', () => {
      const { view, visual } = climber();
      (['sapling', 'young', 'mature', 'fruiting', 'withered'] as const).forEach((state) => {
        view.setState(state);
        expect(view.support.visible).toBeTrue();
        expect(view.support.tint).toBe(0xffffff);
      });
      expect(view.getChildIndex(view.support)).toBeLessThan(view.getChildIndex(view.trunk));
      expect(view.getChildIndex(view.support)).toBeLessThan(view.getChildIndex(view.crown));
      expect(visual.support).toBeDefined();
    });

    it('has no support for a tree that stands on its own', () => {
      const view = setup().make();
      view.setState('mature');
      expect(view.support.visible).toBeFalse();
    });

    it('keeps the height the plant died at', () => {
      const { view, keys } = climber();
      view.setState('withered', undefined, undefined, 'young');
      expect(keys()).toContain('tree_tomato_trunk_withered_young');
      view.setState('withered');
      expect(keys()).toContain('tree_tomato_trunk_withered_mature');
    });

    it('flowers once per fruit slot while young and mature, over its leaves, and not once it bears fruit', () => {
      const { view, visual } = climber();
      const flowers = () => (view.blossom.visible ? view.blossom.children.filter((sprite) => sprite.visible).length : 0);
      const seen = (['sapling', 'young', 'mature', 'fruiting'] as const).map((state) => {
        view.setState(state);
        return flowers();
      });
      expect(seen).toEqual([0, visual.fruit!.slots.length, visual.fruit!.slots.length, 0]);
      expect(view.crown.getChildIndex(view.blossom)).toBeGreaterThan(view.crown.getChildIndex(view.front));
    });

    it('hangs fruit in data order with leaves in front of it', () => {
      const { view, visual } = climber();
      view.setState('fruiting', undefined, 2);
      const left = view.fruitSprites.map((sprite) => Math.sign(sprite.x));
      expect(left).toEqual(visual.fruit!.slots.slice(0, 2).map((slot) => Math.sign(slot.x)));
      expect(view.front.visible).toBeTrue();
      expect(view.crown.getChildIndex(view.front)).toBeGreaterThan(view.crown.getChildIndex(view.fruits));
    });

    it('turns all leaves of a mature grape vine in autumn, also those in front of the fruit, only with seasonal looks on', () => {
      const autumnKeys = (enableSeasonalVisuals: boolean) => {
        const { view, visual, keys } = climber('purple_grape_vine', { renderConfig: { tree: { enableSeasonalVisuals } as never } });
        view.setState('young', 'autumn');
        expect(keys().filter((key) => key.endsWith('_autumn'))).toEqual([]);
        view.setState('mature', 'autumn');
        return [...new Set(keys())].filter((key) => key.endsWith('_autumn')).sort().map((key) => key.replace(visual.keyPrefix, ''));
      };
      expect(autumnKeys(true)).toEqual(['_canopy_mature_autumn', '_front_mature_autumn']);
      expect(autumnKeys(false)).toEqual([]);
    });

    it('pulses the plant but not its support, and the whole of any other tree', () => {
      const { view, make } = climber();
      view.setState('young');
      view.setPulse(1.2, 0.5);
      expect([view.scale.x, view.trunk.scale.x, view.crown.scale.x]).toEqual([1, 1.2, 1.2]);
      expect([view.alpha, view.trunk.alpha]).toEqual([1, 0.5]);
      view.reset();
      expect([view.trunk.scale.x, view.crown.alpha]).toEqual([1, 1]);

      const tree = make();
      tree.setState('young');
      tree.setPulse(1.2, 0.5);
      expect([tree.scale.x, tree.trunk.scale.x, tree.alpha]).toEqual([1.2, 1, 0.5]);
    });
  });
});
