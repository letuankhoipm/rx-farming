import { ClimbingVisualDefinition, CropDataEntry, CropRegistry, RawTreeVisualDefinition } from '@farming/index';
import { PixelCanvas } from '@render/assets/pixel-canvas';

type VisualOverride = Omit<Partial<RawTreeVisualDefinition>, 'fruit' | 'canopy' | 'trunk'> & {
  fruit?: Partial<NonNullable<RawTreeVisualDefinition['fruit']>>;
  canopy?: Partial<RawTreeVisualDefinition['canopy']>;
  trunk?: Partial<RawTreeVisualDefinition['trunk']>;
};

/** A climbing plant straight from the shared model, with only `over` changed. */
export function climberVisual(over: VisualOverride = {}): ClimbingVisualDefinition {
  const ripeness = { unripe: '#8fbf4a', ripening: '#d0a040', ripe: '#e03a2a' };
  const entry = {
    id: 'test_vine',
    displayName: 'crop.test_vine',
    prototype: 'climbing_plant',
    seedItemId: 'test_seed',
    harvestItemId: 'test',
    visual: { keyPrefix: 'tree_test_vine', ...over, fruit: { fruitId: 'test', ripeness, ...over.fruit } },
  };
  return new CropRegistry([entry as CropDataEntry]).get('test_vine')!.visual as ClimbingVisualDefinition;
}

/** Number of filled pixels, or of those `pick` accepts. */
export function countPixels(px: PixelCanvas, pick: (color: number, x: number, y: number) => boolean = () => true): number {
  let count = 0;
  for (let y = 0; y < px.height; y++) for (let x = 0; x < px.width; x++) if (px.filled(x, y) && pick(px.get(x, y), x, y)) count++;
  return count;
}

/** Filled columns of a row, or rows of a column, from the first to the last. */
export function spanOf(px: PixelCanvas, at: { row: number } | { column: number }): number {
  const length = 'row' in at ? px.width : px.height;
  const filled = Array.from({ length }, (_, i) => i).filter((i) => ('row' in at ? px.filled(i, at.row) : px.filled(at.column, i)));
  return filled.length > 0 ? filled[filled.length - 1] - filled[0] + 1 : 0;
}
