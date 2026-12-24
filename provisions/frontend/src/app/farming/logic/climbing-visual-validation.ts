import {
  ClimbingFlower,
  ClimbingLeaf,
  ClimbingSupport,
  ClimbingVine,
  FLOWER_SHAPES,
  FlowerShape,
  LEAF_SHAPES,
  LeafShape,
  RawTreeVisualDefinition,
  SUPPORT_KINDS,
  SUPPORT_MATERIALS,
  SupportKind,
  SupportMaterial,
  TREE_STAGE_STATES,
  TreeStageState,
  TreeVisualDefinition,
  VINE_FRUIT_SHAPES,
} from '../model/tree-visual';

type Fail = (message: string) => void;
type ReadColor = (value: unknown, label: string) => number;

/** The post reaches at least this far up the mature plant. */
const MIN_SUPPORT_COVER = 0.9;
const MAX_SUPPORT_HEIGHT = 4;
const MAX_CROSSBARS = 5;
const DEFAULT_CROSSBARS = 2;
const MAX_TIES = 8;
const MAX_RING_RADIUS = 2;
const DEFAULT_RING_RADIUS = 0.5;
const MAX_COILS = 12;
const DEFAULT_COILS = 4;
const MAX_VINE_PX = 8;
const MAX_TENDRILS = 12;
const DEFAULT_CLIMB: Record<TreeStageState, number> = { sapling: 0.3, young: 0.65, mature: 1 };
const DEFAULT_LEAF_SIZE = 0.4;
const MAX_LEAVES = 40;
const DEFAULT_LEAF_COUNT = 12;
const MAX_LOBES = 9;
const MAX_FRONT_RATIO = 0.4;
const DEFAULT_FRONT_RATIO = 0.2;
const DEFAULT_FLOWER_SIZE = 0.1;

/**
 * Validates the parts of a climbing plant and fills in their defaults, and the leaves of a `stems` canopy; returns
 * nothing for any other plant. A `vine` trunk cannot stand on its own, so it always needs a support.
 */
export function normalizeClimbing(
  raw: RawTreeVisualDefinition,
  visual: TreeVisualDefinition,
  color: ReadColor,
  fail: Fail,
): Partial<Pick<TreeVisualDefinition, 'support' | 'vine' | 'leaf' | 'flower' | 'autumnColor'>> {
  const climbs = visual.trunk.style === 'vine' && visual.canopy.shape === 'vines';
  if (!raw.support) {
    if (visual.trunk.style === 'vine') fail('trunk.style "vine" needs a support');
    if (visual.canopy.shape === 'vines') fail('canopy.shape "vines" needs a support');
    if (visual.fruit && VINE_FRUIT_SHAPES.some((shape) => shape === visual.fruit?.shape)) fail(`fruit.shape "${visual.fruit.shape}" needs a support`);
    if (raw.autumnColor !== undefined) fail('autumnColor needs a support');
    if (visual.canopy.shape !== 'stems') return {};
    // Upright herb stems carry the same compound leaves as a climber, only without the support.
    const leaf = normalizeLeaf(raw.leaf ?? {}, visual, color, fail);
    if (leaf.shape === 'rib') fail('leaf.shape "rib" needs a support');
    return { leaf };
  }
  if (!climbs) fail('a support needs trunk.style "vine" and canopy.shape "vines"');
  return {
    support: normalizeSupport(raw.support, visual, color, fail),
    vine: normalizeVine(raw.vine ?? {}, visual, color, fail),
    leaf: normalizeLeaf(raw.leaf ?? {}, visual, color, fail),
    ...(raw.flower ? { flower: normalizeFlower(raw.flower, color, fail) } : {}),
    ...(raw.autumnColor === undefined ? {} : { autumnColor: flag(raw.autumnColor, false, 'autumnColor', fail) }),
  };
}

function normalizeSupport(raw: NonNullable<RawTreeVisualDefinition['support']>, visual: TreeVisualDefinition, color: ReadColor, fail: Fail): ClimbingSupport {
  const height = upTo(raw.height, MAX_SUPPORT_HEIGHT, 0, 'support.height', fail);
  const mature = visual.canopy.sizeByState.mature?.height ?? 0;
  if (height < mature * MIN_SUPPORT_COVER) fail(`support.height must be at least ${MIN_SUPPORT_COVER} times the mature canopy height`);
  const tone = color(raw.color, 'support.color');
  return {
    kind: oneOf<SupportKind>(raw.kind, SUPPORT_KINDS, 'pole', 'support.kind', fail),
    height,
    width: upTo(raw.width, 1, 0, 'support.width', fail),
    material: oneOf<SupportMaterial>(raw.material, SUPPORT_MATERIALS, 'bamboo', 'support.material', fail),
    color: tone,
    crossbars: wholeNumber(raw.crossbars, 1, MAX_CROSSBARS, DEFAULT_CROSSBARS, 'support.crossbars', fail),
    ties: wholeNumber(raw.ties, 0, MAX_TIES, 0, 'support.ties', fail),
    net: flag(raw.net, false, 'support.net', fail),
    ring: {
      radius: upTo(raw.ring?.radius, MAX_RING_RADIUS, DEFAULT_RING_RADIUS, 'support.ring.radius', fail),
      color: raw.ring?.color === undefined ? tone : color(raw.ring.color, 'support.ring.color'),
    },
  };
}

