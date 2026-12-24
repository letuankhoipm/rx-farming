import { CropInstance, FailureReason, PlantingService, PlotGrid } from '@farming/index';

/** Why nothing can be removed on a plot. */
export type RemoveRefusal = 'EMPTY' | 'PROTECTED';

/** What the game may protect from removal; nothing is protected today, so callers pass none. */
export interface RemoveRules {
  isProtected?: (crop: Readonly<CropInstance>) => boolean;
}

export type RemoveCheck = { ok: true; crop: CropInstance } | { ok: false; reason: RemoveRefusal };

export type RemoveResult = { ok: true } | { ok: false; reason: RemoveRefusal | FailureReason };

/** The one rule for "can the Remove tool take this away": a crop stands on the plot and nothing protects it. */
export function canRemove(grid: PlotGrid, x: number, y: number, rules: RemoveRules = {}): RemoveCheck {
  const crop = grid.get(x, y)?.crop;
  if (!crop) return { ok: false, reason: 'EMPTY' };
  if (rules.isProtected?.(crop)) return { ok: false, reason: 'PROTECTED' };
  return { ok: true, crop };
}

/** Every plot that `canRemove` accepts, row-major. */
export function removableTiles(grid: PlotGrid, rules: RemoveRules = {}): { x: number; y: number }[] {
  return grid.plots.filter((plot) => canRemove(grid, plot.x, plot.y, rules).ok).map(({ x, y }) => ({ x, y }));
}

/** The one way the Remove tool removes: checks first, then clears the plot (no harvest, no refund). A failed removal changes nothing. */
export function removeTarget(planting: PlantingService, grid: PlotGrid, x: number, y: number, rules: RemoveRules = {}): RemoveResult {
  const check = canRemove(grid, x, y, rules);
  if (!check.ok) return check;
  const result = planting.removeCrop(x, y);
  return result.ok ? { ok: true } : { ok: false, reason: result.reason };
}
