import {
  FruitSlot,
  RawTreeVisualDefinition,
  RIPENESS_LEVELS,
  Ripeness,
  SeasonVisual,
  TREE_STAGE_STATES,
  TREE_TEXTURE_STATES,
  TreeSize,
  TreeStageState,
  TreeTextureState,
  TreeVisualDefinition,
} from '../model/tree-visual';
import { SEASONS, Season } from '../model/types';

/** Fruit drawn per tree when the data gives no `maxVisible`. */
const DEFAULT_MAX_VISIBLE = 6;
const MAX_RGB = 0xffffff;
const HEX_COLOR = /^#?([0-9a-f]{6})$/i;

/** Accepts a 0xRRGGBB number or a "#rrggbb" string (JSON has no hex literals). */
export function parseColor(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isInteger(value) && value >= 0 && value <= MAX_RGB ? value : undefined;
  if (typeof value === 'string') {
    const match = HEX_COLOR.exec(value);
    return match ? parseInt(match[1], 16) : undefined;
  }
  return undefined;
}

const isPositive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const isUnit = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= -1 && value <= 1;

/**
 * Validates the optional `visual` block of a crop and returns it with colours resolved to numbers and defaults
 * applied. Every problem is reported through `problem`; the return value is only meaningful when none were added.
 */
export function normalizeTreeVisual(
  raw: RawTreeVisualDefinition,
  cropId: string,
  stageCount: number,
  problem: (message: string) => void,
): TreeVisualDefinition | undefined {
  const fail = (message: string) => problem(`visual: ${message}`);
  const color = (value: unknown, label: string): number => {
    const parsed = parseColor(value);
    if (parsed === undefined) fail(`${label} must be a 0xRRGGBB number or "#rrggbb" string`);
    return parsed ?? 0;
  };

  if (raw.kind !== 'tree') {
    fail(`unknown kind "${raw.kind}"`);
    return undefined;
  }

  const stageStates = raw.stageStates ?? [];
  if (stageStates.length !== stageCount) fail(`stageStates length ${stageStates.length} must equal stages length ${stageCount}`);
  if (!stageStates.every((s): s is TreeStageState => TREE_STAGE_STATES.includes(s as TreeStageState))) {
    fail(`stageStates entries must be one of ${TREE_STAGE_STATES.join(', ')}`);
  } else if (stageStates.length > 0 && stageStates[stageStates.length - 1] !== 'mature') {
    fail('last stageStates entry must be "mature"');
  }

  if (!isPositive(raw.trunk?.width) || !isPositive(raw.trunk?.height)) fail('trunk width/height must be positive');

  const sizeByState = {} as Record<TreeTextureState, TreeSize>;
  for (const state of TREE_TEXTURE_STATES) {
    const size = raw.canopy?.sizeByState?.[state];
    if (!isPositive(size?.width) || !isPositive(size?.height)) {
      fail(`canopy.sizeByState.${state} width/height must be positive`);
    } else {
      sizeByState[state] = { width: size.width, height: size.height };
    }
  }
  const shape = raw.canopy?.shape ?? 'round';
  if (shape !== 'round' && shape !== 'oval') fail('canopy.shape must be "round" or "oval"');

  const result: TreeVisualDefinition = {
    kind: 'tree',
    keyPrefix: raw.keyPrefix || `tree_${cropId}`,
    stageStates: stageStates as TreeStageState[],
    trunk: { width: raw.trunk?.width ?? 0, height: raw.trunk?.height ?? 0, color: color(raw.trunk?.color, 'trunk.color') },
    canopy: {
      sizeByState,
      baseColor: color(raw.canopy?.baseColor, 'canopy.baseColor'),
      variantColors: (raw.canopy?.variantColors ?? []).map((c, i) => color(c, `canopy.variantColors[${i}]`)),
      shape: shape === 'oval' ? 'oval' : 'round',
      offset: raw.canopy?.offset ?? { x: 0, y: 0 },
    },
  };

  if (raw.fruit) result.fruit = normalizeFruit(raw.fruit, color, fail);
  if (raw.seasonal) result.seasonal = normalizeSeasonal(raw.seasonal, color, fail);
  return result;
}

function normalizeFruit(
  raw: NonNullable<RawTreeVisualDefinition['fruit']>,
  color: (value: unknown, label: string) => number,
  fail: (message: string) => void,
): NonNullable<TreeVisualDefinition['fruit']> {
  if (!raw.fruitId) fail('fruit.fruitId is required');
  const maxVisible = raw.maxVisible ?? DEFAULT_MAX_VISIBLE;
  if (!Number.isInteger(maxVisible) || maxVisible < 1) fail('fruit.maxVisible must be an integer >= 1');

  const slots: FruitSlot[] = raw.slots ?? [];
  if (!slots.every((s) => isUnit(s?.x) && isUnit(s?.y))) fail('fruit.slots entries need x/y between -1 and 1');
  if (slots.length > 0 && slots.length < maxVisible) fail(`fruit.slots has ${slots.length} entries, fewer than maxVisible ${maxVisible}`);

  const ripeness = {} as Record<Ripeness, number>;
  for (const level of RIPENESS_LEVELS) ripeness[level] = color(raw.ripeness?.[level], `fruit.ripeness.${level}`);
  return { fruitId: raw.fruitId, maxVisible, slots, ripeness };
}

function normalizeSeasonal(
  raw: NonNullable<RawTreeVisualDefinition['seasonal']>,
  color: (value: unknown, label: string) => number,
  fail: (message: string) => void,
): Partial<Record<Season, SeasonVisual>> {
  const result: Partial<Record<Season, SeasonVisual>> = {};
  for (const [name, visual] of Object.entries(raw)) {
    if (!SEASONS.includes(name as Season)) {
      fail(`seasonal has unknown season "${name}"`);
      continue;
    }
    const entry: SeasonVisual = {};
    if (visual.tint !== undefined) entry.tint = color(visual.tint, `seasonal.${name}.tint`);
    if (visual.blossom !== undefined) entry.blossom = visual.blossom;
    if (visual.bare !== undefined) entry.bare = visual.bare;
    result[name as Season] = entry;
  }
  return result;
}
