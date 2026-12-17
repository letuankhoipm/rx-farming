import { bloomColorCount, CropRegistry, Inventory } from '@farming/index';
import { SeedIcon, seedIcon } from './seed-icon.func';
import { SeedGroupId, seedGroupOf } from './seed-group.func';

export interface SeedOption {
  cropId: string;
  seedItemId: string;
  label: string;
  count: number;
  icon: SeedIcon;
  /** Picker tab; a seed without one is shown in the default group. */
  group?: SeedGroupId;
  /** Bloom colours the player can get from this seed (flowers with several); absent = one. */
  colors?: number;
}

// TODO(spec): display names are i18n keys (e.g. `crop.apple_tree`) and no localizer exists yet.
export function seedLabel(displayName: string): string {
  const words = displayName.replace(/^crop\./, '').split(/[_\s]+/).filter(Boolean);
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/** Seeds currently in the warehouse (count > 0), one per crop, in registry order. */
export function buildSeedOptions(registry: CropRegistry, inventory: Inventory): SeedOption[] {
  return registry
    .all()
    .map((crop) => ({
      cropId: crop.id,
      seedItemId: crop.seedItemId,
      label: seedLabel(crop.displayName),
      count: inventory.count(crop.seedItemId),
      icon: seedIcon(crop),
      group: seedGroupOf(crop),
      ...(bloomColorCount(crop.visual) > 1 ? { colors: bloomColorCount(crop.visual) } : {}),
    }))
    .filter((option) => option.count > 0);
}
