import {
  FRUIT_PATTERNS,
  FRUIT_SHAPES,
  FRUIT_SLINGS,
  FruitPattern,
  FruitShape,
  FruitSling,
  FrondSettings,
  FruitSlot,
  RawTreeVisualDefinition,
  RIPENESS_LEVELS,
  Ripeness,
  SeasonVisual,
  TREE_CANOPY_SHAPES,
  TREE_STAGE_STATES,
  TREE_TEXTURE_STATES,
  TREE_TRUNK_STYLES,
  TreeCanopyShape,
  TreeSize,
  TreeStageState,
  TreeTextureState,
  TreeTrunkStyle,
  TreeVisualDefinition,
} from '../model/tree-visual';
import { SEASONS, Season } from '../model/types';
import { normalizeClimbing } from './climbing-visual-validation';
import { normalizeFlowerPlant } from './flower-visual-validation';

/** Fruit drawn per tree when the data gives no `maxVisible`. */
const DEFAULT_MAX_VISIBLE = 6;
const DEFAULT_FROND_COUNT = 7;
const DEFAULT_FROND_DROOP = 0.5;
const MAX_FRONDS = 16;
/** Up to a half turn: near ±180 a hanging fruit (an ear, a plume) stands upright on its stalk. */
const MAX_SLOT_TILT = 180;
const MAX_FRUIT_BEND = 0.5;
/** Frond crown reach down the stem when the data gives none: the usual crown overlap of the renderer's tree geometry. */
const DEFAULT_FROND_DRAPE = 0.25;
/** The crown may hang at most this far down the stem (keeps the stem foot visible). */
const MAX_FROND_DRAPE = 0.9;
const MIN_FROND_BLADE = 0.2;
const MAX_FROND_BLADE = 2;
const MAX_FROND_SPREAD = 0.9;
const MAX_FRUIT_STALK_PX = 12;
const MAX_FRUIT_LENGTH = 5;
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
/** Fruit slots are offsets from the canopy centre in tiles; tall crowns reach past one tile. */
const SLOT_LIMIT = 2;
const isUnit = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= -SLOT_LIMIT && value <= SLOT_LIMIT;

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
  const shape = (raw.canopy?.shape ?? 'round') as TreeCanopyShape;
  if (!TREE_CANOPY_SHAPES.includes(shape)) fail(`canopy.shape must be one of ${TREE_CANOPY_SHAPES.join(', ')}`);
  const trunkStyle = (raw.trunk?.style ?? 'woody') as TreeTrunkStyle;
  if (!TREE_TRUNK_STYLES.includes(trunkStyle)) fail(`trunk.style must be one of ${TREE_TRUNK_STYLES.join(', ')}`);
  const smooth = raw.trunk?.smooth;
  if (smooth !== undefined && typeof smooth !== 'boolean') fail('trunk.smooth must be true or false');
  const fronds = normalizeFronds(raw.canopy?.fronds, fail);
  const twisted = raw.trunk?.twisted;
  if (twisted !== undefined && typeof twisted !== 'boolean') fail('trunk.twisted must be true or false');
  const straight = raw.trunk?.straight;
  if (straight !== undefined && typeof straight !== 'boolean') fail('trunk.straight must be true or false');
  const sparse = raw.canopy?.sparse;
  if (sparse !== undefined && typeof sparse !== 'boolean') fail('canopy.sparse must be true or false');
  const longLeaves = raw.canopy?.longLeaves;
  if (longLeaves !== undefined && typeof longLeaves !== 'boolean') fail('canopy.longLeaves must be true or false');
  const broadLeaves = raw.canopy?.broadLeaves;
  if (broadLeaves !== undefined && typeof broadLeaves !== 'boolean') fail('canopy.broadLeaves must be true or false');
  const pinnateLeaves = raw.canopy?.pinnateLeaves;
  if (pinnateLeaves !== undefined && typeof pinnateLeaves !== 'boolean') fail('canopy.pinnateLeaves must be true or false');
  if (pinnateLeaves === true && longLeaves === true) fail('canopy.pinnateLeaves and canopy.longLeaves cannot both be true');
  const twigLeaves = raw.canopy?.twigLeaves;
  if (twigLeaves !== undefined && typeof twigLeaves !== 'boolean') fail('canopy.twigLeaves must be true or false');
  if (twigLeaves === true && (longLeaves === true || pinnateLeaves === true)) fail('canopy.twigLeaves cannot be combined with canopy.longLeaves or canopy.pinnateLeaves');
  const taper = raw.canopy?.taper;
  if (taper !== undefined && (typeof taper !== 'number' || !Number.isFinite(taper) || taper < 0 || taper > 1)) fail('canopy.taper must be a number from 0 to 1');
  const lowBranches = raw.trunk?.lowBranches;
  if (lowBranches !== undefined && typeof lowBranches !== 'boolean') fail('trunk.lowBranches must be true or false');
  const hangingBoughs = raw.canopy?.hangingBoughs ?? false;
  if (typeof hangingBoughs !== 'boolean') fail('canopy.hangingBoughs must be true or false');

  const result: TreeVisualDefinition = {
    kind: 'tree',
    keyPrefix: raw.keyPrefix || `tree_${cropId}`,
    stageStates: stageStates as TreeStageState[],
    trunk: {
      width: raw.trunk?.width ?? 0,
      height: raw.trunk?.height ?? 0,
      color: color(raw.trunk?.color, 'trunk.color'),
      style: TREE_TRUNK_STYLES.includes(trunkStyle) ? trunkStyle : 'woody',
      ...(typeof smooth === 'boolean' ? { smooth } : {}),
      // Optional looks stay absent when not authored, so existing species keep their exact settings.
      ...(typeof twisted === 'boolean' ? { twisted } : {}),
      ...(typeof straight === 'boolean' ? { straight } : {}),
      ...(typeof lowBranches === 'boolean' ? { lowBranches } : {}),
    },
    canopy: {
      sizeByState,
      baseColor: color(raw.canopy?.baseColor, 'canopy.baseColor'),
      variantColors: (raw.canopy?.variantColors ?? []).map((c, i) => color(c, `canopy.variantColors[${i}]`)),
      shape: TREE_CANOPY_SHAPES.includes(shape) ? shape : 'round',
      fronds,
      offset: raw.canopy?.offset ?? { x: 0, y: 0 },
      hangingBoughs: hangingBoughs === true,
      ...(typeof sparse === 'boolean' ? { sparse } : {}),
      ...(typeof longLeaves === 'boolean' ? { longLeaves } : {}),
      ...(typeof broadLeaves === 'boolean' ? { broadLeaves } : {}),
      ...(typeof pinnateLeaves === 'boolean' ? { pinnateLeaves } : {}),
      ...(typeof twigLeaves === 'boolean' ? { twigLeaves } : {}),
      ...(typeof taper === 'number' ? { taper } : {}),
    },
  };

  if (raw.fruit) result.fruit = normalizeFruit(raw.fruit, color, fail, raw.fruit.shape === 'bloom' ? raw.bloom?.color : undefined);
  if (raw.seasonal) result.seasonal = normalizeSeasonal(raw.seasonal, color, fail);
  if (raw.flooded !== undefined) {
    if (typeof raw.flooded !== 'boolean') fail('flooded must be true or false');
    result.flooded = raw.flooded === true;
  }
  Object.assign(result, normalizeClimbing(raw, result, color, fail), normalizeFlowerPlant(raw, result, color, fail));
  return result;
}

