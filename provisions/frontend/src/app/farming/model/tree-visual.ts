import { Season } from './types';

export type TreeVisualState = 'sapling' | 'young' | 'mature' | 'fruiting' | 'withered';

/** Growth looks a stage can map to (`fruiting` / `withered` are derived, never listed in data). */
export type TreeStageState = 'sapling' | 'young' | 'mature';

/** States that own their own textures (`fruiting` reuses `mature`). */
export type TreeTextureState = TreeStageState | 'withered';

export type Ripeness = 'unripe' | 'ripening' | 'ripe';

export const TREE_STAGE_STATES: readonly TreeStageState[] = ['sapling', 'young', 'mature'];
export const TREE_TEXTURE_STATES: readonly TreeTextureState[] = ['sapling', 'young', 'mature', 'withered'];
export const RIPENESS_LEVELS: readonly Ripeness[] = ['unripe', 'ripening', 'ripe'];

/** `woody`: bark-textured trunk with a root flare; `stem`: smooth, ringed pseudo-stem (banana, papaya); `vine`: thin climbing stalk on an upright support (`visual.support`, required); `cane`: clump of jointed canes (sugarcane, bamboo). */
export type TreeTrunkStyle = 'woody' | 'stem' | 'vine' | 'cane';
/** `round`/`oval`: blobby leaf mass; `cone`: sparse tiers of leaf clumps narrowing to a point at the top (durian); `fronds`: long arching leaves from the stem top (banana, palms); `blades`: tuft of narrow pointed leaves from the ground (rice, grasses); `bush`: low dome of many small leaves (berries); `vines`: single leaves growing along a climbing vine (`visual.leaf`); `basal_leaves`: a few broad leaves from the ground (flowers, `visual.leaf`); `stems`: a clump of soft upright stems from the ground carrying compound leaves (potato, leafy vegetables, `visual.leaf`). */
export type TreeCanopyShape = 'round' | 'oval' | 'cone' | 'fronds' | 'bush' | 'blades' | 'vines' | 'basal_leaves' | 'umbrella' | 'column' | 'stems';
/**
 * `round`: apple-like; `hairy`: a round fruit bristling with soft curly spines, pale at their tips (rambutan); `crescent`: curved finger fruit such as a banana; `mango`: a lopsided kidney-shaped fruit, leaning, with a leaf by its stem; `beaded`: a pod pinched between its seeds into a gently curved chain of round beads (tamarind); `coconut`: wide nut in a fibrous husk; `panicle`: ear of grain or plume; `stalk`: a whole grain stalk (rice), bending out of the root with its ear on top; `bloom`: a whole flower stem (`visual.bloom`), rooted like a `stalk`; `root`: the root or tuber of a root crop standing in the soil at the foot of a `basal_leaves` or `bush` canopy, partly above the ground (`visual.root`).
 * On climbing plants only: `melon`, `gourd` (two bulbs and a waist), `cylinder`, `pod`, `cluster` (grapes), `dragon` (scaled), `passion`.
 */
export type FruitShape = 'round' | 'hairy' | 'crescent' | 'beaded' | 'pear' | 'mango' | 'bunch' | 'coconut' | 'durian' | 'panicle' | 'stalk' | 'bloom' | 'root' | VineFruitShape;
export type VineFruitShape = 'melon' | 'gourd' | 'cylinder' | 'pod' | 'cluster' | 'dragon' | 'passion';

