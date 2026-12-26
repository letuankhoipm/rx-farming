import { CropDefinition, CropInstance } from '@farming/index';
import { cropTextureKey, defaultCropKey, isMature, witherSize } from '@render/assets/crop-texture-key.func';

describe('crop texture key', () => {
  const definition = {
    id: 'carrot',
    stages: [
      { name: 'seed', daysRequired: 1, spriteKey: 'carrot_seed' },
      { name: 'sprout', daysRequired: 1, spriteKey: 'carrot_sprout' },
      { name: 'growing', daysRequired: 2, spriteKey: 'carrot_growing' },
      { name: 'mature', daysRequired: 0, spriteKey: '' },
    ],
  } as CropDefinition;

  const crop = (stageIndex: number, withered = false): CropInstance => ({
    cropId: 'carrot',
    stageIndex,
    daysInStage: 0,
    consecutiveDryDays: 0,
    withered,
    plantedOnDay: 1,
    harvestsDone: 0,
  });

  it('uses the stage spriteKey', () => {
    expect(cropTextureKey(crop(1), definition)).toBe('carrot_sprout');
  });

  it('falls back to crop_{id}_{stage} when spriteKey is empty', () => {
    expect(cropTextureKey(crop(3), definition)).toBe(defaultCropKey('carrot', 3));
  });

  it('picks the withered size by stage position', () => {
    expect(witherSize(0, 4)).toBe('small');
    expect(witherSize(1, 4)).toBe('small');
    expect(witherSize(2, 4)).toBe('large');
    expect(cropTextureKey(crop(0, true), definition)).toBe('crop_withered_small');
    expect(cropTextureKey(crop(3, true), definition)).toBe('crop_withered_large');
  });

  it('detects mature, non-withered crops', () => {
    expect(isMature(crop(3), definition)).toBeTrue();
    expect(isMature(crop(2), definition)).toBeFalse();
    expect(isMature(crop(3, true), definition)).toBeFalse();
  });
});
