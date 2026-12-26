import { CropInstance, RIPENESS_LEVELS, TREE_STAGE_STATES, TREE_TEXTURE_STATES, TreeVisualDefinition } from '@farming/index';
import { Texture } from 'pixi.js';
import { TextureProvider } from '@render/core/texture-provider';
import { createLayerKit } from '@render/tests/kits/layers-test-kit';
import { CropRenderer } from '@render/layers/crop-renderer';
import { blossomKey, bloomVariantId, fruitKey, TREE_SHADOW_KEY, treeBoughsKey, treeCanopyKey, treeCanopySeasonKey, treeFlowerKey, treeFrontKey, treeFrontSeasonKey, treeSupportKey, treeTrunkKey, treeWitheredKey } from '@render/assets/tree/tree-texture-key.func';

type KitOptions = NonNullable<Parameters<typeof createLayerKit>[0]>;

/** Registers a stand-in texture for every key a tree species draws, as `PlaceholderTextureFactory` would. */
export function registerTreePlaceholders(textures: TextureProvider<Texture>, visual: TreeVisualDefinition): void {
  const add = (key: string) => textures.registerPlaceholder(key, Texture.WHITE);
  TREE_TEXTURE_STATES.forEach((state) => {
    add(treeTrunkKey(visual.keyPrefix, state));
    if (state !== 'withered') add(treeCanopyKey(visual.keyPrefix, state));
  });
  add(treeBoughsKey(visual.keyPrefix, 'mature'));
  if (visual.support) {
    add(treeSupportKey(visual.keyPrefix));
    add(treeFlowerKey(visual.keyPrefix));
    add(treeFrontKey(visual.keyPrefix, 'mature'));
    if (visual.autumnColor) {
      add(treeCanopySeasonKey(visual.keyPrefix, 'mature', 'autumn'));
      add(treeFrontSeasonKey(visual.keyPrefix, 'mature', 'autumn'));
    }
    TREE_STAGE_STATES.forEach((stage) => add(treeWitheredKey(visual.keyPrefix, stage)));
  }
  if (visual.fruit) {
    RIPENESS_LEVELS.forEach((level) => add(fruitKey(visual.fruit!.fruitId, level)));
    add(fruitKey(visual.fruit.fruitId, 'fallen'));
    (visual.bloom?.variantColors ?? []).forEach((_, i) => {
      RIPENESS_LEVELS.forEach((level) => add(fruitKey(bloomVariantId(visual.fruit!.fruitId, i + 1), level)));
      add(fruitKey(bloomVariantId(visual.fruit!.fruitId, i + 1), 'fallen'));
    });
  }
  add(TREE_SHADOW_KEY);
  for (let i = 0; i < 2; i++) add(blossomKey(i));
}

export function plotCrop(stageIndex: number, over: Partial<CropInstance> = {}): CropInstance {
  return { cropId: 'apple_tree', stageIndex, daysInStage: 0, consecutiveDryDays: 0, withered: false, plantedOnDay: 1, harvestsDone: 0, ...over };
}

/** Layer kit plus a `CropRenderer` (which owns the `TreeRenderer`) and helpers to set tile state. */
export function createTreeKit(options: KitOptions = {}) {
  const kit = createLayerKit(options);
  const visual = kit.farm.registry.get('apple_tree')!.visual!;
  registerTreePlaceholders(kit.textures, visual);
  const layer = kit.layer();
  const crops = new CropRenderer(layer, kit.ctx);

  const set = (x: number, y: number, stageIndex: number, over: Partial<CropInstance> = {}, cropId = 'apple_tree') => {
    const plot = kit.farm.grid.get(x, y)!;
    plot.state = 'planted';
    plot.crop = plotCrop(stageIndex, { ...over, cropId });
  };
  const unset = (x: number, y: number) => {
    const plot = kit.farm.grid.get(x, y)!;
    plot.state = 'tilled';
    plot.crop = null;
  };
  const view = (x: number, y: number) => crops.treeViewAt(x, y)!;
  return { ...kit, visual, layer, crops, set, unset, view };
}

export type TreeKit = ReturnType<typeof createTreeKit>;