/** `pole`: one post; `tripod`: three poles meeting at the top; `trellis`: two posts with crossbars and maybe a net; `arbor`: a post under an overhanging bar; `post_ring`: a thick post with a ring near its top that the stems hang over. */
export type SupportKind = 'pole' | 'tripod' | 'trellis' | 'arbor' | 'post_ring';
export type SupportMaterial = 'bamboo' | 'wood' | 'concrete' | 'metal';
/** `rib`: no leaves; flat edged stem joints take their place (dragon fruit). */
export type LeafShape = 'heart' | 'lobed' | 'palmate' | 'pinnate' | 'trifoliate' | 'rib';
/** Leaf of a `basal_leaves` canopy; `lanceolate`: a broad strap tapering to a point (tulip); `lyrate`: lobed along a long stalk, ending in a large round lobe (radish). */
export type BasalLeafShape = 'lanceolate' | 'lyrate';
/** Body of a `root` fruit: `taproot`: long and upright with a shoulder tinted toward the leaves (radish, carrot); `tuber`: a round or oval lump lying half out of the soil (potato). */
export type RootForm = 'taproot' | 'tuber';
/** Head of a `bloom`: `cup` (tulip), `daisy` (rays round a disc), `rosette` (rose), `spike` (florets up the stem), `trumpet` (lily). */
export type BloomForm = 'cup' | 'daisy' | 'rosette' | 'spike' | 'trumpet';
export type FlowerShape = 'star' | 'trumpet' | 'pea' | 'cluster' | 'bloom' | 'corona';
/** Skin of a `melon` (`stripes`, `netted`, `ribs`) or a `cylinder` (`bumps`, `ribbed`). */
export type FruitPattern = 'stripes' | 'netted' | 'ribs' | 'bumps' | 'ribbed';
export type FruitSling = 'net' | 'cloth';

export const TREE_TRUNK_STYLES: readonly TreeTrunkStyle[] = ['woody', 'stem', 'vine', 'cane'];
export const TREE_CANOPY_SHAPES: readonly TreeCanopyShape[] = ['round', 'oval', 'cone', 'fronds', 'bush', 'blades', 'vines', 'basal_leaves', 'umbrella', 'column', 'stems'];
export const VINE_FRUIT_SHAPES: readonly VineFruitShape[] = ['melon', 'gourd', 'cylinder', 'pod', 'cluster', 'dragon', 'passion'];
export const FRUIT_SHAPES: readonly FruitShape[] = ['round', 'hairy', 'crescent', 'beaded', 'pear', 'mango', 'bunch', 'coconut', 'durian', 'panicle', 'stalk', 'bloom', 'root', ...VINE_FRUIT_SHAPES];
export const SUPPORT_KINDS: readonly SupportKind[] = ['pole', 'tripod', 'trellis', 'arbor', 'post_ring'];
export const SUPPORT_MATERIALS: readonly SupportMaterial[] = ['bamboo', 'wood', 'concrete', 'metal'];
export const LEAF_SHAPES: readonly LeafShape[] = ['heart', 'lobed', 'palmate', 'pinnate', 'trifoliate', 'rib'];
export const BASAL_LEAF_SHAPES: readonly BasalLeafShape[] = ['lanceolate', 'lyrate'];
export const ROOT_FORMS: readonly RootForm[] = ['taproot', 'tuber'];
export const BLOOM_FORMS: readonly BloomForm[] = ['cup', 'daisy', 'rosette', 'spike', 'trumpet'];
export const FLOWER_SHAPES: readonly FlowerShape[] = ['star', 'trumpet', 'pea', 'cluster', 'bloom', 'corona'];
export const FRUIT_PATTERNS: readonly FruitPattern[] = ['stripes', 'netted', 'ribs', 'bumps', 'ribbed'];
export const FRUIT_SLINGS: readonly FruitSling[] = ['net', 'cloth'];

/**
 * Leaf fan used by the `fronds` and `blades` canopies; `droop` 0 = stiff and upright, 1 = hanging limp. `drape` is how far the crown
 * reaches down the stem, as a fraction of the stem height (0.25 = the usual crown overlap; higher lets the leaves hang
 * toward the foot).
 */
export interface FrondSettings {
  count: number;
  droop: number;
  drape: number;
  /** Blade width over the default frond width (narrow grass-like leaves ≈ 0.35); absent = 1. */
  blade?: number;
  /** false: smooth, pointed leaves without tears (sugarcane, palms with whole blades); absent = torn. */
  torn?: boolean;
  /** true: feather-like leaves of separate narrow leaflets (coconut, palms) instead of one blade; `torn` is then ignored. */
  leaflets?: boolean;
  /** `blades` only: width of the patch of ground the tuft grows from, over its own width, in rows of `count` blades one behind the other; absent = one narrow foot. */
  spread?: number;
}

/** Width × height in tile fractions (1 = one tile edge); pixels are derived from `RenderConfig.tileSize`. */
export interface TreeSize {
  width: number;
  height: number;
}

export interface FruitSlot {
  /** Offset from the canopy centre in tile units (-2..2). */
  x: number;
  y: number;
  /** Optional lean of the fruit sprite in degrees (-90..90, positive = clockwise), e.g. bunches meeting at the top. */
  tilt?: number;
}

