import { Ripeness, Season, TreeStageState, TreeTextureState } from '@farming/index';

export const TREE_SHADOW_KEY = 'tree_shadow';

export const blossomKey = (index: number): string => `tree_blossom_${index}`;
/** `tilt` (degrees, from a fruit slot) picks a fruit drawn already leaning, e.g. a banana bunch; 0 keeps the plain key. */
export const fruitKey = (fruitId: string, ripeness: Ripeness | 'fallen', tilt = 0): string =>
  `fruit_${fruitId}_${ripeness}${Math.round(tilt) !== 0 ? `_t${Math.round(tilt)}` : ''}`;

/** Fruit id of the `index`th extra bloom colour of a flower plant; 0 is the plain colour and keeps the plain id. */
export const bloomVariantId = (fruitId: string, index: number): string => (index > 0 ? `${fruitId}~c${index}` : fruitId);

export const treeStateKey = (prefix: string, state: TreeTextureState): string => `${prefix}_${state}`;
export const treeTrunkKey = (prefix: string, state: TreeTextureState): string => `${prefix}_trunk_${state}`;
/** Shape variant 0 keeps the plain key, so atlases and older callers keep working. */
const variantSuffix = (variant: number): string => (variant > 0 ? `_v${variant}` : '');
export const treeCanopyKey = (prefix: string, state: TreeTextureState, variant = 0): string => `${prefix}_canopy_${state}${variantSuffix(variant)}`;
/** Optional foliage that hangs below the crown and sways with it (drawn for woody mature trees). */
export const treeBoughsKey = (prefix: string, state: TreeTextureState, variant = 0): string => `${prefix}_boughs_${state}${variantSuffix(variant)}`;
/** Foliage drawn over the fruit (climbing plants with `leaf.frontRatio`). */
export const treeFrontKey = (prefix: string, state: TreeTextureState, variant = 0): string => `${prefix}_front_${state}${variantSuffix(variant)}`;
/** Post or trellis of a climbing plant; the same for every state. */
export const treeSupportKey = (prefix: string): string => `${prefix}_support`;
/** Dead climbing plant that had reached the given growth stage. */
export const treeWitheredKey = (prefix: string, stage: TreeStageState): string => `${prefix}_trunk_withered_${stage}`;
/** A species' own flower, shown where its fruit will hang. */
export const treeFlowerKey = (prefix: string): string => `${prefix}_flower`;
export const treeCanopySeasonKey = (prefix: string, state: TreeTextureState, season: Season, variant = 0): string => `${prefix}_canopy_${state}_${season}${variantSuffix(variant)}`;
/** Hanging boughs that go with a seasonal canopy. */
export const treeBoughsSeasonKey = (prefix: string, state: TreeTextureState, season: Season, variant = 0): string => `${prefix}_boughs_${state}_${season}${variantSuffix(variant)}`;
/** Season look of the foliage over the fruit; goes with a seasonal canopy. */
export const treeFrontSeasonKey = (prefix: string, state: TreeTextureState, season: Season): string => `${prefix}_front_${state}_${season}`;

export interface TreePartKeys {
  trunk: string;
  /** `null` when the state has no canopy part (withered) or the composite texture already includes it. */
  canopy: string | null;
}

export interface KeyLookup {
  /** Key exists in the atlas. */
  hasAtlas(key: string): boolean;
  /** Key exists in the atlas or among the placeholders. */
  has(key: string): boolean;
}

/**
 * Which textures draw a tree state. An atlas composite (`{prefix}_{state}`) is used only when the atlas has no
 * split trunk for that state; otherwise split parts (atlas or placeholder) win, then the composite key, which the
 * provider answers with the magenta fallback (one warning) if nothing exists.
 */
export function resolveTreeParts(prefix: string, state: TreeTextureState, season: Season | undefined, lookup: KeyLookup): TreePartKeys {
  const trunkKey = treeTrunkKey(prefix, state);
  const compositeKey = treeStateKey(prefix, state);
  if (lookup.hasAtlas(compositeKey) && !lookup.hasAtlas(trunkKey)) return { trunk: compositeKey, canopy: null };

  const trunk = lookup.has(trunkKey) ? trunkKey : compositeKey;
  if (state === 'withered') return { trunk, canopy: null };

  const seasonal = season ? treeCanopySeasonKey(prefix, state, season) : null;
  if (seasonal && lookup.has(seasonal)) return { trunk, canopy: seasonal };
  const canopy = treeCanopyKey(prefix, state);
  return { trunk, canopy: lookup.has(canopy) ? canopy : null };
}
