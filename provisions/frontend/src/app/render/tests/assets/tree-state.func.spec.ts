import { CropInstance, TreeStageState } from '@farming/index';
import { isTreeDefinition, resolveTreeState, textureStateOf } from '@render/assets/tree-state.func';

describe('resolveTreeState', () => {
  const stages = [{ name: 'a' }, { name: 'b' }, { name: 'c' }] as never;
  const visual = { stageStates: ['sapling', 'young', 'mature'] as TreeStageState[] };
  const def = { stages, visual };
  const crop = (over: Partial<CropInstance> = {}) => ({ stageIndex: 0, withered: false, harvestsDone: 0, ...over });

  it('maps each growth stage through stageStates', () => {
    expect(resolveTreeState(crop({ stageIndex: 0 }), def)).toBe('sapling');
    expect(resolveTreeState(crop({ stageIndex: 1 }), def)).toBe('young');
  });

  it('shows fruiting at the last stage', () => {
    expect(resolveTreeState(crop({ stageIndex: 2 }), def)).toBe('fruiting');
    expect(resolveTreeState(crop({ stageIndex: 2, harvestsDone: 3 }), def)).toBe('fruiting');
  });

  it('never shows young after a harvest: a regrowing tree below the last stage stays mature', () => {
    expect(resolveTreeState(crop({ stageIndex: 1, harvestsDone: 1 }), def)).toBe('mature');
    expect(resolveTreeState(crop({ stageIndex: 0, harvestsDone: 2 }), def)).toBe('mature');
  });

  it('withered wins over every other rule', () => {
    expect(resolveTreeState(crop({ stageIndex: 2, withered: true }), def)).toBe('withered');
    expect(resolveTreeState(crop({ stageIndex: 1, harvestsDone: 1, withered: true }), def)).toBe('withered');
    expect(resolveTreeState(crop({ stageIndex: 0, withered: true }), def)).toBe('withered');
  });

  it('falls back to young for an unmapped stage', () => {
    expect(resolveTreeState(crop({ stageIndex: 1 }), { stages, visual: { stageStates: ['sapling'] } })).toBe('young');
    expect(resolveTreeState(crop({ stageIndex: 1 }), { stages })).toBe('young');
  });

  it('textureStateOf reuses mature textures for fruiting', () => {
    expect(textureStateOf('fruiting')).toBe('mature');
    expect(textureStateOf('withered')).toBe('withered');
    expect(textureStateOf('sapling')).toBe('sapling');
  });

  it('isTreeDefinition only accepts definitions with a tree visual', () => {
    expect(isTreeDefinition({})).toBeFalse();
    expect(isTreeDefinition({ visual: { kind: 'tree' } as never })).toBeTrue();
  });
});