export interface SeasonVisual {
  tint?: number;
  /** Woody trees: the leaves of a mature tree turn this colour, drawn in the shape of its own crown. */
  leafColor?: number;
  blossom?: boolean;
  bare?: boolean;
}

/** What a climbing plant grows on. Drawn once per species: it never changes with the growth stage and never withers. */
export interface ClimbingSupport {
  kind: SupportKind;
  /** Post height and width in tile fractions. */
  height: number;
  width: number;
  material: SupportMaterial;
  /** Every tone of the support comes from this colour. */
  color: number;
  /** Horizontal bars of a `trellis` or `arbor`. */
  crossbars: number;
  /** Straw ties that bind the plant to the post. */
  ties: number;
  /** A net between the posts (`trellis` only). */
  net: boolean;
  /** `post_ring` only: ring radius in tile fractions. */
  ring: { radius: number; color: number };
}

export interface ClimbingVine {
  /** Turns round the post over its whole height; 0 = leans on the post. */
  coils: number;
  coilDirection: 'cw' | 'ccw';
  /** Vine width in px; absent = from `trunk.width`. */
  thickness?: number;
  tendrils: number;
  tendrilColor: number;
  /** true: a woody vine (grape) with peeling bark; absent = a soft green stem. */
  woody?: boolean;
  /** How far up the support the vine has climbed, as a fraction of its height. A withered plant keeps the height it died at. */
  climb: Record<TreeStageState, number>;
}

export interface ClimbingLeaf {
  shape: LeafShape;
  /** Leaf length (of one stem joint for `rib`) in tile fractions. */
  size: number;
  /** Leaves (hanging stems for `rib`) of the mature plant; younger stages get the share given by `vine.climb`. */
  count: number;
  /** Lobes or leaflets; for `rib` the number of lit-to-dark faces along the stem. */
  lobes: number;
  serrated: boolean;
  veins: boolean;
  color: number;
  /** Share of the leaves drawn over the fruit. */
  frontRatio: number;
}

export interface ClimbingFlower {
  shape: FlowerShape;
  color: number;
  /** Petal length (half the width) in tile fractions. */
  size: number;
}

/** Leaves of a `basal_leaves` canopy, all growing from the foot of the plant. */
export interface BasalLeaf {
  shape: BasalLeafShape;
  count: Record<TreeStageState, number>;
  color: number;
  /** Width of the strip the leaves are rooted in, over the crown width (0..0.9); absent = one foot. */
  spread?: number;
}

/** The roots of a plant whose fruit is a `root`. */
export interface RootSettings {
  form: RootForm;
}

/** The flower heads of a plant whose fruit is a `bloom`. */
export interface BloomSettings {
  form: BloomForm;
  /** Every petal tone comes from this colour. */
  color: number;
  /** Petals of one head (rows of florets for `spike`). */
  petals: number;
  /** Width of an open head in px; its height follows from the form. */
  size: number;
  /** Disc, throat or base blotch; absent = a dark tone of the petals. */
  center?: number;
  /** Other head colours: each bloom of a plant picks one of these or `color` at random (seeded by tile and slot). */
  variantColors?: number[];
}

/** A plant that grows on a support: the parts every climber has are present. */
export type ClimbingVisualDefinition = TreeVisualDefinition & Required<Pick<TreeVisualDefinition, 'support' | 'vine'>> & { leaf: ClimbingLeaf };

/** A plant grown for its flowers: each "fruit" is a bloom on its own stem. */
export type FlowerVisualDefinition = TreeVisualDefinition & Required<Pick<TreeVisualDefinition, 'bloom' | 'fruit'>>;

/** How many bloom colours a plant can take (its own plus `variantColors`); 1 for any plant without a choice. */
export function bloomColorCount(visual: TreeVisualDefinition | undefined): number {
  return visual && isFlowerVisual(visual) ? (visual.bloom.variantColors?.length ?? 0) + 1 : 1;
}

export function isFlowerVisual(visual: TreeVisualDefinition): visual is FlowerVisualDefinition {
  return visual.fruit?.shape === 'bloom' && visual.bloom !== undefined;
}