function normalizeVine(raw: NonNullable<RawTreeVisualDefinition['vine']>, visual: TreeVisualDefinition, color: ReadColor, fail: Fail): ClimbingVine {
  const climb = {} as Record<TreeStageState, number>;
  for (const stage of TREE_STAGE_STATES) climb[stage] = upTo(raw.climb?.[stage], 1, DEFAULT_CLIMB[stage], `vine.climb.${stage}`, fail);
  return {
    coils: wholeNumber(raw.coils, 0, MAX_COILS, DEFAULT_COILS, 'vine.coils', fail),
    coilDirection: oneOf<'cw' | 'ccw'>(raw.coilDirection, ['cw', 'ccw'], 'ccw', 'vine.coilDirection', fail),
    ...(raw.thickness === undefined ? {} : { thickness: wholeNumber(raw.thickness, 1, MAX_VINE_PX, 1, 'vine.thickness', fail) }),
    tendrils: wholeNumber(raw.tendrils, 0, MAX_TENDRILS, 0, 'vine.tendrils', fail),
    tendrilColor: raw.tendrilColor === undefined ? visual.trunk.color : color(raw.tendrilColor, 'vine.tendrilColor'),
    ...(raw.woody === undefined ? {} : { woody: flag(raw.woody, false, 'vine.woody', fail) }),
    climb,
  };
}

function normalizeLeaf(raw: NonNullable<RawTreeVisualDefinition['leaf']>, visual: TreeVisualDefinition, color: ReadColor, fail: Fail): ClimbingLeaf {
  const frontRatio = raw.frontRatio ?? DEFAULT_FRONT_RATIO;
  if (!(typeof frontRatio === 'number' && frontRatio >= 0 && frontRatio <= MAX_FRONT_RATIO)) fail(`leaf.frontRatio must be between 0 and ${MAX_FRONT_RATIO}`);
  return {
    shape: oneOf<LeafShape>(raw.shape, LEAF_SHAPES, 'heart', 'leaf.shape', fail),
    size: upTo(raw.size, 1, DEFAULT_LEAF_SIZE, 'leaf.size', fail),
    count: wholeNumber(raw.count, 1, MAX_LEAVES, DEFAULT_LEAF_COUNT, 'leaf.count', fail),
    lobes: wholeNumber(raw.lobes, 1, MAX_LOBES, 1, 'leaf.lobes', fail),
    serrated: flag(raw.serrated, false, 'leaf.serrated', fail),
    veins: flag(raw.veins, true, 'leaf.veins', fail),
    color: raw.color === undefined ? visual.canopy.baseColor : color(raw.color, 'leaf.color'),
    frontRatio,
  };
}

function normalizeFlower(raw: NonNullable<RawTreeVisualDefinition['flower']>, color: ReadColor, fail: Fail): ClimbingFlower {
  return {
    shape: oneOf<FlowerShape>(raw.shape, FLOWER_SHAPES, 'star', 'flower.shape', fail),
    color: color(raw.color, 'flower.color'),
    size: upTo(raw.size, 1, DEFAULT_FLOWER_SIZE, 'flower.size', fail),
  };
}

export function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T, label: string, fail: Fail): T {
  const found = allowed.find((name) => name === (value ?? fallback));
  if (found === undefined) fail(`${label} must be one of ${allowed.join(', ')}`);
  return found ?? fallback;
}

/** A number in (0, max]. */
function upTo(value: number | undefined, max: number, fallback: number, label: string, fail: Fail): number {
  const picked = value ?? fallback;
  if (typeof picked === 'number' && picked > 0 && picked <= max) return picked;
  fail(`${label} must be greater than 0 and at most ${max}`);
  return fallback;
}

export function wholeNumber(value: unknown, min: number, max: number, fallback: number, label: string, fail: Fail): number {
  const picked = value ?? fallback;
  if (typeof picked === 'number' && Number.isInteger(picked) && picked >= min && picked <= max) return picked;
  fail(`${label} must be an integer between ${min} and ${max}`);
  return fallback;
}

function flag(value: boolean | undefined, fallback: boolean, label: string, fail: Fail): boolean {
  const picked = value ?? fallback;
  if (typeof picked === 'boolean') return picked;
  fail(`${label} must be true or false`);
  return fallback;
}
