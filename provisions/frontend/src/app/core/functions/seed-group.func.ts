import { CropDefinition } from '@farming/index';

export type SeedGroupId = 'tree' | 'vine' | 'plant' | 'decor';

export interface SeedGroupConfig {
  id: SeedGroupId;
  label: string;
}

/** Tab order and labels of the seed picker; the only place they are written down. */
export const SEED_GROUPS: readonly SeedGroupConfig[] = [
  { id: 'tree', label: 'Tree' },
  { id: 'vine', label: 'Vine' },
  { id: 'plant', label: 'Plant' },
  { id: 'decor', label: 'Decor' },
];

export const DEFAULT_SEED_GROUP: SeedGroupId = 'plant';

/**
 * Group of a crop: an ornamental → decor; otherwise from its species trait `visual.trunk.style`: woody → tree,
 * vine → vine, anything else (stem, cane, or a crop with no visual) → plant.
 * TODO(spec): banana and coconut have a stem trunk, so they land in Plant although they are called trees; should they be Tree?
 * TODO(spec): tomato is a climbing plant (vine trunk), so it lands in Vine; should it be Plant?
 */
export function seedGroupOf(crop: Readonly<Pick<CropDefinition, 'visual' | 'ornamental'>>): SeedGroupId {
  if (crop.ornamental) return 'decor';
  switch (crop.visual?.trunk.style) {
    case 'woody':
      return 'tree';
    case 'vine':
      return 'vine';
    default:
      return DEFAULT_SEED_GROUP;
  }
}

export interface SeedGroup<T> extends SeedGroupConfig {
  items: T[];
}

/** The non-empty groups in `SEED_GROUPS` order; an item with no (or an unknown) group goes to the default group. */
export function groupSeeds<T extends { group?: string }>(items: readonly T[]): SeedGroup<T>[] {
  const known = new Set<string>(SEED_GROUPS.map((g) => g.id));
  return SEED_GROUPS.map((config) => ({
    ...config,
    items: items.filter((item) => {
      const id = item.group !== undefined && known.has(item.group) ? item.group : DEFAULT_SEED_GROUP;
      return id === config.id;
    }),
  })).filter((group) => group.items.length > 0);
}