function normalizeFronds(raw: NonNullable<RawTreeVisualDefinition['canopy']>['fronds'], fail: (message: string) => void): FrondSettings {
  const count = raw?.count ?? DEFAULT_FROND_COUNT;
  const droop = raw?.droop ?? DEFAULT_FROND_DROOP;
  const drape = raw?.drape ?? DEFAULT_FROND_DRAPE;
  if (!Number.isInteger(count) || count < 1 || count > MAX_FRONDS) fail(`canopy.fronds.count must be an integer between 1 and ${MAX_FRONDS}`);
  if (typeof droop !== 'number' || !Number.isFinite(droop) || droop < 0 || droop > 1) fail('canopy.fronds.droop must be between 0 and 1');
  if (typeof drape !== 'number' || !Number.isFinite(drape) || drape < 0 || drape > MAX_FROND_DRAPE) fail(`canopy.fronds.drape must be between 0 and ${MAX_FROND_DRAPE}`);
  const fronds: FrondSettings = { count, droop, drape };
  // Optional looks stay absent when not authored, so existing species keep their exact settings.
  if (raw?.blade !== undefined) {
    if (typeof raw.blade !== 'number' || !(raw.blade >= MIN_FROND_BLADE && raw.blade <= MAX_FROND_BLADE)) {
      fail(`canopy.fronds.blade must be between ${MIN_FROND_BLADE} and ${MAX_FROND_BLADE}`);
    }
    fronds.blade = raw.blade;
  }
  if (raw?.torn !== undefined) {
    if (typeof raw.torn !== 'boolean') fail('canopy.fronds.torn must be true or false');
    fronds.torn = raw.torn === true;
  }
  if (raw?.leaflets !== undefined) {
    if (typeof raw.leaflets !== 'boolean') fail('canopy.fronds.leaflets must be true or false');
    fronds.leaflets = raw.leaflets === true;
  }
  if (raw?.spread !== undefined) {
    if (typeof raw.spread !== 'number' || !(raw.spread > 0 && raw.spread <= MAX_FROND_SPREAD)) fail(`canopy.fronds.spread must be above 0 and at most ${MAX_FROND_SPREAD}`);
    fronds.spread = raw.spread;
  }
  return fronds;
}

