import { ClimbingLeaf } from '../model/tree-visual';
import { PlotGrid } from '../model/plot-grid';
import { CropDataEntry } from '../model/types';
import { load } from '../persistence/planting-save';
import { DEFAULT_CROPS, SUPPORT_KINDS } from '../index';
import { DEFAULT_CROP_DATA } from '../testing/farming-test-kit';
import { CropPrototypes, DEFAULT_CROP_PROTOTYPES, resolveCropPrototype } from './crop-prototype';
import { CropDefinitionError, CropRegistry } from './crop-registry';
import { rollFruitSet } from './fruit-set';

describe('crop prototypes', () => {
  const orange: CropDataEntry = {
    id: 'orange_tree',
    displayName: 'crop.orange_tree',
    prototype: 'fruit_tree',
    seedItemId: 'orange_sapling',
    harvestItemId: 'orange',
    visual: {
      keyPrefix: 'tree_orange',
      fruit: { fruitId: 'orange', ripeness: { unripe: '#9acd32', ripening: '#ffb347', ripe: '#ff8c00' } },
    },
  };

  const problemsOf = (entries: CropDataEntry[], prototypes?: CropPrototypes): string[] => {
    try {
      new CropRegistry(entries, undefined, prototypes);
    } catch (e) {
      return (e as CropDefinitionError).problems;
    }
    return [];
  };

  it('resolves the apple tree to the full tree definition it had before prototypes existed', () => {
    const apple = DEFAULT_CROP_DATA.find((c) => c.id === 'apple_tree')!;

    expect(apple.seasons).toEqual(['spring', 'summer', 'autumn']);
    expect(apple.stages).toEqual([
      { name: 'sapling', daysRequired: 3, spriteKey: 'tree_apple_sapling' },
      { name: 'young', daysRequired: 5, spriteKey: 'tree_apple_young' },
      { name: 'mature', daysRequired: 0, spriteKey: 'tree_apple_mature' },
    ]);
    expect(apple.yield).toEqual({ min: 3, max: 6 });
    expect(apple.xpOnHarvest).toBe(20);
    expect(apple.requiredFarmingLevel).toBe(4);
    expect(apple.regrow).toEqual({ daysToRegrow: 4 });
    expect(apple.maxWitherDays).toBe(5);
    expect(apple.visual!.keyPrefix).toBe('tree_apple');
    expect(apple.visual!.trunk).toEqual({ width: 0.32, height: 0.8, color: '#7a4a21' });
    expect(apple.visual!.canopy.sizeByState['mature']).toEqual({ width: 3.45, height: 3.12 });
    expect(apple.visual!.canopy.hangingBoughs).toBeTrue();
    expect(apple.visual!.fruit!.fruitId).toBe('apple');
    expect(apple.visual!.fruit!.maxVisible).toBe(14);
    expect(apple.visual!.fruit!.scale).toBe(1.13);
    expect(apple.visual!.fruit!.slots!.length).toBe(14);
    expect(apple.visual!.seasonal!['winter']).toEqual({ bare: true });
    expect(apple.visual!.seasonal!['autumn']).toEqual({ leafColor: '#dda02c', tint: '#ffffff' });
    expect('prototype' in apple).toBeFalse();
  });

  it('ships the orange tree from the fruit_tree prototype', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('orange_tree')!;

    expect(crop.seedItemId).toBe('orange_sapling');
    expect(crop.harvestItemId).toBe('orange');
    expect(crop.visual!.keyPrefix).toBe('tree_orange');
    expect(crop.visual!.fruit!.fruitId).toBe('orange');
    expect(crop.visual!.fruit!.ripeness.ripe).toBe(0xff8c00);
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_orange_sapling', 'tree_orange_young', 'tree_orange_mature']);
  });

  it('gives the orange tree a wide round crown of small dark leaves on a slim, smooth trunk, with fruit spread over the crown', () => {
    const registry = new CropRegistry([...DEFAULT_CROPS]);
    const { trunk, canopy, fruit } = registry.get('orange_tree')!.visual!;
    const { width, height } = canopy.sizeByState.mature;

    expect(trunk.style).toBe('woody');
    expect(trunk.smooth).toBeTrue();
    expect(trunk.width).toBeLessThan(registry.get('apple_tree')!.visual!.trunk.width);
    expect(canopy.shape).toBe('round');
    expect(canopy.hangingBoughs).toBeFalse();
    expect({ width, height }).toEqual({ width: 4.55, height: 3.3 });
    expect(canopy.sizeByState.young).toEqual({ width: 2.65, height: 2.27 });
    // Small leaves on long twigs, a darker green than the apple's.
    expect(canopy.twigLeaves).toBeTrue();
    const lightness = (color: number) => ((color >> 16) & 255) + ((color >> 8) & 255) + (color & 255);
    expect(lightness(canopy.baseColor)).toBeLessThan(lightness(registry.get('apple_tree')!.visual!.canopy.baseColor));
    expect(fruit!.maxVisible).toBe(10);
    expect(fruit!.slots.length).toBe(fruit!.maxVisible);
    fruit!.slots.forEach((a, i) => fruit!.slots.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(0.3)));
  });

  it('ships the dragon tree (Dracaena draco) as an evergreen ornamental, grown only, with an umbrella crown and no fruit', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('dracaena_tree')!;
    const { trunk, canopy, fruit, stageStates, seasonal } = crop.visual!;

    expect(crop.ornamental).toBeTrue();
    expect(crop.seedItemId).toBe('dracaena_sapling');
    expect(crop.harvestItemId).toBe('dracaena');
    expect(crop.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_dracaena_mature']);
    expect(stageStates).toEqual(['mature']);
    expect(crop.yield).toEqual({ min: 0, max: 0 });
    expect(crop.regrow).toBeUndefined();
    expect(fruit).toBeUndefined();
    expect(trunk.style).toBe('woody');
    expect(trunk.smooth).toBeTrue();
    expect(canopy.shape).toBe('umbrella');
    expect(canopy.sizeByState.mature).toEqual({ width: 3.6, height: 3.6 });
    expect(seasonal?.spring?.blossom).toBeFalse();
    expect(seasonal?.winter?.bare).toBeFalse();
  });

  it('ships the Italian cypress as an evergreen ornamental, grown only, with a tall narrow column crown and no fruit', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('cypress_tree')!;
    const { trunk, canopy, fruit, stageStates } = crop.visual!;

    expect(crop.ornamental).toBeTrue();
    expect(crop.seedItemId).toBe('cypress_sapling');
    expect(crop.harvestItemId).toBe('cypress');
    expect(crop.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_cypress_mature']);
    expect(stageStates).toEqual(['mature']);
    expect(fruit).toBeUndefined();
    expect(trunk.style).toBe('woody');
    expect(canopy.shape).toBe('column');
    expect(canopy.sizeByState.mature.height).toBeGreaterThan(canopy.sizeByState.mature.width * 3);
    expect(canopy.baseColor).toBe(0x2f5e36);
  });

  it('ships the olive tree as an evergreen ornamental, grown only, with a wide, open, silver-green crown, a twisted gnarled trunk and no fruit', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('olive_tree')!;
    const { trunk, canopy, fruit, stageStates, seasonal } = crop.visual!;

    expect(crop.ornamental).toBeTrue();
    expect(crop.seedItemId).toBe('olive_sapling');
    expect(crop.harvestItemId).toBe('olive');
    expect(crop.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_olive_mature']);
    expect(stageStates).toEqual(['mature']);
    expect(fruit).toBeUndefined();
    expect(trunk.style).toBe('woody');
    expect(trunk.smooth).toBeUndefined();
    expect(trunk.twisted).toBeTrue();
    expect(canopy.shape).toBe('round');
    expect(canopy.sparse).toBeTrue();
    expect(canopy.hangingBoughs).toBeFalse();
    expect(canopy.sizeByState.mature.width).toBeGreaterThan(canopy.sizeByState.mature.height);
    expect(canopy.baseColor).toBe(0x8a9a6b);
    expect(seasonal?.winter?.bare).toBeFalse();
  });

  it('ships the pear tree from the fruit_tree prototype with pear-shaped fruit and a tall canopy of small leaves on long twigs, pointed at the top', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('pear_tree')!;
    const { trunk, canopy, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('pear_sapling');
    expect(crop.harvestItemId).toBe('pear');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_pear_sapling', 'tree_pear_young', 'tree_pear_mature']);
    expect(trunk.style).toBe('woody');
    expect(canopy.hangingBoughs).toBeFalse();
    expect(canopy.sizeByState.mature.height).toBeGreaterThan(canopy.sizeByState.mature.width);
    // Small leaves on long twigs, like the apple, on a slim trunk.
    expect(canopy.twigLeaves).toBeTrue();
    expect(trunk.width).toBe(0.3);
    // 20% taller than it was (canopy 3.4, trunk 0.8), with a crown pointed at the top and widest low down.
    expect(canopy.sizeByState.mature).toEqual({ width: 2.9, height: 4.08 });
    expect(trunk.height).toBe(0.96);
    expect(canopy.taper).toBe(0.6);
    fruit!.slots.forEach((a, i) => fruit!.slots.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(0.3)));
    expect(fruit!.fruitId).toBe('pear');
    expect(fruit!.shape).toBe('pear');
    expect(fruit!.maxVisible).toBe(10);
    expect(fruit!.slots.length).toBeGreaterThanOrEqual(fruit!.maxVisible);
    expect(fruit!.ripeness.ripe).toBe(0xb8c23a);
  });

  it('ships the avocado tree from the fruit_tree prototype with dark pear-shaped fruit, a wide open crown of long leaves and a slim trunk', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('avocado_tree')!;
    const { trunk, canopy, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('avocado_sapling');
    expect(crop.harvestItemId).toBe('avocado');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_avocado_sapling', 'tree_avocado_young', 'tree_avocado_mature']);
    expect(trunk.style).toBe('woody');
    expect(trunk.width).toBe(0.19);
    expect(canopy.shape).toBe('oval');
    expect(canopy.sparse).toBeTrue();
    expect(canopy.longLeaves).toBeTrue();
    expect(canopy.hangingBoughs).toBeFalse();
    expect(canopy.sizeByState.mature.width).toBeGreaterThan(canopy.sizeByState.mature.height);
    expect(fruit!.fruitId).toBe('avocado');
    expect(fruit!.shape).toBe('pear');
    expect(fruit!.scale).toBe(1.1);
    expect(fruit!.maxVisible).toBe(10);
    expect(fruit!.slots.length).toBe(10);
    expect(fruit!.ripeness.ripe).toBe(0x4a6b2a);
  });

  it('ships the mango tree from the fruit_tree prototype: an open dark crown of long leaves on a slim trunk 30% taller than the apple, hanging boughs and large golden kidney-shaped fruit', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('mango_tree')!;
    const { trunk, canopy, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('mango_sapling');
    expect(crop.harvestItemId).toBe('mango');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_mango_sapling', 'tree_mango_young', 'tree_mango_mature']);
    expect(crop.yield).toEqual({ min: 3, max: 6 });
    const apple = new CropRegistry([...DEFAULT_CROPS]).get('apple_tree')!.visual!;
    expect(trunk.style).toBe('woody');
    expect(trunk.width).toBeLessThan(apple.trunk.width);
    expect(trunk.height).toBeCloseTo(apple.trunk.height * 1.3, 5);
    expect(canopy.shape).toBe('round');
    expect(canopy.baseColor).toBe(0x2f6b2c);
    expect(canopy.sparse).toBeTrue();
    expect(canopy.longLeaves).toBeTrue();
    expect(canopy.hangingBoughs).toBeTrue();
    expect(canopy.sizeByState.mature).toEqual({ width: 3.5, height: 3.54 });
    expect(canopy.sizeByState.sapling.width).toBeLessThan(canopy.sizeByState.young.width);
    expect(fruit!.fruitId).toBe('mango');
    expect(fruit!.shape).toBe('mango');
    expect(fruit!.scale).toBe(1.2);
    expect(fruit!.maxVisible).toBe(12);
    expect(fruit!.slots.length).toBe(12);
    expect(fruit!.slots.filter((s) => s.y >= 1).length).toBe(4);
    expect(fruit!.ripeness.ripe).toBe(0xf5b82e);
    fruit!.slots.forEach((a, i) => fruit!.slots.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(0.3)));
  });

  it('ships the guava tree from the fruit_tree prototype: a tall open crown of broad leaves on limbs from low on a smooth pale trunk, light green fruit in clusters', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('guava_tree')!;
    const { trunk, canopy, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('guava_sapling');
    expect(crop.harvestItemId).toBe('guava');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_guava_sapling', 'tree_guava_young', 'tree_guava_mature']);
    expect(crop.yield).toEqual({ min: 3, max: 6 });
    expect(trunk.style).toBe('woody');
    expect(trunk.smooth).toBeTrue();
    expect(trunk.lowBranches).toBeTrue();
    expect(trunk.color).toBe(0xb08466);
    expect(canopy.shape).toBe('round');
    expect(canopy.broadLeaves).toBeTrue();
    expect(canopy.hangingBoughs).toBeFalse();
    // 20% taller than its 2.6 x 2.6 first draft.
    expect(canopy.sizeByState.mature).toEqual({ width: 2.6, height: 3.12 });
    expect(trunk.height).toBe(0.96);
    expect(canopy.sizeByState.sapling.width).toBeLessThan(canopy.sizeByState.young.width);
    expect(canopy.sizeByState.young.width).toBeLessThan(canopy.sizeByState.mature.width);
    expect(fruit!.fruitId).toBe('guava');
    expect(fruit!.shape).toBe('round');
    expect(fruit!.scale).toBe(1);
    expect(fruit!.maxVisible).toBe(10);
    expect(fruit!.slots.length).toBe(10);
    expect(fruit!.ripeness.ripe).toBe(0xb5d45a);
    const { width, height } = canopy.sizeByState.mature;
    fruit!.slots.forEach((s) => expect(Math.hypot(s.x / (width / 2), s.y / (height / 2))).toBeLessThanOrEqual(0.85));
    fruit!.slots.forEach((a, i) => fruit!.slots.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(0.3)));
    // Every fruit hangs next to another one: guavas ripen in clusters.
    fruit!.slots.forEach((a) => expect(fruit!.slots.some((b) => b !== a && Math.hypot(a.x - b.x, a.y - b.y) <= 0.35)).toBeTrue());
  });

  it('ships the tamarind tree from the fruit_tree prototype: 80% taller than before on a slim, straight, clean trunk, a feathery crown with no hanging boughs, and brown beaded pods', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('tamarind_tree')!;
    const { trunk, canopy, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('tamarind_sapling');
    expect(crop.harvestItemId).toBe('tamarind');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_tamarind_sapling', 'tree_tamarind_young', 'tree_tamarind_mature']);
    expect(crop.yield).toEqual({ min: 3, max: 6 });
    expect(trunk.style).toBe('woody');
    expect(trunk.width).toBe(0.28);
    expect(trunk.height).toBe(2);
    expect(trunk.smooth).toBeTrue();
    expect(trunk.straight).toBeTrue();
    expect(canopy.shape).toBe('round');
    expect(canopy.hangingBoughs).toBeFalse();
    expect(canopy.pinnateLeaves).toBeTrue();
    expect(canopy.baseColor).toBe(0x6e9e3a);
    // The first tamarind stood 3.3 tiles tall.
    expect(canopy.sizeByState.mature.height).toBeGreaterThanOrEqual(3.3 * 1.8);
    expect(canopy.sizeByState.mature.width).toBe(3.5);
    expect(canopy.sizeByState.sapling.height).toBeLessThan(canopy.sizeByState.young.height);
    expect(canopy.sizeByState.young.height).toBeLessThan(canopy.sizeByState.mature.height);
    expect(fruit!.fruitId).toBe('tamarind');
    expect(fruit!.shape).toBe('beaded');
    expect(fruit!.scale).toBe(0.9);
    expect(fruit!.maxVisible).toBe(14);
    expect(fruit!.slots.length).toBe(14);
    expect(fruit!.ripeness.ripe).toBe(0x8b5a2b);
    // The crown sits on the trunk top less the quarter of the trunk it overlaps; every pod hangs inside 85% of it.
    const crown = { x: canopy.sizeByState.mature.width / 2, y: (canopy.sizeByState.mature.height - trunk.height * 0.75) / 2 };
    fruit!.slots.forEach((s) => expect(Math.hypot(s.x / crown.x, s.y / crown.y)).toBeLessThanOrEqual(0.85));
    fruit!.slots.forEach((a, i) => fruit!.slots.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(0.3)));
  });

  it('ships the rambutan tree from the fruit_tree prototype: thick trunk, wide open crown of small dark leaves, no hanging boughs, hairy fruit in clusters', () => {
    const registry = new CropRegistry([...DEFAULT_CROPS]);
    const crop = registry.get('rambutan_tree')!;
    const { trunk, canopy, fruit } = crop.visual!;
    const heightOf = (id: string) => registry.get(id)!.visual!.canopy.sizeByState.mature.height;

    expect(crop.seedItemId).toBe('rambutan_sapling');
    expect(crop.harvestItemId).toBe('rambutan');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_rambutan_sapling', 'tree_rambutan_young', 'tree_rambutan_mature']);
    expect(crop.yield).toEqual({ min: 3, max: 6 });
    expect(trunk.style).toBe('woody');
    expect(trunk.width).toBe(0.45);
    expect(canopy.shape).toBe('round');
    expect(canopy.hangingBoughs).toBeFalse();
    expect(canopy.broadLeaves).toBeTrue();
    expect(canopy.baseColor).toBe(0x1e6640);
    expect(canopy.baseColor).not.toBe(registry.get('mango_tree')!.visual!.canopy.baseColor);
    expect(canopy.baseColor).not.toBe(registry.get('guava_tree')!.visual!.canopy.baseColor);
    // Taller than the mango, shorter than the tamarind, and wider than tall.
    expect(heightOf('rambutan_tree')).toBeGreaterThan(heightOf('mango_tree'));
    expect(heightOf('rambutan_tree')).toBeLessThan(heightOf('tamarind_tree'));
    expect(canopy.sizeByState.mature.width).toBeGreaterThan(registry.get('mango_tree')!.visual!.canopy.sizeByState.mature.width);
    expect(canopy.sizeByState.sapling.height).toBeLessThan(canopy.sizeByState.young.height);
    expect(canopy.sizeByState.young.height).toBeLessThan(canopy.sizeByState.mature.height);
    expect(fruit!.fruitId).toBe('rambutan');
    expect(fruit!.shape).toBe('hairy');
    expect(fruit!.scale).toBe(0.9);
    expect(fruit!.maxVisible).toBe(14);
    expect(fruit!.slots.length).toBe(14);
    expect(fruit!.ripeness.ripe).toBe(0xd7263d);
    // Every fruit hangs inside 85% of the crown.
    const crown = { x: canopy.sizeByState.mature.width / 2, y: (canopy.sizeByState.mature.height - trunk.height * 0.75) / 2 };
    fruit!.slots.forEach((s) => expect(Math.hypot(s.x / crown.x, s.y / crown.y)).toBeLessThanOrEqual(0.85));
    // Fruit grows in bunches: four clusters of slots (each within 0.45 of a neighbour, as a broad-leaf twig groups them), three or four apiece.
    const clusters: number[][] = [];
    fruit!.slots.forEach((s, i) => {
      const near = clusters.filter((c) => c.some((j) => Math.hypot(fruit!.slots[j].x - s.x, fruit!.slots[j].y - s.y) <= 0.45));
      clusters.splice(0, clusters.length, ...clusters.filter((c) => !near.includes(c)), [...near.flat(), i]);
    });
    expect(clusters.length).toBe(4);
    clusters.forEach((c) => expect(c.length).toBeGreaterThanOrEqual(3));
    fruit!.slots.forEach((a, i) => fruit!.slots.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(0.3)));
  });

  it('ships the longan tree from the fruit_tree prototype: a tall rough trunk, an open crown of small compound leaves with hanging boughs, and small tan fruit in clusters', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('longan_tree')!;
    const { trunk, canopy, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('longan_sapling');
    expect(crop.harvestItemId).toBe('longan');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_longan_sapling', 'tree_longan_young', 'tree_longan_mature']);
    expect(crop.yield).toEqual({ min: 3, max: 6 });
    const apple = new CropRegistry([...DEFAULT_CROPS]).get('apple_tree')!.visual!;
    expect(trunk.style).toBe('woody');
    expect(trunk.smooth).toBeFalsy();
    expect(trunk.height).toBeCloseTo(apple.trunk.height * 1.4, 5);
    expect(trunk.color).toBe(0x6b5038);
    expect(canopy.shape).toBe('round');
    expect(canopy.baseColor).toBe(0x3f6f2e);
    expect(canopy.sparse).toBeTrue();
    expect(canopy.pinnateLeaves).toBeTrue();
    expect(canopy.longLeaves).toBeFalsy();
    expect(canopy.hangingBoughs).toBeTrue();
    expect(canopy.sizeByState.mature).toEqual({ width: 3.2, height: 3 });
    expect(canopy.sizeByState.sapling.width).toBeLessThan(canopy.sizeByState.young.width);
    expect(canopy.sizeByState.young.width).toBeLessThan(canopy.sizeByState.mature.width);
    expect(fruit!.fruitId).toBe('longan');
    expect(fruit!.shape).toBe('round');
    expect(fruit!.scale).toBe(0.7);
    expect(fruit!.maxVisible).toBe(14);
    expect(fruit!.slots.length).toBe(14);
    expect(fruit!.ripeness.ripe).toBe(0xc9a060);
    // Ten fruit on the crown, inside 85% of it (the crown sits on the trunk top less the quarter it overlaps), two on each side's boughs.
    const onBoughs = fruit!.slots.filter((s) => s.y >= 1);
    expect(onBoughs.length).toBe(4);
    expect(onBoughs.filter((s) => s.x > 0).length).toBe(2);
    const crown = { x: canopy.sizeByState.mature.width / 2, y: (canopy.sizeByState.mature.height - trunk.height * 0.75) / 2 };
    fruit!.slots.filter((s) => s.y < 1).forEach((s) => expect(Math.hypot(s.x / crown.x, s.y / crown.y)).toBeLessThanOrEqual(0.85));
    fruit!.slots.forEach((a, i) => fruit!.slots.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(0.3)));
    // Longans hang in bunches: every fruit has a neighbour close by.
    fruit!.slots.forEach((a) => expect(fruit!.slots.some((b) => b !== a && Math.hypot(a.x - b.x, a.y - b.y) <= 0.35)).toBeTrue());
  });

  it('ships the durian tree from the fruit_tree prototype with large round fruit and a tall canopy', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('durian_tree')!;
    const { trunk, canopy, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('durian_sapling');
    expect(crop.harvestItemId).toBe('durian');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_durian_sapling', 'tree_durian_young', 'tree_durian_mature']);
    expect(trunk.style).toBe('woody');
    expect(canopy.shape).toBe('cone');
    expect(canopy.baseColor).toBe(0x4e6326);
    expect(canopy.hangingBoughs).toBeFalse();
    expect(canopy.sizeByState.mature.height).toBeGreaterThan(canopy.sizeByState.mature.width);
    expect(fruit!.fruitId).toBe('durian');
    expect(fruit!.shape).toBe('durian');
    expect(fruit!.scale).toBeCloseTo(2.28, 3);
    expect(fruit!.maxVisible).toBe(5);
    expect(crop.fruitSet).toEqual(jasmine.objectContaining({ min: 2, max: 5, perFruit: 1 }));
    expect(fruit!.slots.length).toBeGreaterThanOrEqual(fruit!.maxVisible);
    expect(fruit!.ripeness.ripe).toBe(0xb8a040);
    fruit!.slots.forEach((a, i) => fruit!.slots.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(0.3)));
  });

  it('ships the banana tree from the fruit_tree prototype', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('banana_tree')!;

    expect(crop.seedItemId).toBe('banana_sapling');
    expect(crop.harvestItemId).toBe('banana');
    expect(crop.visual!.keyPrefix).toBe('tree_banana');
    expect(crop.visual!.fruit!.fruitId).toBe('banana');
    expect(crop.visual!.fruit!.ripeness.ripe).toBe(0xffe135);
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_banana_sapling', 'tree_banana_young', 'tree_banana_mature']);
  });

  it('builds the banana tree on the herbaceous_plant model: a tall pseudo-stem, fronds and bunches, year-round', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('banana_tree')!;
    const { trunk, canopy, fruit, seasonal } = crop.visual!;

    expect(crop.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(trunk.style).toBe('stem');
    expect(trunk.height).toBe(1.76);
    expect(trunk.width).toBe(0.3);
    expect(trunk.color).toBe(0x6e9e3a);
    expect(canopy.shape).toBe('fronds');
    expect(canopy.fronds).toEqual({ count: 9, droop: 0.85, drape: 0.62 });
    expect(canopy.sizeByState.mature).toEqual({ width: 3.38, height: 3.5 });
    expect(canopy.baseColor).toBe(0x3e9a3a);
    expect(canopy.variantColors).toEqual([0xffffff, 0xf0ffd0]);
    expect(fruit!.shape).toBe('bunch');
    expect(fruit!.scale).toBe(1.7);
    expect(fruit!.maxVisible).toBe(4);
    expect(fruit!.slots.length).toBe(fruit!.maxVisible);
    // The bunches lean in so their tops meet under the crown: left ones clockwise, right ones counter-clockwise.
    fruit!.slots.forEach((s) => expect(Math.sign(s.tilt ?? 0)).toBe(-Math.sign(s.x)));
    expect(seasonal!.spring).toEqual({ blossom: false });
    expect(seasonal!.autumn).toEqual({ tint: 0xffffff });
    expect(seasonal!.winter).toEqual({ bare: false });
  });

  it('ships the coconut tree on the herbaceous_plant model: a tall brown stem, a wide frond crown and coconuts at its top', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('coconut_tree')!;
    const { keyPrefix, trunk, canopy, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('coconut_sapling');
    expect(crop.harvestItemId).toBe('coconut');
    expect(keyPrefix).toBe('tree_coconut');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_coconut_sapling', 'tree_coconut_young', 'tree_coconut_mature']);
    expect(crop.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(trunk).toEqual({ width: 0.3, height: 3, color: 0x8a7a4a, style: 'stem' });
    expect(canopy.shape).toBe('fronds');
    expect(canopy.fronds).toEqual({ count: 11, droop: 0.75, drape: 0.43, leaflets: true });
    expect(canopy.sizeByState.mature).toEqual({ width: 4.3, height: 4.9 });
    expect(canopy.baseColor).toBe(0x4f9a38);
    expect(fruit!.fruitId).toBe('coconut');
    expect(fruit!.shape).toBe('coconut');
    expect(fruit!.scale).toBe(1.5);
    expect(fruit!.ripeness.ripe).toBe(0x8a4e26);
    expect(fruit!.slots.length).toBe(fruit!.maxVisible);
    // Only bunches use `tilt`, so the nuts carry none; they crowd round the stem top instead of hanging free.
    fruit!.slots.forEach((s) => {
      expect(s.tilt).toBeUndefined();
      expect(Math.abs(s.x)).toBeLessThan(0.5);
    });
  });

  it('sets 3 to 8 coconuts, one per visible nut', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('coconut_tree')!;

    expect(crop.fruitSet).toEqual({
      min: 3,
      max: 8,
      perFruit: 1,
      season: { spring: 0, summer: 1, autumn: 0, winter: -1 },
      weather: { sunny: 0, cloudy: 0, rainy: 1, stormy: -1, snowy: -1 },
    });
    expect(crop.yield).toEqual({ min: 3, max: 8 });
    expect(crop.fruitSet!.max).toBe(crop.visual!.fruit!.maxVisible);
  });

  it('ships the rice plant on the herbaceous_plant model: a wide clump of blades with grain stalks all over it, fanning outwards', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('rice_plant')!;
    const { keyPrefix, trunk, canopy, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('rice_seed');
    expect(crop.harvestItemId).toBe('rice');
    expect(keyPrefix).toBe('tree_rice');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_rice_sapling', 'tree_rice_young', 'tree_rice_mature']);
    expect(crop.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(trunk).toEqual({ width: 0.14, height: 0.42, color: 0x7fae3c, style: 'stem' });
    expect(canopy.shape).toBe('blades');
    expect(canopy.fronds).toEqual({ count: 7, droop: 0.75, drape: 0.9, blade: 0.5, spread: 0.68 });
    expect(canopy.sizeByState.mature).toEqual({ width: 2.8, height: 1.47 });
    expect(canopy.baseColor).toBe(0x5cae35);
    expect(fruit!.fruitId).toBe('rice');
    expect(fruit!.shape).toBe('stalk');
    expect(fruit!.ripeness.ripe).toBe(0xe0a43a);
    expect(fruit!.slots.length).toBe(fruit!.maxVisible);
    // Stalks are rooted inside the patch of ground the blades grow from and lean to the side they stand on.
    fruit!.slots.forEach((s) => {
      expect(Math.abs(s.x)).toBeLessThanOrEqual((canopy.sizeByState.mature.width * canopy.fronds.spread!) / 2);
      expect(Math.sign(s.tilt ?? 0)).toBe(Math.sign(s.x));
    });
    // Filled in this order, any number of stalks stands as evenly left as right.
    for (let count = crop.fruitSet!.min; count <= crop.fruitSet!.max; count++) {
      expect(Math.abs(fruit!.slots.slice(0, count).reduce((sum, s) => sum + Math.sign(s.x), 0))).toBeLessThanOrEqual(1);
    }
  });

  it('harvests rice once: the plant is gone afterwards and must be sown again', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('rice_plant')!;

    expect(crop.regrow!.maxHarvests).toBe(1);
  });

  it('sets 17 to 29 stalks of 6 rice each', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('rice_plant')!;

    expect(crop.fruitSet).toEqual({
      min: 17,
      max: 29,
      perFruit: 6,
      season: { spring: 0, summer: 3, autumn: 0, winter: -3 },
      weather: { sunny: 0, cloudy: 0, rainy: 3, stormy: -3, snowy: -3 },
    });
    expect(crop.yield).toEqual({ min: 102, max: 174 });
    expect(crop.fruitSet!.max).toBe(crop.visual!.fruit!.maxVisible);
  });

  it('ships sugarcane on the herbaceous_plant model: a clump of purple canes, narrow whole leaves and plumes at the top', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('sugarcane_plant')!;
    const { keyPrefix, trunk, canopy, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('sugarcane_seed');
    expect(crop.harvestItemId).toBe('sugarcane');
    expect(keyPrefix).toBe('tree_sugarcane');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_sugarcane_sapling', 'tree_sugarcane_young', 'tree_sugarcane_mature']);
    expect(crop.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(trunk).toEqual({ width: 0.6, height: 2.4, color: 0x6a2f4f, style: 'cane' });
    expect(trunk.height).toBeGreaterThanOrEqual(trunk.width * 3);
    expect(canopy.shape).toBe('fronds');
    expect(canopy.fronds).toEqual({ count: 13, droop: 0.9, drape: 0.5, blade: 0.35, torn: false });
    expect(canopy.sizeByState.mature).toEqual({ width: 2.8, height: 3.6 });
    expect(canopy.baseColor).toBe(0x5aa03a);
    expect(fruit!.fruitId).toBe('sugarcane');
    expect(fruit!.shape).toBe('panicle');
    expect(fruit!.ripeness.ripe).toBe(0xeadcea);
    expect(fruit!.slots.length).toBe(fruit!.maxVisible);
    // The plumes rise from the cane tops and arch outward: left ones clockwise, right ones counter-clockwise.
    fruit!.slots.forEach((s) => expect(Math.sign(s.tilt ?? 0)).toBe(-Math.sign(s.x)));
  });

  it('sets 1 to 4 flowering canes of 3 sugarcane each, more in a sunny summer', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('sugarcane_plant')!;

    expect(crop.fruitSet).toEqual({
      min: 1,
      max: 4,
      perFruit: 3,
      season: { spring: 0, summer: 1, autumn: 0, winter: -1 },
      weather: { sunny: 1, cloudy: 0, rainy: 0, stormy: -1, snowy: -1 },
    });
    expect(crop.yield).toEqual({ min: 3, max: 12 });
    expect(crop.fruitSet!.max).toBe(crop.visual!.fruit!.maxVisible);
  });

  it('ships herbaceous_plant as a reusable model: stem, fronds, evergreen, no blossom', () => {
    const problems: string[] = [];
    const resolved = resolveCropPrototype({ id: 'test_herb', prototype: 'herbaceous_plant' } as CropDataEntry, DEFAULT_CROP_PROTOTYPES, (m) => problems.push(m)) as unknown as Record<string, unknown>;
    const visual = resolved['visual'] as { trunk: { style: string; color: string }; canopy: { shape: string }; seasonal: unknown };

    expect(problems).toEqual([]);
    expect(resolved['seasons']).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(visual.trunk.style).toBe('stem');
    expect(visual.trunk.color).toBe('#6e9e3a');
    expect(visual.canopy.shape).toBe('fronds');
    expect(visual.seasonal).toEqual({ spring: { blossom: false }, autumn: { tint: '#ffffff' }, winter: { bare: false } });
  });

  it('defaults trunk.style to woody, canopy fronds and fruit.shape to round', () => {
    const visual = new CropRegistry([...DEFAULT_CROPS]).get('apple_tree')!.visual!;

    expect(visual.trunk.style).toBe('woody');
    expect(visual.canopy.fronds).toEqual({ count: 7, droop: 0.5, drape: 0.25 });
    expect(visual.fruit!.shape).toBe('round');
  });

  describe('climbing_plant model', () => {
    const climber = (visual: object = {}, prototype = 'climbing_plant') =>
      new CropRegistry([
        { ...orange, prototype, visual: { keyPrefix: 'tree_orange', fruit: { fruitId: 'orange', ripeness: orange.visual!.fruit!.ripeness }, ...visual } } as never,
      ]).get('orange_tree')!;

    it('grows a vine on a bamboo pole with leaves and hanging fruit, all year round', () => {
      const crop = climber();
      const { support, vine, leaf, trunk, canopy, fruit, seasonal } = crop.visual!;

      expect(trunk.style).toBe('vine');
      expect(canopy.shape).toBe('vines');
      expect(support).toEqual(jasmine.objectContaining({ kind: 'pole', material: 'bamboo', height: 2, width: 0.16, net: false }));
      expect(vine).toEqual(jasmine.objectContaining({ coils: 4, coilDirection: 'ccw', tendrils: 0, climb: { sapling: 0.3, young: 0.65, mature: 1 } }));
      expect(leaf).toEqual(jasmine.objectContaining({ shape: 'heart', frontRatio: 0.2, color: 0x3f8f3a }));
      expect(fruit!.slots.length).toBeGreaterThanOrEqual(fruit!.maxVisible);
      expect(crop.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
      expect([seasonal!.spring!.blossom, seasonal!.autumn!.tint, seasonal!.winter!.bare]).toEqual([false, 0xffffff, false]);
    });

    it('takes every kind of support', () => {
      SUPPORT_KINDS.forEach((kind) => expect(climber({ support: { kind } }).visual!.support!.kind).toBe(kind));
    });

    it('keeps the support of every shipped climber at 0.9 times the mature plant or more', () => {
      const climbers = new CropRegistry([...DEFAULT_CROPS]).all().filter((crop) => crop.visual?.support);
      expect(climbers.map((crop) => crop.id)).toContain('tomato_plant');
      climbers.forEach(({ visual }) => expect(visual!.support!.height).toBeGreaterThanOrEqual(visual!.canopy.sizeByState.mature.height * 0.9));
    });
  });

  it('ships the tomato plant as a climber tied to a pole', () => {
    const registry = new CropRegistry([...DEFAULT_CROPS]);
    const crop = registry.get('tomato_plant')!;
    const { trunk, canopy, fruit, support, vine, leaf, flower, keyPrefix } = crop.visual!;

    expect(keyPrefix).toBe('tree_tomato');
    expect(crop.seedItemId).toBe('tomato_seedling');
    expect(crop.harvestItemId).toBe('tomato');
    expect(crop.displayName).toBe('crop.tomato');
    expect(crop.seasons).toEqual(['spring', 'summer']);
    expect(crop.stages.map((s) => [s.name, s.daysRequired, s.spriteKey])).toEqual([
      ['sapling', 2, 'tree_tomato_sapling'],
      ['young', 3, 'tree_tomato_young'],
      ['mature', 0, 'tree_tomato_mature'],
    ]);
    expect(crop.yield).toEqual({ min: 2, max: 5 });
    expect(crop.regrow).toEqual({ daysToRegrow: 3 });
    expect(trunk.style).toBe('vine');
    expect(canopy.shape).toBe('vines');
    expect(support).toEqual(jasmine.objectContaining({ kind: 'pole', material: 'bamboo', ties: 4 }));
    expect(vine!.coils).toBe(0);
    expect(leaf!.shape).toBe('pinnate');
    expect(flower!.shape).toBe('star');
    expect(fruit!.fruitId).toBe('tomato');
    expect(fruit!.shape).toBe('round');
    expect(fruit!.ripeness.ripe).toBe(0xe53935);
    expect(fruit!.slots.length).toBeGreaterThanOrEqual(fruit!.maxVisible);
  });

  it('ships the dragon fruit as a leafless climber on a ringed concrete post', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('dragon_fruit_plant')!;
    const { trunk, canopy, support, leaf, vine, flower, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('dragon_fruit_sapling');
    expect(crop.harvestItemId).toBe('dragon_fruit');
    expect(crop.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(trunk.style).toBe('vine');
    expect(canopy.shape).toBe('vines');
    expect(support).toEqual(jasmine.objectContaining({ kind: 'post_ring', material: 'concrete', height: 1.9, width: 0.3, color: 0x9a9a92 }));
    expect(support!.ring).toEqual({ radius: 0.75, color: 0x5a5a58 });
    expect(support!.height).toBeGreaterThanOrEqual(canopy.sizeByState.mature.height * 0.9);
    expect(leaf).toEqual(jasmine.objectContaining({ shape: 'rib', count: 9, lobes: 3, serrated: true, veins: false }));
    expect(vine).toEqual(jasmine.objectContaining({ coils: 0, tendrils: 0 }));
    expect(flower!.shape).toBe('bloom');
    expect(fruit!.shape).toBe('dragon');
    expect(crop.visual!.seasonal).toEqual({ spring: { blossom: false }, autumn: { tint: 0xffffff }, winter: { bare: false } });
  });

  it('gives the dragon fruit 1 to 4 fruit hanging clear of its thick post, alternating sides', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('dragon_fruit_plant')!;
    const { slots, maxVisible } = crop.visual!.fruit!;

    expect(crop.fruitSet).toEqual({
      min: 1,
      max: 4,
      perFruit: 2,
      season: { spring: 0, summer: 1, autumn: 1, winter: -2 },
      weather: { sunny: 1, cloudy: 0, rainy: -1, stormy: -1, snowy: -3 },
    });
    expect(crop.yield).toEqual({ min: 2, max: 8 });
    expect(maxVisible).toBe(4);
    slots.forEach((slot, i) => {
      expect(Math.abs(slot.x)).toBeGreaterThanOrEqual(0.35);
      expect(Math.abs(slot.tilt!)).toBeLessThanOrEqual(10);
      if (i > 0) expect(Math.sign(slot.x)).toBe(-Math.sign(slots[i - 1].x));
    });
  });

  it('ships the cucumber on the climbing_plant model: lobed heart leaves and yellow trumpets on a netted bamboo trellis', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('cucumber_vine')!;
    const { keyPrefix, trunk, canopy, support, vine, leaf, flower, fruit } = crop.visual!;

    expect(crop.seedItemId).toBe('cucumber_seed');
    expect(crop.harvestItemId).toBe('cucumber');
    expect(keyPrefix).toBe('tree_cucumber');
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_cucumber_sapling', 'tree_cucumber_young', 'tree_cucumber_mature']);
    expect(crop.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(trunk).toEqual(jasmine.objectContaining({ style: 'vine', color: 0x5f9a35 }));
    expect(canopy.shape).toBe('vines');
    expect(canopy.sizeByState.mature).toEqual({ width: 1.8, height: 1.95 });
    expect(support).toEqual(jasmine.objectContaining({ kind: 'trellis', material: 'bamboo', height: 2, crossbars: 2, net: true }));
    expect(vine).toEqual(jasmine.objectContaining({ coils: 3, coilDirection: 'ccw', tendrils: 6, tendrilColor: 0x7fae4a }));
    expect(leaf).toEqual(jasmine.objectContaining({ shape: 'heart', count: 14, lobes: 3, serrated: true, frontRatio: 0.2 }));
    expect(flower).toEqual({ shape: 'trumpet', color: 0xf4d03a, size: 0.09 });
    expect(fruit).toEqual(jasmine.objectContaining({ fruitId: 'cucumber', shape: 'cylinder', pattern: 'bumps', stalk: 2, scale: 1.2 }));
  });

  it('sets 2 to 6 pairs of cucumbers, more in spring and summer, hanging in the lower half of the leaves', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('cucumber_vine')!;
    const { fruit } = crop.visual!;

    expect(crop.fruitSet).toEqual({
      min: 2,
      max: 6,
      perFruit: 2,
      season: { spring: 1, summer: 1, autumn: 0, winter: -2 },
      weather: { sunny: 0, cloudy: 0, rainy: 0, stormy: -1, snowy: -2 },
    });
    expect(crop.yield).toEqual({ min: 4, max: 12 });
    expect(fruit!.maxVisible).toBeGreaterThanOrEqual(crop.fruitSet!.max);
    expect(fruit!.slots.length).toBe(fruit!.maxVisible);
    fruit!.slots.forEach((s) => {
      expect(s.y).toBeGreaterThanOrEqual(0.25);
      expect(s.y).toBeLessThanOrEqual(0.8);
      expect(Math.abs(s.tilt!)).toBeGreaterThanOrEqual(3);
      expect(Math.abs(s.tilt!)).toBeLessThanOrEqual(10);
      expect(Math.sign(s.tilt!)).toBe(-Math.sign(s.x));
    });
  });

  it('ships the passion fruit on a wooden trellis with three bars and no net', () => {
    const crop = new CropRegistry([...DEFAULT_CROPS]).get('passion_fruit_vine')!;
    const { support, vine, leaf, flower, fruit } = crop.visual!;

    expect([crop.seedItemId, crop.harvestItemId]).toEqual(['passion_fruit_sapling', 'passion_fruit']);
    expect(support).toEqual(jasmine.objectContaining({ kind: 'trellis', material: 'wood', crossbars: 3, net: false }));
    expect(vine!.tendrils).toBe(7);
    expect(leaf).toEqual(jasmine.objectContaining({ shape: 'palmate', lobes: 3, serrated: true }));
    expect(flower!.shape).toBe('corona');
    expect(fruit!.shape).toBe('passion');
  });

  it('ships the pumpkin vine and the winter melon from one squash_plant model, with no field pumpkin', () => {
    const registry = new CropRegistry([...DEFAULT_CROPS]);
    const pumpkin = registry.get('pumpkin_vine')!;
    const melon = registry.get('winter_melon_vine')!;

    expect(registry.get('pumpkin')).toBeUndefined();
    expect(pumpkin.harvestItemId).toBe('pumpkin');
    expect(pumpkin.visual!.support).toEqual(jasmine.objectContaining({ kind: 'trellis', net: true }));
    expect(melon.visual!.support).toEqual(pumpkin.visual!.support);
    expect({ ...(melon.visual!.leaf as ClimbingLeaf), frontRatio: 0 }).toEqual(pumpkin.visual!.leaf as ClimbingLeaf);
    expect({ ...melon.fruitSet!, min: 2 }).toEqual(pumpkin.fruitSet!);
    expect(pumpkin.visual!.fruit).toEqual(jasmine.objectContaining({ shape: 'melon', pattern: 'ribs', sling: 'cloth' }));
    expect(melon.visual!.fruit).toEqual(jasmine.objectContaining({ shape: 'cylinder', sling: 'cloth' }));
    expect(melon.visual!.fruit!.pattern).toBeUndefined();
  });

  it('always shows at least two pumpkins with no leaf over them', () => {
    const { fruitSet, visual } = new CropRegistry([...DEFAULT_CROPS]).get('pumpkin_vine')!;

    expect((visual!.leaf as ClimbingLeaf).frontRatio).toBe(0);
    (['spring', 'summer', 'autumn', 'winter'] as const).forEach((season) =>
      (['sunny', 'cloudy', 'rainy', 'stormy', 'snowy'] as const).forEach((weather) =>
        expect(rollFruitSet(fruitSet!, season, weather, { int: (min) => min })).withContext(`${season} ${weather}`).toBeGreaterThanOrEqual(2),
      ),
    );
  });

  it('ships the two beans coiling up a tripod without tendrils: winged pods, and plain pods 3.2 times as long', () => {
    const registry = new CropRegistry([...DEFAULT_CROPS]);
    const winged = registry.get('winged_bean_vine')!.visual!;
    const yardlong = registry.get('yardlong_bean_vine')!.visual!;

    [winged, yardlong].forEach(({ support, vine, leaf, flower, fruit }) => {
      expect(support!.kind).toBe('tripod');
      expect(vine).toEqual(jasmine.objectContaining({ coils: 6, coilDirection: 'ccw', tendrils: 0 }));
      expect(leaf!.shape).toBe('trifoliate');
      expect(flower!.shape).toBe('pea');
      expect(fruit).toEqual(jasmine.objectContaining({ shape: 'pod', maxVisible: 8 }));
    });
    expect(winged.fruit!.winged).toBeTrue();
    expect(yardlong.fruit!.winged).toBeFalse();
    expect(yardlong.fruit!.length).toBe(3.2);
  });

  it('ships the bottle gourd and the luffa hanging from a bamboo arbor', () => {
    const registry = new CropRegistry([...DEFAULT_CROPS]);
    const gourd = registry.get('bottle_gourd_vine')!.visual!;
    const luffa = registry.get('luffa_vine')!.visual!;

    [gourd, luffa].forEach(({ support }) => expect(support).toEqual(jasmine.objectContaining({ kind: 'arbor', material: 'bamboo', crossbars: 2 })));
    expect(gourd.leaf).toEqual(jasmine.objectContaining({ shape: 'heart', serrated: false }));
    expect(gourd.fruit!.shape).toBe('gourd');
    expect(luffa.leaf).toEqual(jasmine.objectContaining({ shape: 'palmate', lobes: 5 }));
    expect(luffa.fruit).toEqual(jasmine.objectContaining({ shape: 'cylinder', pattern: 'ribbed' }));
  });

  it('ships purple and green grapes from one woody grape_vine whose leaves turn in autumn', () => {
    const registry = new CropRegistry([...DEFAULT_CROPS]);
    const purple = registry.get('purple_grape_vine')!;
    const green = registry.get('green_grape_vine')!;

    expect(purple.visual!.support).toEqual(jasmine.objectContaining({ kind: 'arbor', material: 'wood' }));
    expect(purple.visual!.vine!.woody).toBeTrue();
    expect(purple.visual!.autumnColor).toBeTrue();
    expect(purple.visual!.fruit!.shape).toBe('cluster');
    expect({ ...green.visual!, keyPrefix: '', fruit: null }).toEqual({ ...purple.visual!, keyPrefix: '', fruit: null });
    expect([purple.harvestItemId, green.harvestItemId]).toEqual(['purple_grape', 'green_grape']);
    expect(registry.get('tomato_plant')!.visual!.autumnColor).toBeUndefined();
  });

  it('ships a bare striped watermelon on a wooden trellis and a cantaloupe in a net sling on a metal one', () => {
    const registry = new CropRegistry([...DEFAULT_CROPS]);
    const watermelon = registry.get('watermelon')!.visual!;
    const cantaloupe = registry.get('cantaloupe_vine')!.visual!;

    expect(watermelon.support).toEqual(jasmine.objectContaining({ kind: 'trellis', material: 'wood', net: true }));
    expect(watermelon.leaf).toEqual(jasmine.objectContaining({ shape: 'lobed', lobes: 5 }));
    expect(watermelon.fruit).toEqual(jasmine.objectContaining({ shape: 'melon', pattern: 'stripes' }));
    expect(watermelon.fruit!.sling).toBeUndefined();
    expect(cantaloupe.support).toEqual(jasmine.objectContaining({ kind: 'trellis', material: 'metal', net: false }));
    expect(cantaloupe.fruit).toEqual(jasmine.objectContaining({ shape: 'melon', pattern: 'netted', sling: 'net' }));
  });

  it('matches the fruit set of these vines to what they show and yield', () => {
    const registry = new CropRegistry([...DEFAULT_CROPS]);
    ['passion_fruit_vine', 'pumpkin_vine', 'winter_melon_vine', 'winged_bean_vine', 'yardlong_bean_vine', 'bottle_gourd_vine', 'luffa_vine', 'purple_grape_vine', 'green_grape_vine', 'watermelon', 'cantaloupe_vine'].forEach((id) => {
      const { fruitSet, yield: harvest, visual } = registry.get(id)!;
      expect(fruitSet!.max).withContext(id).toBe(visual!.fruit!.maxVisible);
      expect(visual!.fruit!.slots.length).withContext(id).toBeGreaterThanOrEqual(visual!.fruit!.maxVisible);
      expect(harvest).withContext(id).toEqual({ min: fruitSet!.min * fruitSet!.perFruit, max: fruitSet!.max * fruitSet!.perFruit });
    });
  });

  describe('flower_plant', () => {
    const flower = (over: Partial<CropDataEntry> = {}): CropDataEntry => ({
      id: 'daisy',
      displayName: 'crop.daisy',
      prototype: 'flower_plant',
      seedItemId: 'daisy_seed',
      harvestItemId: 'daisy',
      ...over,
      visual: { keyPrefix: 'tree_daisy', bloom: { color: '#f6f2ea' }, fruit: { fruitId: 'daisy' }, ...over.visual },
    });

    it('ships as a reusable model: basal leaves, cup blooms on thin green stems, evergreen, no tree blossom', () => {
      const crop = new CropRegistry([flower()]).get('daisy')!;
      const visual = crop.visual!;

      expect(crop.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
      expect(visual.trunk).toEqual({ width: 0.08, height: 0.8, color: 0x5f9a3a, style: 'stem' });
      expect(visual.canopy.shape).toBe('basal_leaves');
      expect(visual.leaf).toEqual({ shape: 'lanceolate', count: { sapling: 1, young: 2, mature: 3 }, color: 0x4f9a3a });
      expect(visual.bloom).toEqual({ form: 'cup', color: 0xf6f2ea, petals: 6, size: 9 });
      expect(visual.fruit!.shape).toBe('bloom');
      expect(visual.fruit!.maxVisible).toBe(5);
      expect(visual.seasonal).toEqual(jasmine.objectContaining({ spring: { blossom: false }, autumn: { tint: 0xffffff }, winter: { bare: false } }));
    });

    it('sets 1 to 3 blooms of one flower each, whatever the season and weather', () => {
      const { fruitSet } = new CropRegistry([flower()]).get('daisy')!;

      expect(fruitSet).toEqual(jasmine.objectContaining({ min: 1, max: 3, perFruit: 1 }));
      expect([...Object.values(fruitSet!.season!), ...Object.values(fruitSet!.weather!)].every((shift) => shift === 0)).toBeTrue();
    });

    it('rejects a fruit set that is empty, upside down, larger than the plant can show, or shifted by more than 3', () => {
      const withSet = (fruitSet: CropDataEntry['fruitSet']) => problemsOf([flower({ fruitSet })]).join();

      expect(withSet({ min: 1, max: 5 })).toBe('');
      expect(withSet({ min: 0 })).toContain('fruitSet min/max must be integers >= 1');
      expect(withSet({ min: 4, max: 3 })).toContain('fruitSet.min must be <= fruitSet.max');
      expect(withSet({ max: 6 })).toContain('fruitSet.max must be <= visual.fruit.maxVisible (5)');
      expect(withSet({ perFruit: 0 })).toContain('fruitSet.perFruit must be an integer >= 1');
      expect(withSet({ season: { spring: 4 } })).toContain('fruitSet.season.spring must be an integer between -3 and 3');
    });
  });

  describe('root_plant', () => {
    const root = (over: Partial<CropDataEntry> = {}): CropDataEntry => ({
      id: 'beet',
      displayName: 'crop.beet',
      prototype: 'root_plant',
      seedItemId: 'beet_seed',
      harvestItemId: 'beet',
      ...over,
      visual: { keyPrefix: 'tree_beet', fruit: { fruitId: 'beet', ripeness: { unripe: '#a04060', ripening: '#902050', ripe: '#801040' } }, ...over.visual },
    });

    it('ships as a reusable model: lyrate leaves from the ground over one root at the foot, evergreen, no tree blossom', () => {
      const crop = new CropRegistry([root()]).get('beet')!;
      const visual = crop.visual!;

      expect(visual.canopy.shape).toBe('basal_leaves');
      expect(visual.leaf).toEqual({ shape: 'lyrate', count: { sapling: 2, young: 4, mature: 6 }, color: 0x5aa83e });
      expect(visual.fruit).toEqual(jasmine.objectContaining({ shape: 'root', maxVisible: 1, slots: [{ x: 0, y: visual.canopy.sizeByState.mature.height / 2 }] }));
      expect(visual.seasonal).toEqual(jasmine.objectContaining({ spring: { blossom: false }, autumn: { tint: 0xffffff }, winter: { bare: false } }));
      expect(visual.root).toEqual({ form: 'taproot' });
      expect(visual.bloom).toBeUndefined();
    });

    it('grows in the cool seasons and is pulled once for a single root', () => {
      // TODO(spec): balance the radish's growth days, xp, price and yield; these are starting values for a fast, cheap crop.
      const crop = new CropRegistry([root()]).get('beet')!;

      expect(crop.seasons).toEqual(['spring', 'autumn', 'winter']);
      expect(crop.stages.map((s) => s.daysRequired)).toEqual([2, 3, 0]);
      expect(crop.yield).toEqual({ min: 1, max: 1 });
      expect(crop.regrow?.maxHarvests).toBe(1);
      expect([crop.xpOnHarvest, crop.requiredFarmingLevel, crop.maxWitherDays]).toEqual([6, 1, 3]);
      expect(crop.fruitSet).toBeUndefined();
    });
  });

  describe('white_radish', () => {
    it('ships from root_plant with a white root and only its own ids and colours', () => {
      const { visual, seedItemId, harvestItemId, displayName } = new CropRegistry([...DEFAULT_CROPS]).get('white_radish')!;

      expect([displayName, seedItemId, harvestItemId]).toEqual(['crop.white_radish', 'white_radish_seed', 'white_radish']);
      expect(visual!.keyPrefix).toBe('tree_white_radish');
      expect(visual!.fruit).toEqual(jasmine.objectContaining({ fruitId: 'white_radish', shape: 'root', ripeness: { unripe: 0xe8efd2, ripening: 0xf0f2e2, ripe: 0xf7f6ee } }));
      expect(visual!.leaf).toEqual(jasmine.objectContaining({ shape: 'lyrate' }));
    });
  });

  describe('potato_plant', () => {
    const potato = () => new CropRegistry([...DEFAULT_CROPS]).get('potato_plant')!;

    it('ships from root_plant as a tall herb of leafy stems with pink-brown tubers lying at its foot', () => {
      const { visual, seedItemId, harvestItemId, displayName } = potato();

      expect([displayName, seedItemId, harvestItemId]).toEqual(['crop.potato_plant', 'potato_seed', 'potato']);
      expect(visual!.keyPrefix).toBe('tree_potato');
      expect(visual!.canopy.shape).toBe('stems');
      expect(visual!.canopy.sizeByState.mature).toEqual({ width: 1.6, height: 2.4 });
      expect(visual!.leaf).toEqual(jasmine.objectContaining({ shape: 'pinnate', size: 0.5, count: 20, lobes: 5, serrated: false, color: 0x5a9e3c }));
      expect(visual!.trunk).toEqual(jasmine.objectContaining({ width: 0.06, height: 0.25, color: 0x6f9a45 }));
      expect(visual!.root).toEqual({ form: 'tuber' });
      expect(visual!.fruit).toEqual(jasmine.objectContaining({ fruitId: 'potato', shape: 'root', scale: 1.45, maxVisible: 3, ripeness: { unripe: 0xd8c09a, ripening: 0xcc9e7c, ripe: 0xc48a6a } }));
      // The tubers lie on the soil (half the mature height below the canopy centre), centre first, then one each side.
      expect(visual!.fruit!.slots.map((s) => s.x)).toEqual([0.02, -0.28, 0.3]);
      visual!.fruit!.slots.forEach((s) => expect(Math.abs(s.y - visual!.canopy.sizeByState.mature.height / 2)).toBeLessThan(0.05));
    });

    it('grows in spring and autumn in five days and is dug up once for 1 to 3 tubers (RXF-001)', () => {
      const crop = potato();

      expect(crop.seasons).toEqual(['spring', 'autumn']);
      expect(crop.stages.map((s) => s.daysRequired)).toEqual([3, 2, 0]);
      expect(crop.yield).toEqual({ min: 1, max: 3 });
      expect(crop.fruitSet).toEqual(jasmine.objectContaining({ min: 1, max: 3, perFruit: 1 }));
      expect(crop.regrow?.maxHarvests).toBe(1);
      expect([crop.xpOnHarvest, crop.requiredFarmingLevel]).toEqual([6, 1]);
    });

    it('loses a tuber to a storm or snow, but never drops below one', () => {
      const set = potato().fruitSet!;

      const lowest = { int: (min: number) => min };
      const highest = { int: (_min: number, max: number) => max };

      expect(rollFruitSet(set, 'spring', 'stormy', lowest)).toBe(1);
      expect(rollFruitSet(set, 'spring', 'snowy', highest)).toBe(2);
      expect(rollFruitSet(set, 'autumn', 'sunny', highest)).toBe(3);
    });
  });

  describe('tulip', () => {
    const tulip = () => new CropRegistry([...DEFAULT_CROPS]).get('tulip')!;

    it('ships from tulip_plant on the flower_plant model: red cups on taller, bluish stems over waxy leaves', () => {
      const { visual, seedItemId, harvestItemId } = tulip();

      expect([seedItemId, harvestItemId]).toEqual(['tulip_bulb', 'tulip']);
      expect(visual!.trunk).toEqual({ width: 0.08, height: 0.9, color: 0x5b9a52, style: 'stem' });
      expect(visual!.leaf).toEqual({ shape: 'lanceolate', count: { sapling: 1, young: 5, mature: 9 }, color: 0x4f9a62, spread: 0.6 });
      expect(visual!.bloom).toEqual({ form: 'cup', color: 0xe53806, petals: 6, size: 9, variantColors: [0xda4c4d, 0xff878d, 0xee6c3c, 0xf49a5f, 0xf2bc39, 0xfff4e5, 0xa47f4c, 0x41282d] });
      expect(visual!.canopy.sizeByState).toEqual({
        sapling: { width: 0.4, height: 0.5 },
        young: { width: 1.2, height: 0.9 },
        mature: { width: 1.8, height: 1.2 },
        withered: { width: 1.4, height: 0.8 },
      });
    });

    it('takes its growth, xp and level from the tomato plant until it is balanced', () => {
      // TODO(spec): balance the tulip's growth days, regrowth, xp and level; these are the values of the nearest small soft-stemmed crop.
      const crop = tulip();
      const tomato = new CropRegistry([...DEFAULT_CROPS]).get('tomato_plant')!;

      expect(crop.stages.map((s) => s.daysRequired)).toEqual(tomato.stages.map((s) => s.daysRequired));
      expect([crop.xpOnHarvest, crop.requiredFarmingLevel, crop.maxWitherDays]).toEqual([tomato.xpOnHarvest, tomato.requiredFarmingLevel, tomato.maxWitherDays]);
      expect(crop.regrow).toEqual(tomato.regrow);
    });

    it('sets 10 to 15 flowers, more in spring, fewer in summer, winter, storms and snow', () => {
      const crop = tulip();
      const set = crop.fruitSet!;

      expect(set).toEqual({
        min: 10,
        max: 15,
        perFruit: 1,
        season: { spring: 1, summer: -1, autumn: 0, winter: -1 },
        weather: { sunny: 0, cloudy: 0, rainy: 0, stormy: -1, snowy: -1 },
      });
      expect(crop.yield).toEqual({ min: set.min * set.perFruit, max: set.max * set.perFruit });
    });

    it('roots the middle stem first, then pairs left and right, each leaning to its own side', () => {
      const { fruit, canopy } = tulip().visual!;
      const { slots, maxVisible } = fruit!;

      expect([slots.length, maxVisible]).toEqual([15, 15]);
      slots.forEach((slot) => {
        expect(Math.sign(slot.tilt!)).toBe(Math.sign(slot.x));
        expect(slot.y).withContext('no stem roots below the foot of the plant').toBeLessThanOrEqual(canopy.sizeByState.mature.height / 2);
      });
      for (let i = 1; i < slots.length; i += 2) {
        expect(slots[i].x).toBeLessThan(0);
        expect(slots[i + 1]).toEqual({ x: -slots[i].x, y: slots[i].y, tilt: -slots[i].tilt! });
      }
    });

    it('gives another tulip from a new bloom colour alone', () => {
      const yellow: CropDataEntry = { id: 'yellow_tulip', displayName: 'crop.yellow_tulip', prototype: 'tulip_plant', seedItemId: 'yellow_tulip_bulb', harvestItemId: 'yellow_tulip', visual: { keyPrefix: 'tree_yellow_tulip', bloom: { color: '#f2c53a' }, fruit: { fruitId: 'yellow_tulip' } } };
      const visual = new CropRegistry([yellow]).get('yellow_tulip')!.visual!;

      expect(visual.bloom).toEqual({ form: 'cup', color: 0xf2c53a, petals: 6, size: 9 });
      expect(visual.fruit!.ripeness.ripe).toBe(0xf2c53a);
    });

    it('still loads a save made before there were flowers', () => {
      const grid = new PlotGrid(2, 1);
      const crop = { cropId: 'banana_tree', stageIndex: 2, daysInStage: 0, consecutiveDryDays: 0, harvestsDone: 0, plantedOnDay: 1, withered: false, fruitCount: 2 };
      const report = load({ version: 1, plots: [{ x: 0, y: 0, state: 'planted', watered: false, crop }] }, grid, new CropRegistry([...DEFAULT_CROPS]));

      expect(report.repairs).toEqual([]);
      expect(grid.get(0, 0)!.crop).toEqual(jasmine.objectContaining({ cropId: 'banana_tree', fruitCount: 2 }));
    });
  });

  it('builds a new fruit tree from a handful of fields', () => {
    const registry = new CropRegistry([orange]);
    const crop = registry.get('orange_tree')!;

    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_orange_sapling', 'tree_orange_young', 'tree_orange_mature']);
    expect(crop.regrow).toEqual({ daysToRegrow: 4 });
    expect(crop.visual!.fruit!.fruitId).toBe('orange');
    expect(crop.visual!.fruit!.ripeness.ripe).toBe(0xff8c00);
    expect(crop.visual!.fruit!.slots.length).toBe(8);
    expect(crop.visual!.canopy.baseColor).toBe(0x4f9d3a);
  });

  it('lets an entry override scalars and nested fields while keeping the rest of the prototype', () => {
    const crop = new CropRegistry([
      {
        ...orange,
        yield: { min: 1, max: 2 },
        visual: { ...orange.visual, canopy: { baseColor: '#ffa500' }, fruit: { ...orange.visual!.fruit, maxVisible: 4 } },
      },
    ]).get('orange_tree')!;

    expect(crop.yield).toEqual({ min: 1, max: 2 });
    expect(crop.visual!.canopy.baseColor).toBe(0xffa500);
    expect(crop.visual!.canopy.sizeByState.mature).toEqual({ width: 1.5, height: 2 });
    expect(crop.visual!.fruit!.maxVisible).toBe(4);
  });

  it('replaces arrays instead of merging them', () => {
    const crop = new CropRegistry([
      { ...orange, seasons: ['summer'], stages: [{ name: 'a', daysRequired: 1 }, { name: 'b', daysRequired: 0 }], visual: { ...orange.visual, stageStates: ['sapling', 'mature'] } },
    ]).get('orange_tree')!;

    expect(crop.seasons).toEqual(['summer']);
    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['tree_orange_a', 'tree_orange_b']);
  });

  it('keeps an explicit stage spriteKey and defaults the prefix to tree_<id>', () => {
    const crop = new CropRegistry([
      { ...orange, stages: [{ name: 'a', daysRequired: 1, spriteKey: 'custom' }, { name: 'b', daysRequired: 0 }], visual: { ...orange.visual, keyPrefix: undefined, stageStates: ['sapling', 'mature'] } },
    ]).get('orange_tree')!;

    expect(crop.stages.map((s) => s.spriteKey)).toEqual(['custom', 'tree_orange_tree_b']);
  });

  it('supports a non-fruit tree through the base "tree" prototype', () => {
    const pine: CropDataEntry = {
      id: 'pine',
      displayName: 'crop.pine',
      prototype: 'tree',
      seedItemId: 'pine_sapling',
      harvestItemId: 'wood',
      yield: { min: 1, max: 1 },
      xpOnHarvest: 1,
    };
    const crop = new CropRegistry([pine]).get('pine')!;

    expect(crop.visual!.fruit).toBeUndefined();
    expect(crop.stages.length).toBe(3);
  });

  it('leaves entries without a prototype untouched', () => {
    const carrot = DEFAULT_CROP_DATA.find((c) => c.id === 'carrot')!;
    const resolved = resolveCropPrototype(carrot, DEFAULT_CROP_PROTOTYPES, fail);

    expect(resolved).toEqual(carrot);
    expect(resolved).not.toBe(carrot);
  });

  it('does not mutate the prototype data when resolving', () => {
    const before = JSON.stringify(DEFAULT_CROP_PROTOTYPES);
    new CropRegistry([{ ...orange, id: 'a', seedItemId: 'a_seed' }, { ...orange, id: 'b', seedItemId: 'b_seed' }]);

    expect(JSON.stringify(DEFAULT_CROP_PROTOTYPES)).toBe(before);
  });

  it('reports an unknown prototype', () => {
    expect(problemsOf([{ ...orange, prototype: 'nope' }]).join()).toContain('unknown prototype "nope"');
  });

  it('reports a prototype cycle instead of looping', () => {
    const cyclic: CropPrototypes = { a: { prototype: 'b' }, b: { prototype: 'a' } };

    expect(problemsOf([{ ...orange, prototype: 'a' }], cyclic).join()).toContain('prototype cycle: a -> b -> a');
  });

  it('accepts custom prototypes passed to the registry', () => {
    const custom: CropPrototypes = { quick: { seasons: ['spring'], stages: [{ name: 'seed', daysRequired: 1 }, { name: 'mature', daysRequired: 0 }], yield: { min: 1, max: 1 }, xpOnHarvest: 1 } };
    const crop = new CropRegistry([{ id: 'x', seedItemId: 'x_seed', harvestItemId: 'x', prototype: 'quick' }], undefined, custom).get('x')!;

    expect(crop.seasons).toEqual(['spring']);
    expect(crop.stages.length).toBe(2);
  });

  it('still validates the resolved definition', () => {
    const { harvestItemId: _omitted, ...missing } = orange;

    expect(problemsOf([missing]).join()).toContain('harvestItemId is required');
  });
});
