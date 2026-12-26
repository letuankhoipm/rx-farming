import { CropDefinition, CropInstance, TreeTextureState, TreeVisualDefinition, TreeVisualState } from '@farming/index';

export type TreeCropDefinition = CropDefinition & { visual: TreeVisualDefinition };

export function isTreeDefinition(definition: Pick<CropDefinition, 'visual'>): definition is TreeCropDefinition {
  return definition.visual?.kind === 'tree';
}

/**
 * Game state → tree look (first match wins): withered; the last stage carries fruit; a regrowing tree below the
 * last stage stays `mature` (never shrinks back to `young`); otherwise the stage's `stageStates` entry.
 * TODO(spec): the "mature, no fruit" rule 2 branch is unreachable today — the domain makes the last stage
 * always harvestable, so fruit-less `mature` only appears through the regrow rule.
 */
export function resolveTreeState(
  crop: Pick<CropInstance, 'stageIndex' | 'withered' | 'harvestsDone'>,
  definition: Pick<CropDefinition, 'stages'> & { visual?: Pick<TreeVisualDefinition, 'stageStates'> },
): TreeVisualState {
  if (crop.withered) return 'withered';
  if (crop.stageIndex >= definition.stages.length - 1) return 'fruiting';
  if (crop.harvestsDone > 0) return 'mature';
  return definition.visual?.stageStates[crop.stageIndex] ?? 'young';
}

/** `fruiting` shares the `mature` textures. */
export function textureStateOf(state: TreeVisualState): TreeTextureState {
  return state === 'fruiting' ? 'mature' : state;
}