function normalizeFruit(
  raw: NonNullable<RawTreeVisualDefinition['fruit']>,
  color: (value: unknown, label: string) => number,
  fail: (message: string) => void,
  defaultColor?: unknown,
): NonNullable<TreeVisualDefinition['fruit']> {
  if (!raw.fruitId) fail('fruit.fruitId is required');
  const shape = (raw.shape ?? 'round') as FruitShape;
  if (!FRUIT_SHAPES.includes(shape)) fail(`fruit.shape must be one of ${FRUIT_SHAPES.join(', ')}`);
  const maxVisible = raw.maxVisible ?? DEFAULT_MAX_VISIBLE;
  if (!Number.isInteger(maxVisible) || maxVisible < 1) fail('fruit.maxVisible must be an integer >= 1');

  const scale = raw.scale ?? 1;
  if (!(typeof scale === 'number' && scale > 0)) fail('fruit.scale must be a number > 0');
  const bend = raw.bend ?? 0;
  if (!(typeof bend === 'number' && bend >= 0 && bend <= MAX_FRUIT_BEND)) fail(`fruit.bend must be between 0 and ${MAX_FRUIT_BEND}`);

  const slots: FruitSlot[] = raw.slots ?? [];
  if (!slots.every((s) => isUnit(s?.x) && isUnit(s?.y))) fail('fruit.slots entries need x/y between -2 and 2');
  if (!slots.every((s) => s?.tilt === undefined || (typeof s.tilt === 'number' && Math.abs(s.tilt) <= MAX_SLOT_TILT))) {
    fail(`fruit.slots tilt must be between -${MAX_SLOT_TILT} and ${MAX_SLOT_TILT} degrees`);
  }
  if (slots.length > 0 && slots.length < maxVisible) fail(`fruit.slots has ${slots.length} entries, fewer than maxVisible ${maxVisible}`);

  const ripeness = {} as Record<Ripeness, number>;
  for (const level of RIPENESS_LEVELS) ripeness[level] = color(raw.ripeness?.[level] ?? defaultColor, `fruit.ripeness.${level}`);
  return { fruitId: raw.fruitId, shape: FRUIT_SHAPES.includes(shape) ? shape : 'round', maxVisible, scale, bend, slots, ripeness, ...normalizeHangingFruit(raw, fail) };
}

/** The optional looks of fruit on climbing plants; each stays absent unless authored. */
function normalizeHangingFruit(
  raw: NonNullable<RawTreeVisualDefinition['fruit']>,
  fail: (message: string) => void,
): Pick<NonNullable<TreeVisualDefinition['fruit']>, 'stalk' | 'pattern' | 'sling' | 'winged' | 'length'> {
  const { hang, stalk, pattern, sling, winged, length } = raw;
  if (hang !== undefined && hang !== 'down') fail('fruit.hang must be "down"');
  if (stalk !== undefined && !(Number.isInteger(stalk) && stalk >= 0 && stalk <= MAX_FRUIT_STALK_PX)) fail(`fruit.stalk must be an integer between 0 and ${MAX_FRUIT_STALK_PX}`);
  if (pattern !== undefined && !FRUIT_PATTERNS.includes(pattern as FruitPattern)) fail(`fruit.pattern must be one of ${FRUIT_PATTERNS.join(', ')}`);
  if (sling !== undefined && !FRUIT_SLINGS.includes(sling as FruitSling)) fail(`fruit.sling must be one of ${FRUIT_SLINGS.join(', ')}`);
  if (winged !== undefined && typeof winged !== 'boolean') fail('fruit.winged must be true or false');
  if (length !== undefined && !(isPositive(length) && length <= MAX_FRUIT_LENGTH)) fail(`fruit.length must be a number > 0 and <= ${MAX_FRUIT_LENGTH}`);
  return {
    ...(stalk !== undefined ? { stalk } : {}),
    ...(pattern !== undefined ? { pattern: pattern as FruitPattern } : {}),
    ...(sling !== undefined ? { sling: sling as FruitSling } : {}),
    ...(winged !== undefined ? { winged } : {}),
    ...(length !== undefined ? { length } : {}),
  };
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
    if (visual.leafColor !== undefined) entry.leafColor = color(visual.leafColor, `seasonal.${name}.leafColor`);
    if (visual.blossom !== undefined) entry.blossom = visual.blossom;
    if (visual.bare !== undefined) entry.bare = visual.bare;
    result[name as Season] = entry;
  }
  return result;
}
