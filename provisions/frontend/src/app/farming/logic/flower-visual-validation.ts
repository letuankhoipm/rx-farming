import {
  BASAL_LEAF_SHAPES,
  BasalLeaf,
  BasalLeafShape,
  BLOOM_FORMS,
  BloomForm,
  BloomSettings,
  RawTreeVisualDefinition,
  ROOT_FORMS,
  RootForm,
  TREE_STAGE_STATES,
  TreeStageState,
  TreeVisualDefinition,
} from '../model/tree-visual';
import { oneOf, wholeNumber } from './climbing-visual-validation';

type Fail = (message: string) => void;
type ReadColor = (value: unknown, label: string) => number;

const MAX_BASAL_LEAVES = 12;
const MAX_LEAF_SPREAD = 0.9;
const DEFAULT_BASAL_LEAVES: Record<TreeStageState, number> = { sapling: 1, young: 2, mature: 3 };
const MIN_PETALS = 3;
const MAX_PETALS = 24;
const DEFAULT_PETALS = 6;
const MIN_BLOOM_PX = 4;
const MAX_BLOOM_PX = 32;
const DEFAULT_BLOOM_PX = 9;
const MAX_BLOOM_VARIANTS = 8;
/** Canopies a root can stand under: a rosette from the ground, a low bush, or upright herb stems. */
const ROOT_CANOPIES: readonly TreeVisualDefinition['canopy']['shape'][] = ['basal_leaves', 'bush', 'stems'];

/** Validates the parts of a flower plant or a root crop and fills in their defaults; returns nothing for any other plant. */
export function normalizeFlowerPlant(
  raw: RawTreeVisualDefinition,
  visual: TreeVisualDefinition,
  color: ReadColor,
  fail: Fail,
): Partial<Pick<TreeVisualDefinition, 'leaf' | 'bloom' | 'root'>> {
  const blooms = raw.fruit?.shape === 'bloom';
  if (blooms && !raw.bloom) fail('fruit.shape "bloom" needs bloom');
  const roots = raw.fruit?.shape === 'root';
  if (roots && !ROOT_CANOPIES.includes(visual.canopy.shape)) fail(`fruit.shape "root" needs canopy.shape ${ROOT_CANOPIES.map((c) => `"${c}"`).join(' or ')}`);
  if (!roots && raw.root !== undefined) fail('root needs fruit.shape "root"');
  return {
    ...(visual.canopy.shape === 'basal_leaves' ? { leaf: normalizeBasalLeaf(raw.leaf ?? {}, visual, color, fail) } : {}),
    ...(blooms && raw.bloom ? { bloom: normalizeBloom(raw.bloom, color, fail) } : {}),
    ...(roots ? { root: { form: oneOf<RootForm>(raw.root?.form, ROOT_FORMS, 'taproot', 'root.form', fail) } } : {}),
  };
}

function normalizeBasalLeaf(raw: NonNullable<RawTreeVisualDefinition['leaf']>, visual: TreeVisualDefinition, color: ReadColor, fail: Fail): BasalLeaf {
  if (raw.count !== undefined && typeof raw.count !== 'object') fail('leaf.count of basal_leaves must give a number per growth stage');
  if (raw.spread !== undefined && (typeof raw.spread !== 'number' || !(raw.spread > 0 && raw.spread <= MAX_LEAF_SPREAD))) fail(`leaf.spread must be above 0 and at most ${MAX_LEAF_SPREAD}`);
  const perStage = typeof raw.count === 'object' ? raw.count : {};
  const count = {} as Record<TreeStageState, number>;
  for (const stage of TREE_STAGE_STATES) count[stage] = wholeNumber(perStage[stage], 1, MAX_BASAL_LEAVES, DEFAULT_BASAL_LEAVES[stage], `leaf.count.${stage}`, fail);
  return {
    shape: oneOf<BasalLeafShape>(raw.shape, BASAL_LEAF_SHAPES, 'lanceolate', 'leaf.shape', fail),
    count,
    color: raw.color === undefined ? visual.canopy.baseColor : color(raw.color, 'leaf.color'),
    ...(raw.spread === undefined ? {} : { spread: raw.spread }),
  };
}

function normalizeBloom(raw: NonNullable<RawTreeVisualDefinition['bloom']>, color: ReadColor, fail: Fail): BloomSettings {
  return {
    form: oneOf<BloomForm>(raw.form, BLOOM_FORMS, 'cup', 'bloom.form', fail),
    color: color(raw.color, 'bloom.color'),
    petals: wholeNumber(raw.petals, MIN_PETALS, MAX_PETALS, DEFAULT_PETALS, 'bloom.petals', fail),
    size: wholeNumber(raw.size, MIN_BLOOM_PX, MAX_BLOOM_PX, DEFAULT_BLOOM_PX, 'bloom.size', fail),
    ...(raw.center === undefined ? {} : { center: color(raw.center, 'bloom.center') }),
    ...(raw.variantColors === undefined ? {} : { variantColors: normalizeVariantColors(raw.variantColors, color, fail) }),
  };
}

function normalizeVariantColors(raw: unknown, color: ReadColor, fail: Fail): number[] {
  if (!Array.isArray(raw) || raw.length > MAX_BLOOM_VARIANTS) {
    fail(`bloom.variantColors must be a list of at most ${MAX_BLOOM_VARIANTS} colours`);
    return [];
  }
  return raw.map((value, i) => color(value, `bloom.variantColors[${i}]`));
}