/** A root crop: its "fruit" is the root or tuber at the foot of its leaves. */
/** A free-standing herb whose leaves (`visual.leaf`, as on a climber) grow along soft stems from the ground. */
export function isStemsVisual(visual: TreeVisualDefinition): visual is TreeVisualDefinition & { leaf: ClimbingLeaf } {
  return visual.canopy.shape === 'stems' && visual.leaf !== undefined && 'lobes' in visual.leaf;
}

export function isRootVisual(visual: TreeVisualDefinition): boolean {
  return visual.fruit?.shape === 'root';
}

export function isClimbingVisual(visual: TreeVisualDefinition): visual is ClimbingVisualDefinition {
  return visual.support !== undefined && visual.vine !== undefined && visual.leaf !== undefined;
}

export interface TreeVisualDefinition {
  kind: 'tree';
  /** Texture key prefix; defaults to `tree_${cropId}`. */
  keyPrefix: string;
  /** Stage index → look, length === `stages.length`, last = `mature`. */
  stageStates: TreeStageState[];
  /** Mature trunk size; other states scale by their box ratio. */
  trunk: TreeSize & {
    color: number;
    style: TreeTrunkStyle;
    /** Woody trunk only. true: clean bark without the hollow and knot; absent = gnarled. */
    smooth?: boolean;
    /** Woody trunk only. true: an old, gnarled trunk that twists in an S with spiral bark furrows (olive); absent = straight. */
    twisted?: boolean;
    /** Woody trunk only. true: the trunk stands plumb, without the slight lean of a woody trunk (tamarind); absent = leaning. */
    straight?: boolean;
    /**
     * Woody trunk under a `round` or `oval` crown with `canopy.broadLeaves`. true: the trunk forks low and limbs branch out along it from near the foot,
     * up and out into the crown (guava); the crown texture then reaches down to the ground. Absent = limbs start at the crown.
     */
    lowBranches?: boolean;
  };
  canopy: {
    /** Overall bounding box of the tree per texture state. */
    sizeByState: Record<TreeTextureState, TreeSize>;
    baseColor: number;
    /** Per-tree tints applied to the canopy sprite (seeded by tile). */
    variantColors: number[];
    shape: TreeCanopyShape;
    /** Only used by `shape: 'fronds'` and `'blades'`. */
    fronds: FrondSettings;
    /** Extra canopy offset relative to the trunk top, in tile units. */
    offset: { x: number; y: number };
    /** Leafy boughs hang from the mature crown toward the base (drawn for a woody trunk under a round crown). */
    hangingBoughs: boolean;
    /** `round` and `oval` crowns only. true: an open crown of separate leaf clumps with gaps where the limbs show (olive); absent = dense. */
    sparse?: boolean;
    /** `round` and `oval` crowns only. true: the crown and its hanging boughs are made of long pointed leaves fanning out and drooping from each tuft (mango); absent = round leaf tufts. */
    longLeaves?: boolean;
    /**
     * `round` and `oval` crowns only. true: an open crown of twigs, each with opposite pairs of broad oval leaves showing their
     * midrib and side veins (guava), and a twig behind every group of fruit so no fruit hangs in a gap; absent = round leaf tufts.
     */
    broadLeaves?: boolean;
    /**
     * `round` and `oval` crowns only. true: the crown is a mass of feathery compound leaves, each a thin stalk lined with pairs
     * of tiny leaflets (tamarind); absent = round leaf tufts. Not with `longLeaves`.
     */
    pinnateLeaves?: boolean;
    /**
     * `round` and `oval` crowns only. true: every tuft of the crown and of its hanging boughs is a long thin twig lined
     * with small oval leaves, and long limbs show between them (apple); absent = round leaf tufts. Not with `longLeaves`
     * or `pinnateLeaves`.
     */
    twigLeaves?: boolean;
    /**
     * `round` and `oval` crowns with dense or twig leaves, 0..1. Above 0 the crown is a teardrop: pointed at the top and
     * widest low down, more so the higher it is (pear); absent = a dome that only narrows a little toward its top.
     */
    taper?: number;
  };
  fruit?: {
    fruitId: string;
    shape: FruitShape;
    maxVisible: number;
    /** Multiplier on the renderer's fruit size per ripeness (1 = default). */
    scale: number;
    /** How much a leaning fruit (slot `tilt`, `bunch` and `panicle` shapes) bows away from the trunk, as a fraction of its length (0..0.5). */
    bend: number;
    /** Empty → the renderer's default slot set. */
    slots: FruitSlot[];
    ripeness: Record<Ripeness, number>;
    /** Climbing plants only, all optional: stalk length in px, skin, what carries a heavy fruit, wavy wings on a `pod`, `pod` length over the usual one. */
    stalk?: number;
    pattern?: FruitPattern;
    sling?: FruitSling;
    winged?: boolean;
    length?: number;
  };
  seasonal?: Partial<Record<Season, SeasonVisual>>;
  /** true: the plot stands under rippling water while the crop lives (paddy rice); absent = dry bed. */
  flooded?: boolean;
  /** Climbing plants (`trunk.style: 'vine'`): `support`, `vine` and `leaf` come together, the flower is optional. */
  support?: ClimbingSupport;
  vine?: ClimbingVine;
  /** Leaves of a climber, or of a `basal_leaves` canopy. */
  leaf?: ClimbingLeaf | BasalLeaf;
  flower?: ClimbingFlower;
  /** Flower plants (`fruit.shape: 'bloom'`) only. */
  bloom?: BloomSettings;
  /** Root crops (`fruit.shape: 'root'`) only; always present on them. */
  root?: RootSettings;
  /** Climbing plants only. true: the leaves of a mature plant turn yellow, orange and red in autumn (seasonal visuals); absent = evergreen. */
  autumnColor?: boolean;
}

