import { ClimbingLeaf, ClimbingVisualDefinition, FlowerVisualDefinition, TreeVisualDefinition } from '../model/tree-visual';

/** How many bloom colours a plant can take (its own plus `variantColors`); 1 for any plant without a choice. */
export function bloomColorCount(visual: TreeVisualDefinition | undefined): number {
  return visual && isFlowerVisual(visual) ? (visual.bloom.variantColors?.length ?? 0) + 1 : 1;
}

export function isFlowerVisual(visual: TreeVisualDefinition): visual is FlowerVisualDefinition {
  return visual.fruit?.shape === 'bloom' && visual.bloom !== undefined;
}

/** A free-standing herb whose leaves (`visual.leaf`, as on a climber) grow along soft stems from the ground. */
export function isStemsVisual(visual: TreeVisualDefinition): visual is TreeVisualDefinition & { leaf: ClimbingLeaf } {
  return visual.canopy.shape === 'stems' && visual.leaf !== undefined && 'lobes' in visual.leaf;
}

/** A root crop: its "fruit" is the root or tuber at the foot of its leaves. */
export function isRootVisual(visual: TreeVisualDefinition): boolean {
  return visual.fruit?.shape === 'root';
}

export function isClimbingVisual(visual: TreeVisualDefinition): visual is ClimbingVisualDefinition {
  return visual.support !== undefined && visual.vine !== undefined && visual.leaf !== undefined;
}
