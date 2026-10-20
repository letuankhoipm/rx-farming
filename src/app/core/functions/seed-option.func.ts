import { CropRegistry, Inventory } from '@farming/index';
import { SeedIcon, seedIcon } from './seed-icon.func';

export interface SeedOption {
  cropId: string;
  seedItemId: string;
  label: string;
  count: number;
  icon: SeedIcon;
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
    }))
    .filter((option) => option.count > 0);
}
