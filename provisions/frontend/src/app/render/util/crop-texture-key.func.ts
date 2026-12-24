import { CropDefinition, CropInstance } from '@farming/index';

export type WitherSize = 'small' | 'large';

/** Fallback key used when a stage has no `spriteKey` (`crop_{cropId}_{stageIndex}`). */
export function defaultCropKey(cropId: string, stageIndex: number): string {
  return `crop_${cropId}_${stageIndex}`;
}

/** "small" when `stageIndex < lastStage / 2`, otherwise "large". */
export function witherSize(stageIndex: number, stageCount: number): WitherSize {
  const lastStage = stageCount - 1;
  return stageIndex < lastStage / 2 ? 'small' : 'large';
}

export function witheredKey(size: WitherSize): string {
  return `crop_withered_${size}`;
}

export function isMature(crop: Pick<CropInstance, 'stageIndex' | 'withered'>, definition: Pick<CropDefinition, 'stages'>): boolean {
  return !crop.withered && crop.stageIndex === definition.stages.length - 1;
}

/** Texture key for a planted crop: withered size rule, else the stage `spriteKey`, else the default key. */
export function cropTextureKey(crop: CropInstance, definition: CropDefinition): string {
  if (crop.withered) return witheredKey(witherSize(crop.stageIndex, definition.stages.length));
  return definition.stages[crop.stageIndex]?.spriteKey || defaultCropKey(crop.cropId, crop.stageIndex);
}
