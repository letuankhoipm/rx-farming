import { Texture } from 'pixi.js';
import { TextureProvider } from '../assets/texture-provider';
import { ObjectPool } from '../util/object-pool';
import { FruitSprite } from './fruit-sprite';
import { TreeView } from './tree-view';
import { createTreeKit } from './trees-test-kit';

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

  it('hangs the boughs in the swaying crown, the left ones in front of the canopy and the others behind it, on the ground, tinted like the canopy (mature only)', () => {
    const t = setup();
    const view = t.make();
    view.setState('young');
    expect(view.boughs.visible).toBeFalse();

    view.setState('fruiting');
    const geometry = view.geometry!;
    expect(view.boughs.visible).toBeTrue();
    expect(view.boughs.parent).toBe(view.crown);
    expect(view.crown.getChildIndex(view.boughs)).toBeLessThan(view.crown.getChildIndex(view.canopy));
    expect(view.boughsFront.parent).toBe(view.crown);
    expect(view.boughsFront.visible).toBeTrue();
    expect(view.crown.getChildIndex(view.boughsFront)).toBeGreaterThan(view.crown.getChildIndex(view.canopy));
    expect(view.crown.getChildIndex(view.boughsFront)).toBeLessThan(view.crown.getChildIndex(view.fruits));
    expect(view.crown.y + view.boughs.y).toBe(0);
    expect(view.crown.x + view.boughs.x).toBe(0);
    expect(view.boughs.tint).toBe(view.canopy.tint);
    expect(view.boughsFront.tint).toBe(view.canopy.tint);

    view.setFoliageTint(0x123456);
    expect(view.boughs.tint).toBe(0x123456);
    expect(view.boughsFront.tint).toBe(0x123456);
    expect(view.canopy.tint).toBe(0x123456);

    view.setState('withered');
    expect(view.boughs.visible).toBeFalse();
    expect(view.boughsFront.visible).toBeFalse();
  });

  it('a withered tree shows only the bare-branch trunk texture and no apples', () => {
    const t = setup();
    const view = t.make();
    view.setState('fruiting');
    view.setState('withered');
    expect(view.canopy.visible).toBeFalse();
    expect(view.fruitCount).toBe(0);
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

    it('spring: blossoms on the canopy and no apples; autumn: tint; winter: bare and no apples', () => {
      const t = setup(seasonal);
      const view = t.make();
      view.setState('fruiting', 'spring');
      expect(view.blossom.visible).toBeTrue();
      expect(view.blossom.children.length).toBe(t.ctx.config.tree.blossomCount);
      expect(view.fruitCount).toBe(0);

      view.setState('fruiting', 'autumn');
      expect(view.canopy.tint).toBe(t.visual.seasonal!.autumn!.tint!);
      expect(view.boughs.tint).toBe(t.visual.seasonal!.autumn!.tint!);
      expect(view.boughsFront.tint).toBe(t.visual.seasonal!.autumn!.tint!);
      expect(view.fruitCount).toBe(t.visual.fruit!.maxVisible);
      expect(view.blossom.visible).toBeFalse();

      view.setState('fruiting', 'winter');
      expect(view.canopy.visible).toBeFalse();
      expect(view.boughs.visible).toBeFalse();
      expect(view.boughsFront.visible).toBeFalse();
      expect(view.fruitCount).toBe(0);
    });

    it('does not apply seasonal looks to young trees', () => {
      const t = setup(seasonal);
      const view = t.make();
      view.setState('young', 'winter');
      expect(view.canopy.visible).toBeTrue();
    });

    it('flag off: seasons change nothing and no blossom sprites are ever created', () => {
      const t = setup();
      const view = t.make();
      view.setState('fruiting', 'spring');
      expect(view.fruitCount).toBe(t.visual.fruit!.maxVisible);
      expect(view.blossom.visible).toBeFalse();
      expect(view.blossom.children.length).toBe(0);
    });
  });
});