type RawColor = number | string;

/** Loose shape as read from JSON (literals widen to `string`); `CropRegistry` validates it into `TreeVisualDefinition`. */
export interface RawTreeVisualDefinition {
  kind: string;
  keyPrefix?: string;
  stageStates: string[];
  trunk: { width: number; height: number; color: RawColor; style?: string; smooth?: boolean; twisted?: boolean; straight?: boolean; lowBranches?: boolean };
  canopy: {
    sizeByState: Record<string, TreeSize>;
    baseColor: RawColor;
    variantColors?: RawColor[];
    shape?: string;
    fronds?: { count?: number; droop?: number; drape?: number; blade?: number; torn?: boolean; leaflets?: boolean; spread?: number };
    offset?: { x: number; y: number };
    hangingBoughs?: boolean;
    sparse?: boolean;
    longLeaves?: boolean;
    broadLeaves?: boolean;
    pinnateLeaves?: boolean;
    twigLeaves?: boolean;
    taper?: number;
  };
  fruit?: {
    fruitId: string;
    shape?: string;
    maxVisible?: number;
    scale?: number;
    bend?: number;
    slots?: FruitSlot[];
    /** May be left out for a `bloom`: every level then takes `bloom.color`. */
    ripeness?: Record<string, RawColor>;
    /** Fruit of a climbing plant always hangs: `down` is the only value. */
    hang?: string;
    stalk?: number;
    pattern?: string;
    sling?: string;
    winged?: boolean;
    length?: number;
  };
  seasonal?: Record<string, { tint?: RawColor; leafColor?: RawColor; blossom?: boolean; bare?: boolean }>;
  flooded?: boolean;
  support?: {
    kind?: string;
    height?: number;
    width?: number;
    material?: string;
    color?: RawColor;
    crossbars?: number;
    ties?: number;
    net?: boolean;
    ring?: { radius?: number; color?: RawColor };
  };
  vine?: {
    coils?: number;
    coilDirection?: string;
    thickness?: number;
    tendrils?: number;
    tendrilColor?: RawColor;
    woody?: boolean;
    climb?: Record<string, number>;
  };
  leaf?: {
    shape?: string;
    size?: number;
    /** One number for a climber, one per growth stage for `basal_leaves`. */
    count?: number | Record<string, number>;
    lobes?: number;
    serrated?: boolean;
    veins?: boolean;
    color?: RawColor;
    frontRatio?: number;
    /** `basal_leaves` only. */
    spread?: number;
  };
  flower?: { shape?: string; color?: RawColor; size?: number };
  bloom?: { form?: string; color?: RawColor; petals?: number; size?: number; center?: RawColor; variantColors?: RawColor[] };
  root?: { form?: string };
  autumnColor?: boolean;
}
