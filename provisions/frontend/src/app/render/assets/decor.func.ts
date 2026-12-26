import { RenderConfigValues } from '../config/render.config';
import { hashUnit } from '@core/graphics/seeded-random.func';

export interface DecorSpec {
  kind: 'tuft' | 'flower';
  variant: number;
  /** Offset inside the tile, in 0..1 of the tile size. */
  offsetX: number;
  offsetY: number;
}

const SALT_ROLL = 1;
const SALT_VARIANT = 2;
const SALT_X = 3;
const SALT_Y = 4;
const OFFSET_MARGIN = 0.2;

/** Seeded decoration for a tile (about `flowerChance` flowers, `tuftChance` tufts), or null. */
export function decorFor(
  seed: number,
  x: number,
  y: number,
  config: Pick<RenderConfigValues, 'tuftChance' | 'flowerChance' | 'tuftVariants' | 'flowerVariants'>,
): DecorSpec | null {
  const roll = hashUnit(seed, x, y, SALT_ROLL);
  const kind = roll < config.flowerChance ? 'flower' : roll < config.flowerChance + config.tuftChance ? 'tuft' : null;
  if (!kind) return null;
  const variants = kind === 'flower' ? config.flowerVariants : config.tuftVariants;
  return {
    kind,
    variant: Math.floor(hashUnit(seed, x, y, SALT_VARIANT) * variants),
    offsetX: OFFSET_MARGIN + hashUnit(seed, x, y, SALT_X) * (1 - 2 * OFFSET_MARGIN),
    offsetY: OFFSET_MARGIN + hashUnit(seed, x, y, SALT_Y) * (1 - 2 * OFFSET_MARGIN),
  };
}

export function decorKey(spec: Pick<DecorSpec, 'kind' | 'variant'>): string {
  return `grass_decor_${spec.kind}_${spec.variant}`;
}

/** Earth bank under the field's front edges: `left` along the last row, `right` along the last column. */
export function bankTextureKey(side: 'left' | 'right'): string {
  return `ground_bank_${side}`;
}

/** Split-stone paving of a tile of the path between blocks. */
export function pathTextureKey(variant: number): string {
  return `path_${variant}`;
}

export function tileKey(x: number, y: number): string {
  return `${x},${y}`;
}
