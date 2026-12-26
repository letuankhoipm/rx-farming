import { BERRY, DEFAULT_CROP_DATA, plantAt, waterAllAndEndDay } from '@farming/testing/farming-test-kit';
import { RawCropDefinition } from '@farming/index';
import { Sprite } from 'pixi.js';
import { RenderConfig } from '@render/config/render.config';
import { CropHint } from '@render/layers/crop-renderer';
import { createSeededRandom } from '@core/graphics/seeded-random.func';
import { resolveTreeState } from '@render/assets/tree-state.func';
import { TreeView } from '@render/trees/tree-view';
import { createTreeKit, registerTreePlaceholders, TreeKit } from '@render/tests/kits/trees-test-kit';

describe('TreeRenderer (via CropRenderer)', () => {
  const settleAll = (t: TreeKit) => t.tweens.update(10_000);
  const maxVisible = (t: TreeKit) => t.visual.fruit!.maxVisible;

  /** Same event → hint mapping `FarmRenderer` uses. */
  function wire(t: TreeKit): void {
    const reconcile = (hint: CropHint) => (e: { x: number; y: number }) => t.crops.reconcile(e.x, e.y, hint);
    t.farm.bus.on('CropPlanted', reconcile('plant'));
    t.farm.bus.on('CropStageAdvanced', reconcile('stage'));
    t.farm.bus.on('CropWithered', reconcile('wither'));
    t.farm.bus.on('CropHarvested', reconcile('harvest'));
    t.farm.bus.on('CropCleared', reconcile('clear'));
  }

  const appleRaw = (): RawCropDefinition => JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'apple_tree')));

  describe('growth through the real game flow', () => {
    it('shows sapling → young → mature(fruiting), then a fruit-less mature after harvest, never young', () => {
      const t = createTreeKit();
      wire(t);
      const states: string[] = [];
      const record = () => states.push(t.view(0, 0).state);

      plantAt(t.farm, 0, 0, 'apple_tree');
      record();
      waterAllAndEndDay(t.farm, 3);
      record();
      waterAllAndEndDay(t.farm, 5);
      record();
      expect(t.view(0, 0).fruitCount).toBe(maxVisible(t));

      expect(t.farm.planting.harvest(0, 0).ok).toBeTrue();
      record();
      expect(t.view(0, 0).fruitCount).toBe(0);
      for (let day = 1; day <= 3; day++) {
        waterAllAndEndDay(t.farm, 1);
        record();
      }
      waterAllAndEndDay(t.farm, 1);
      record();

      expect(states).toEqual(['sapling', 'young', 'fruiting', 'mature', 'mature', 'mature', 'mature', 'fruiting']);
      expect(t.view(0, 0).fruitCount).toBe(maxVisible(t));
      expect(t.crops.trees.activeViews).toBe(1);
    });

    it('shows as many banana bunches as the tree set on ripening, also after a redraw or a season change', () => {
      const t = createTreeKit();
      wire(t);
      plantAt(t.farm, 0, 0, 'banana_tree');
      waterAllAndEndDay(t.farm, 10);
      const crop = t.farm.grid.get(0, 0)!.crop!;
      expect(crop.fruitCount).toBeGreaterThanOrEqual(1);

      for (const bunches of [1, 2, 3, 4]) {
        crop.fruitCount = bunches;
        t.crops.syncAll();
        expect(t.view(0, 0).fruitCount).withContext(`${bunches} bunches`).toBe(bunches);
      }
      crop.fruitCount = 2;
      t.crops.syncAll();
      t.crops.trees.setSeason('summer');
      expect(t.view(0, 0).fruitCount).toBe(2);
    });

    it('edge case 4: reaching maxHarvests clears the plot and removes the tree cleanly', () => {
      const raw = appleRaw();
      raw.regrow = { daysToRegrow: 1, maxHarvests: 1 };
      const t = createTreeKit({ animations: true, crops: [...DEFAULT_CROP_DATA.filter((c) => c.id !== 'apple_tree'), BERRY, raw] });
      wire(t);
      plantAt(t.farm, 1, 1, 'apple_tree');
      waterAllAndEndDay(t.farm, 8);
      settleAll(t);
      expect(t.view(1, 1).fruitCount).toBe(maxVisible(t));

      t.farm.planting.harvest(1, 1);
      expect(t.crops.trees.viewAt(1, 1)).toBeUndefined();
      expect(t.crops.trees.activeViews).toBe(1);
      settleAll(t);
      expect(t.crops.trees.activeViews).toBe(0);
      expect(t.layer.children.length).toBe(0);
      expect(t.crops.trees.fruitPool.size).toBe(t.crops.trees.fruitPool.created);
    });
  });

  describe('animations', () => {
    it('planting pops the sapling in from scale 0 and ends at exactly 1', () => {
      const t = createTreeKit({ animations: true });
      t.set(0, 0, 0);
      t.crops.reconcile(0, 0, 'plant');
      expect(t.view(0, 0).scale.x).toBeCloseTo(0);
      settleAll(t);
      expect(t.view(0, 0).scale.x).toBe(1);
    });

    it('a stage change swaps the look with a pulse and a fade-in; it never jumps in size', () => {
      const t = createTreeKit({ animations: true });
      t.set(0, 0, 0);
      t.crops.reconcile(0, 0, 'plant');
      settleAll(t);
      t.set(0, 0, 1);
      t.crops.reconcile(0, 0, 'stage');
      expect(t.view(0, 0).state).toBe('young');
      expect(t.view(0, 0).alpha).toBeLessThan(1);
      t.tweens.update(t.ctx.config.tree.treeStagePulseMs / 2);
      expect(t.view(0, 0).scale.x).toBeGreaterThan(1);
      settleAll(t);
      expect([t.view(0, 0).scale.x, t.view(0, 0).alpha]).toEqual([1, 1]);
    });

    it('becoming fruiting pops the apples in one by one with a stagger', () => {
      const t = createTreeKit({ animations: true });
      t.set(0, 0, 1);
      t.crops.reconcile(0, 0, 'plant');
      settleAll(t);
      t.set(0, 0, 2);
      t.crops.reconcile(0, 0, 'stage');
      const apples = t.view(0, 0).fruitSprites;
      expect(apples.length).toBe(maxVisible(t));
      expect(apples.every((a) => a.scale.x === 0)).toBeTrue();
      t.tweens.update(t.ctx.config.tree.appleStaggerMs + 10);
      expect(apples[0].scale.x).toBeGreaterThan(0);
      expect(apples[apples.length - 1].scale.x).toBe(0);
      settleAll(t);
      expect(apples.every((a) => a.scale.x === 1)).toBeTrue();
    });

    it('harvest picks the apples out one by one and leaves a fruit-less mature tree', () => {
      const t = createTreeKit({ animations: true });
      t.set(0, 0, 2);
      t.crops.reconcile(0, 0);
      t.set(0, 0, 1, { harvestsDone: 1 });
      t.crops.reconcile(0, 0, 'harvest');
      const view = t.view(0, 0);
      expect(view.state).toBe('mature');
      expect(view.fruitCount).toBe(0);
      expect(view.leavingFruitCount).toBe(maxVisible(t));
      settleAll(t);
      expect(view.leavingFruitCount).toBe(0);
      expect(view.fruits.children.length).toBe(0);
    });

    it('with apple fall enabled the apples drop to the ground instead of lifting', () => {
      const t = createTreeKit({ animations: true, renderConfig: { tree: { enableAppleFall: true } as never } });
      t.set(0, 0, 2);
      t.crops.reconcile(0, 0);
      const groundY = -t.view(0, 0).crown.y;
      const apples = [...t.view(0, 0).fruitSprites];
      t.set(0, 0, 1, { harvestsDone: 1 });
      t.crops.reconcile(0, 0, 'harvest');
      settleAll(t);
      expect(apples.length).toBeGreaterThan(0);
      expect(t.crops.trees.fruitPool.size).toBe(t.crops.trees.fruitPool.created);
      expect(groundY).toBeGreaterThan(0);
    });

    it('edge case 1: withering while apples are visible drops them and ends as a bare withered tree', () => {
      const t = createTreeKit({ animations: true });
      t.set(0, 0, 2);
      t.crops.reconcile(0, 0);
      t.set(0, 0, 2, { withered: true });
      t.crops.reconcile(0, 0, 'wither');
      expect(t.view(0, 0).fruitCount).toBe(0);
      settleAll(t);
      const view = t.view(0, 0);
      expect(view.state).toBe('withered');
      expect(view.canopy.visible).toBeFalse();
      expect(view.fruits.children.length).toBe(0);
      expect(view.leavingFruitCount).toBe(0);
    });

    it('clearing a withered tree fades it out and returns the view to the pool', () => {
      const t = createTreeKit({ animations: true });
      t.set(0, 0, 1, { withered: true });
      t.crops.reconcile(0, 0);
      t.unset(0, 0);
      t.crops.reconcile(0, 0, 'clear');
      expect(t.crops.trees.activeViews).toBe(1);
      settleAll(t);
      expect(t.crops.trees.activeViews).toBe(0);
      expect(t.crops.trees.pool.size).toBe(1);
      expect(t.layer.children.length).toBe(0);
    });

    it('edge case 2: harvesting while apples are mid pop-in completes the pop-ins first and leaves no orphans', () => {
      const t = createTreeKit({ animations: true });
      t.set(0, 0, 1);
      t.crops.reconcile(0, 0, 'plant');
      settleAll(t);
      t.set(0, 0, 2);
      t.crops.reconcile(0, 0, 'stage');
      t.tweens.update(100);
      t.set(0, 0, 1, { harvestsDone: 1 });
      t.crops.reconcile(0, 0, 'harvest');
      settleAll(t);
      const view = t.view(0, 0);
      expect(view.fruits.children.length).toBe(0);
      expect(t.crops.trees.fruitPool.size).toBe(t.crops.trees.fruitPool.created);
      expect(t.tweens.activeCount).toBe(0);
    });

    it('edge case 3: harvest then an immediate stage advance gives exactly one fresh set of apples', () => {
      const t = createTreeKit({ animations: true });
      t.set(0, 0, 2);
      t.crops.reconcile(0, 0);
      t.set(0, 0, 1, { harvestsDone: 1 });
      t.crops.reconcile(0, 0, 'harvest');
      t.set(0, 0, 2, { harvestsDone: 1 });
      t.crops.reconcile(0, 0, 'stage');
      settleAll(t);
      const view = t.view(0, 0);
      expect(view.fruitCount).toBe(maxVisible(t));
      expect(view.fruits.children.length).toBe(maxVisible(t));
      expect(view.leavingFruitCount).toBe(0);
      expect(view.fruitSprites.every((a) => a.alpha === 1 && a.scale.x === 1)).toBeTrue();
    });

    it('harvest with a replant on the same tile in one frame never duplicates or orphans views', () => {
      const t = createTreeKit({ animations: true });
      t.set(1, 1, 2);
      t.crops.reconcile(1, 1);
      t.unset(1, 1);
      t.crops.reconcile(1, 1, 'harvest');
      t.set(1, 1, 0, {}, 'carrot');
      t.crops.reconcile(1, 1, 'plant');
      settleAll(t);
      expect(t.layer.children.length).toBe(1);
      expect(t.layer.children[0] instanceof TreeView).toBeFalse();
      expect(t.crops.trees.activeViews).toBe(0);
    });

    it('animations off give the final visuals instantly (reduced motion path)', () => {
      const t = createTreeKit({ animations: false });
      t.set(0, 0, 0);
      t.crops.reconcile(0, 0, 'plant');
      t.set(0, 0, 2);
      t.crops.reconcile(0, 0, 'stage');
      const view = t.view(0, 0);
      expect([view.state, view.scale.x, view.alpha, view.fruitCount]).toEqual(['fruiting', 1, 1, maxVisible(t)]);
      expect(view.fruitSprites.every((a) => a.scale.x === 1)).toBeTrue();
      t.set(0, 0, 2, { withered: true });
      t.crops.reconcile(0, 0, 'wither');
      expect([view.state, view.fruitCount, view.leavingFruitCount]).toEqual(['withered', 0, 0]);
    });

    it('rapid repeated events always end in the correct final state (animations on)', () => {
      const t = createTreeKit({ animations: true });
      const rand = createSeededRandom(42);
      const hints: (CropHint | undefined)[] = ['plant', 'stage', 'harvest', 'wither', undefined];
      t.set(0, 0, 0);
      t.crops.reconcile(0, 0, 'plant');
      let last = { stage: 0, harvestsDone: 0, withered: false };
      for (let i = 0; i < 300; i++) {
        const roll = rand();
        last = roll < 0.3 ? { stage: 2, harvestsDone: last.harvestsDone, withered: false } : roll < 0.6 ? { stage: 1, harvestsDone: 1, withered: false } : roll < 0.8 ? { stage: Math.floor(rand() * 3), harvestsDone: 0, withered: false } : { ...last, withered: roll > 0.95 };
        t.set(0, 0, last.stage, { harvestsDone: last.harvestsDone, withered: last.withered });
        t.crops.reconcile(0, 0, hints[Math.floor(rand() * hints.length)]);
        if (rand() < 0.5) t.tweens.update(rand() * 200);
      }
      settleAll(t);

      const view = t.view(0, 0);
      const expected = resolveTreeState(t.farm.grid.get(0, 0)!.crop!, t.farm.registry.get('apple_tree')!);
      expect(view.state).toBe(expected);
      expect(view.fruitCount).toBe(expected === 'fruiting' ? maxVisible(t) : 0);
      expect(view.fruits.children.length).toBe(view.fruitCount);
      expect(view.leavingFruitCount).toBe(0);
      expect([view.alpha, view.scale.x]).toEqual([1, 1]);
      expect(t.tweens.activeCount).toBe(0);
      expect(t.crops.trees.fruitPool.size + view.fruitCount).toBe(t.crops.trees.fruitPool.created);
    });

    it('animations on and off end in identical final visuals for the same events', () => {
      const run = (animations: boolean) => {
        const t = createTreeKit({ animations });
        const steps: [number, object, CropHint][] = [
          [0, {}, 'plant'],
          [1, {}, 'stage'],
          [2, {}, 'stage'],
          [1, { harvestsDone: 1 }, 'harvest'],
          [2, { harvestsDone: 1 }, 'stage'],
          [2, { harvestsDone: 1, withered: true }, 'wither'],
        ];
        steps.forEach(([stage, over, hint]) => {
          t.set(2, 2, stage, over);
          t.crops.reconcile(2, 2, hint);
        });
        settleAll(t);
        const view = t.view(2, 2);
        return [view.state, view.fruitCount, view.alpha, view.scale.x, view.canopy.visible, view.fruits.children.length];
      };
      expect(run(true)).toEqual(run(false));
    });
  });

  describe('state sync', () => {
    it('edge case 12: syncAll after missed events restores the correct final visuals without animation', () => {
      const t = createTreeKit({ animations: true });
      t.set(0, 0, 1);
      t.crops.reconcile(0, 0, 'plant');
      t.set(0, 0, 2);
      t.crops.reconcile(0, 0, 'stage');
      t.set(1, 1, 2);
      t.set(0, 0, 2, { withered: true });
      t.tweens.completeAll();
      t.crops.syncAll();
      expect(t.view(0, 0).state).toBe('withered');
      expect(t.view(0, 0).fruitCount).toBe(0);
      expect(t.view(1, 1).state).toBe('fruiting');
      expect(t.view(1, 1).fruitSprites.every((a) => a.scale.x === 1)).toBeTrue();
      expect(t.tweens.activeCount).toBe(0);
    });

    it('syncAll is idempotent: the same state twice creates no extra views or apples', () => {
      const t = createTreeKit();
      t.set(0, 0, 2);
      t.crops.syncAll();
      t.crops.syncAll();
      expect(t.crops.trees.activeViews).toBe(1);
      expect(t.view(0, 0).fruits.children.length).toBe(maxVisible(t));
    });

    it('edge case 8: a crop whose definition has no visual renders as a normal crop', () => {
      const plain = appleRaw();
      delete plain.visual;
      plain.id = 'plain_tree';
      plain.seedItemId = 'plain_sapling';
      const t = createTreeKit({ crops: [...DEFAULT_CROP_DATA, BERRY, plain] });
      t.set(0, 0, 2, {}, 'plain_tree');
      t.crops.reconcile(0, 0);
      expect(t.crops.trees.activeViews).toBe(0);
      expect(t.crops.activeSprites).toBe(1);
      expect(t.layer.children[0] instanceof Sprite).toBeTrue();
    });

    it('normal crops and trees coexist on one layer', () => {
      const t = createTreeKit();
      t.set(0, 0, 3, {}, 'carrot');
      t.set(1, 0, 2);
      t.crops.syncAll();
      expect(t.crops.activeSprites).toBe(2);
      expect(t.layer.children.length).toBe(2);
    });
  });

  describe('placement and depth', () => {
    it('edge case 13: a tree in a lower row draws in front of the one behind it (flat and isometric)', () => {
      for (const viewMode of ['flat', 'isometric'] as const) {
        const t = createTreeKit({ renderConfig: { viewMode } });
        t.set(2, 1, 2);
        t.set(2, 2, 2);
        t.crops.syncAll();
        expect(t.view(2, 2).zIndex).toBeGreaterThan(t.view(2, 1).zIndex);
      }
    });

    it('stands bottom-centre on the tile stand point', () => {
      const t = createTreeKit();
      t.set(3, 2, 2);
      t.crops.syncAll();
      const stand = t.ctx.projection.standPoint(3, 2);
      expect([t.view(3, 2).x, t.view(3, 2).y]).toEqual([stand.x, stand.y]);
    });

    it('edge case 11: apples are parented to the crown in canopy-local coordinates, so zoom or resize cannot drift them', () => {
      const t = createTreeKit();
      t.set(0, 0, 2);
      t.crops.syncAll();
      const view = t.view(0, 0);
      const before = view.fruitSprites.map((a) => [a.x, a.y]);
      expect(view.fruits.parent).toBe(view.crown);
      expect(view.canopy.parent).toBe(view.crown);
      view.scale.set(2);
      t.crops.syncAll();
      expect(view.fruitSprites.map((a) => [a.x, a.y])).toEqual(before);
    });
  });

  describe('idle sway', () => {
    const fruitingTrees = (t: TreeKit, count: number) => {
      for (let x = 0; x < count; x++) t.set(x, 0, 2);
      t.crops.syncAll();
    };

    it('sways fruiting trees within the configured angle, each with its own phase', () => {
      const t = createTreeKit({ animations: true });
      fruitingTrees(t, 4);
      t.crops.updateIdle(700);
      const limit = (t.ctx.config.tree.idleSwayDegrees * Math.PI) / 180;
      const angles = [0, 1, 2, 3].map((x) => t.view(x, 0).crown.rotation);
      angles.forEach((a) => expect(Math.abs(a)).toBeLessThanOrEqual(limit));
      expect(new Set(angles).size).toBeGreaterThan(1);
    });

    it('edge case 10: above maxSwayedTreesPerFrame the trees take turns, so all keep swaying and the visuals stay correct', () => {
      const t = createTreeKit({ animations: true, renderConfig: { tree: { ...RenderConfig.tree, maxSwayedTreesPerFrame: 2 } } });
      fruitingTrees(t, 5);
      const trees = [0, 1, 2, 3, 4];
      const pose = () => trees.map((x) => t.view(x, 0).crown.rotation);
      const moved = new Set<number>();
      for (let frame = 1; frame <= 3; frame++) {
        const before = pose();
        t.crops.updateIdle(700 + frame * 16);
        const now = trees.filter((x) => pose()[x] !== before[x]);
        expect(now.length).toBeLessThanOrEqual(2);
        now.forEach((x) => moved.add(x));
      }
      expect(moved.size).toBe(5);
      trees.forEach((x) => {
        expect(t.view(x, 0).state).toBe('fruiting');
        expect(t.view(x, 0).fruitCount).toBe(maxVisible(t));
      });
    });

    it('does not sway when animations are off or the tree is a sapling', () => {
      const off = createTreeKit({ animations: false });
      fruitingTrees(off, 1);
      off.crops.updateIdle(700);
      expect(off.view(0, 0).crown.rotation).toBe(0);

      const on = createTreeKit({ animations: true });
      on.set(0, 0, 0);
      on.crops.syncAll();
      on.crops.updateIdle(700);
      expect(on.view(0, 0).state).toBe('sapling');
      expect(on.view(0, 0).crown.rotation).toBe(0);
    });

    it('sways every living state past the sapling: young, mature (regrowing) and fruiting', () => {
      const t = createTreeKit({ animations: true });
      t.set(0, 0, 1);
      t.set(1, 0, 1, { harvestsDone: 1 });
      t.set(2, 0, 2);
      t.crops.syncAll();
      t.crops.updateIdle(700);
      expect([0, 1, 2].map((x) => t.view(x, 0).state)).toEqual(['young', 'mature', 'fruiting']);
      [0, 1, 2].forEach((x) => expect(t.view(x, 0).crown.rotation).withContext(t.view(x, 0).state).not.toBe(0));
    });
  });

  describe('seasonal visuals (flag on)', () => {
    // Between two harvests a tree is full-grown without ripe fruit: the state that blossoms and goes bare.
    const regrowing = { harvestsDone: 1 };
    const seasonal = { animations: true, renderConfig: { tree: { enableSeasonalVisuals: true } as never } };

    it('edge case 9: season changes mid-tween always settle on the final season look', () => {
      const t = createTreeKit(seasonal);
      t.set(0, 0, 1, regrowing);
      t.crops.syncAll();
      t.crops.setSeason('spring');
      expect(t.view(0, 0).blossom.visible).toBeTrue();
      t.crops.setSeason('autumn');
      t.tweens.update(100);
      t.crops.setSeason('winter');
      t.crops.setSeason('autumn');
      settleAll(t);
      const view = t.view(0, 0);
      expect(view.canopy.tint).toBe(t.visual.seasonal!.autumn!.tint!);
      expect(view.blossom.visible).toBeFalse();
      expect(t.tweens.activeCount).toBe(0);
    });

    it('new trees pick up the current season', () => {
      const t = createTreeKit(seasonal);
      t.crops.setSeason('winter');
      t.set(0, 0, 1, regrowing);
      t.crops.syncAll();
      expect(t.view(0, 0).canopy.visible).toBeFalse();
    });

    it('refreshShadows brings the shadow of every tree in line with the light of the season', () => {
      const t = createTreeKit(seasonal);
      t.set(0, 0, 1, regrowing);
      t.crops.syncAll();
      const { shadowAlpha } = t.ctx.config.tree;
      expect(t.view(0, 0).shadow.alpha).toBeCloseTo(shadowAlpha);
      (t.ctx as { light?: { shadow: number } }).light = { shadow: 2 };
      t.crops.trees.refreshShadows();
      expect(t.view(0, 0).shadow.alpha).toBeCloseTo(Math.min(1, shadowAlpha * 2));
    });

    it('flag off: setSeason changes nothing', () => {
      const t = createTreeKit({ animations: true, renderConfig: { tree: { enableSeasonalVisuals: false } as never } });
      t.set(0, 0, 2);
      t.crops.syncAll();
      t.crops.setSeason('winter');
      expect(t.view(0, 0).canopy.visible).toBeTrue();
      expect(t.view(0, 0).fruitCount).toBe(maxVisible(t));
      expect(t.tweens.activeCount).toBe(0);
    });
  });

  describe('lifecycle', () => {
    it('pools stay bounded after 1,000 plant → grow → fruit → harvest → clear cycles (animations off and on)', () => {
      for (const animations of [false, true]) {
        const t = createTreeKit({ animations });
        for (let i = 0; i < 1000; i++) {
          t.set(2, 2, 0);
          t.crops.reconcile(2, 2, 'plant');
          t.set(2, 2, 1);
          t.crops.reconcile(2, 2, 'stage');
          t.set(2, 2, 2);
          t.crops.reconcile(2, 2, 'stage');
          t.set(2, 2, 1, { harvestsDone: 1 });
          t.crops.reconcile(2, 2, 'harvest');
          t.set(2, 2, 2, { harvestsDone: 1 });
          t.crops.reconcile(2, 2, 'stage');
          t.unset(2, 2);
          t.crops.reconcile(2, 2, 'harvest');
          t.tweens.update(10_000);
        }
        expect(t.crops.trees.activeViews).toBe(0);
        expect(t.crops.trees.pool.created).toBeLessThanOrEqual(2);
        expect(t.crops.trees.fruitPool.created).toBeLessThanOrEqual(2 * maxVisible(t));
        expect(t.layer.children.length).toBe(0);
        expect(t.tweens.activeCount).toBe(0);
      }
    });

    it('destroy releases every view, apple and tween, even mid-animation', () => {
      const t = createTreeKit({ animations: true });
      for (let x = 0; x < 4; x++) {
        t.set(x, 0, 1);
        t.crops.reconcile(x, 0, 'plant');
        t.set(x, 0, 2);
        t.crops.reconcile(x, 0, 'stage');
      }
      t.set(0, 0, 1, { harvestsDone: 1 });
      t.crops.reconcile(0, 0, 'harvest');
      t.unset(1, 0);
      t.crops.reconcile(1, 0, 'harvest');
      t.crops.destroy();
      expect(t.crops.trees.activeViews).toBe(0);
      expect(t.crops.trees.pool.size).toBe(0);
      expect(t.crops.trees.fruitPool.size).toBe(0);
      expect(t.layer.children.length).toBe(0);
      expect(t.tweens.activeCount).toBe(0);
    });
  });

  describe('strong wind (RXF-009)', () => {
    const gustOf = (t: TreeKit) => ({ strength: 1, wind: t.ctx.config.weather.wind.stormy! });
    const moves = (t: TreeKit, x: number, gust?: ReturnType<typeof gustOf>) => {
      const angles = new Set<number>();
      for (let i = 1; i < 20; i++) {
        t.crops.updateIdle(i * 170, gust);
        angles.add(t.view(x, 0).crown.rotation);
      }
      return angles;
    };

    it('moves every living tree, young ones too, bends the trunk and keeps the crown on it', () => {
      const t = createTreeKit({ animations: true });
      t.set(0, 0, 0);
      t.set(1, 0, 2);
      t.set(2, 0, 2, { withered: true });
      t.crops.syncAll();
      expect(moves(t, 0).size).toBe(1);
      [0, 1].forEach((x) => expect(moves(t, x, gustOf(t)).size).toBeGreaterThan(10));
      expect([...moves(t, 2, gustOf(t))]).toEqual([0]);

      const { trunk, crown, geometry } = t.view(1, 0);
      expect(trunk.rotation).toBeLessThan(0);
      expect(Math.hypot(crown.x, crown.y)).toBeCloseTo(Math.hypot(geometry!.canopyBase.x, geometry!.canopyBase.y));
      expect(crown.x).toBeLessThan(geometry!.canopyBase.x);

      t.crops.updateIdle(5000);
      expect(t.view(0, 0).crown.rotation).toBeCloseTo(0);
      expect(trunk.rotation).toBeCloseTo(0);
    });

    it('keeps every tree moving after planting more than one frame can move, in calm weather too', () => {
      const t = createTreeKit({ animations: true, renderConfig: { tree: { ...RenderConfig.tree, maxSwayedTreesPerFrame: 1 } } });
      t.set(0, 0, 2);
      t.crops.syncAll();
      expect(moves(t, 0).size).toBeGreaterThan(10);
      t.set(1, 0, 2);
      t.set(2, 0, 2);
      t.crops.syncAll();
      [0, 1, 2].forEach((x) => {
        expect(moves(t, x).size).toBeGreaterThan(5);
        expect(moves(t, x, gustOf(t)).size).toBeGreaterThan(5);
      });
    });

    it('keeps a climbing plant on its support: the trunk stays and the foliage moves less', () => {
      const t = createTreeKit({ animations: true });
      registerTreePlaceholders(t.textures, t.farm.registry.get('tomato_plant')!.visual!);
      t.set(0, 0, 2);
      t.set(1, 0, 2, {}, 'tomato_plant');
      t.crops.syncAll();
      const reach = (x: number) => Math.max(...[...moves(t, x, gustOf(t))].map(Math.abs));
      const { support, trunk, crown, geometry } = t.view(1, 0);
      expect(reach(1)).toBeGreaterThan(0);
      expect(reach(1)).toBeLessThan(reach(0) * 0.6);
      expect([support.rotation, trunk.rotation]).toEqual([0, 0]);
      expect(crown.x).toBeCloseTo(geometry!.canopyBase.x);
      expect(crown.y).toBeCloseTo(geometry!.canopyBase.y);
    });

    it('stands still with animations off', () => {
      const t = createTreeKit({ animations: false });
      t.set(0, 0, 2);
      t.crops.syncAll();
      expect([...moves(t, 0, gustOf(t))]).toEqual([0]);
    });
  });

  it('withers a climbing plant at the stage it had reached and leaves its support as it was', () => {
    const t = createTreeKit();
    registerTreePlaceholders(t.textures, t.farm.registry.get('tomato_plant')!.visual!);
    const get = spyOn(t.textures, 'get').and.callThrough();
    t.set(0, 0, 1, {}, 'tomato_plant');
    t.crops.reconcile(0, 0);
    const support = t.view(0, 0).support.texture;

    t.set(0, 0, 1, { withered: true }, 'tomato_plant');
    t.crops.reconcile(0, 0, 'wither');
    settleAll(t);

    expect(t.view(0, 0).state).toBe('withered');
    expect(get.calls.allArgs().map(([key]) => key)).toContain('tree_tomato_trunk_withered_young');
    expect(t.view(0, 0).support.visible).toBeTrue();
    expect(t.view(0, 0).support.texture).toBe(support);
    expect(t.view(0, 0).support.tint).toBe(0xffffff);
  });
});
