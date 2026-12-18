import { CropRegistry } from '@farming/index';
import { DEFAULT_CROP_DATA, BERRY } from '@farming/testing/farming-test-kit';
import { DEFAULT_SEED_GROUP, groupSeeds, SEED_GROUPS, seedGroupOf } from './seed-group.func';

describe('seed-group.func', () => {
  const registry = new CropRegistry([...DEFAULT_CROP_DATA, BERRY]);
  const groupOf = (id: string) => seedGroupOf(registry.get(id) as NonNullable<ReturnType<CropRegistry['get']>>);

  it('maps the trunk style of a crop to its group', () => {
    expect(groupOf('apple_tree')).toBe('tree');
    expect(groupOf('purple_grape_vine')).toBe('vine');
    expect(groupOf('rice_plant')).toBe('plant');
    expect(groupOf('sugarcane_plant')).toBe('plant');
  });

  it('puts an ornamental in the decor group, whatever its trunk', () => {
    expect(groupOf('dracaena_tree')).toBe('decor');
  });

  it('puts a crop with no visual in the default group', () => {
    expect(groupOf('berry')).toBe(DEFAULT_SEED_GROUP);
  });

  it('keeps only non-empty groups, in the configured order', () => {
    const groups = groupSeeds([{ group: 'plant' }, { group: 'tree' }, {}]);

    expect(groups.map((g) => g.id)).toEqual(['tree', 'plant']);
    expect(groups[1].items.length).toBe(2);
    expect(SEED_GROUPS.map((g) => g.id)).toEqual(['tree', 'vine', 'plant', 'decor']);
  });

  it('treats an unknown group as the default group', () => {
    expect(groupSeeds([{ group: 'moon' }]).map((g) => g.id)).toEqual(['plant']);
  });
});
