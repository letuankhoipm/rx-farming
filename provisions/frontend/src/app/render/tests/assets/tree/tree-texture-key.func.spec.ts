import { blossomKey, fruitKey, KeyLookup, resolveTreeParts, treeBoughsKey, treeCanopyKey, treeCanopySeasonKey, treeFrontSeasonKey, treeStateKey, treeTrunkKey } from '@render/assets/tree/tree-texture-key.func';

describe('tree texture keys', () => {
  const lookup = (atlas: string[], placeholders: string[] = []): KeyLookup => ({
    hasAtlas: (k) => atlas.includes(k),
    has: (k) => atlas.includes(k) || placeholders.includes(k),
  });
  const P = 'tree_apple';

  it('builds the documented key names', () => {
    expect(treeStateKey(P, 'sapling')).toBe('tree_apple_sapling');
    expect(treeTrunkKey(P, 'mature')).toBe('tree_apple_trunk_mature');
    expect(treeCanopyKey(P, 'young')).toBe('tree_apple_canopy_young');
    expect(treeCanopySeasonKey(P, 'mature', 'spring')).toBe('tree_apple_canopy_mature_spring');
    expect(treeFrontSeasonKey(P, 'mature', 'autumn')).toBe('tree_apple_front_mature_autumn');
    expect(fruitKey('apple', 'ripe')).toBe('fruit_apple_ripe');
    expect(fruitKey('apple', 'fallen')).toBe('fruit_apple_fallen');
    expect(blossomKey(1)).toBe('tree_blossom_1');
  });

  it('suffixes shape variants after the first, so variant 0 keeps the plain key', () => {
    expect(treeCanopyKey(P, 'mature', 0)).toBe('tree_apple_canopy_mature');
    expect(treeCanopyKey(P, 'mature', 3)).toBe('tree_apple_canopy_mature_v3');
    expect(treeBoughsKey(P, 'mature', 2)).toBe('tree_apple_boughs_mature_v2');
  });

  it('uses placeholder split parts when nothing is in the atlas', () => {
    const l = lookup([], [treeTrunkKey(P, 'mature'), treeCanopyKey(P, 'mature')]);
    expect(resolveTreeParts(P, 'mature', undefined, l)).toEqual({ trunk: 'tree_apple_trunk_mature', canopy: 'tree_apple_canopy_mature' });
  });

  it('an atlas composite replaces the placeholder split parts', () => {
    const l = lookup([treeStateKey(P, 'mature')], [treeTrunkKey(P, 'mature'), treeCanopyKey(P, 'mature')]);
    expect(resolveTreeParts(P, 'mature', undefined, l)).toEqual({ trunk: 'tree_apple_mature', canopy: null });
  });

  it('atlas split parts take priority over an atlas composite', () => {
    const l = lookup([treeStateKey(P, 'mature'), treeTrunkKey(P, 'mature'), treeCanopyKey(P, 'mature')]);
    expect(resolveTreeParts(P, 'mature', undefined, l)).toEqual({ trunk: 'tree_apple_trunk_mature', canopy: 'tree_apple_canopy_mature' });
  });

  it('falls back to the composite key (provider answers with the magenta fallback) when no parts exist', () => {
    expect(resolveTreeParts(P, 'young', undefined, lookup([]))).toEqual({ trunk: 'tree_apple_young', canopy: null });
  });

  it('prefers a seasonal canopy when present and otherwise the plain one', () => {
    const base = [treeTrunkKey(P, 'mature'), treeCanopyKey(P, 'mature')];
    expect(resolveTreeParts(P, 'mature', 'autumn', lookup([], [...base, treeCanopySeasonKey(P, 'mature', 'autumn')])).canopy).toBe(
      'tree_apple_canopy_mature_autumn',
    );
    expect(resolveTreeParts(P, 'mature', 'winter', lookup([], base)).canopy).toBe('tree_apple_canopy_mature');
  });

  it('a withered tree has no canopy part', () => {
    const l = lookup([], [treeTrunkKey(P, 'withered'), treeCanopyKey(P, 'withered')]);
    expect(resolveTreeParts(P, 'withered', 'spring', l)).toEqual({ trunk: 'tree_apple_trunk_withered', canopy: null });
  });
});
