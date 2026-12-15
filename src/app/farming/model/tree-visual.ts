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

/** `woody`: bark-textured trunk with a root flare; `stem`: smooth, ringed pseudo-stem (banana, papaya); `vine`: thin climbing stalk twisting round a stake (tomato); `cane`: clump of jointed canes (sugarcane, bamboo). */
export type TreeTrunkStyle = 'woody' | 'stem' | 'vine' | 'cane';
/** `round`/`oval`: blobby leaf mass; `fronds`: long arching leaves from the stem top (banana, palms); `blades`: tuft of narrow pointed leaves from the ground (rice, grasses); `bush`: low dome of many small leaves (tomato, berries). */
export type TreeCanopyShape = 'round' | 'oval' | 'fronds' | 'bush' | 'blades';
/** `round`: apple-like; `crescent`: curved finger fruit such as a banana; `coconut`: wide nut in a fibrous husk; `panicle`: ear of grain or plume; `stalk`: a whole grain stalk (rice), bending out of the root with its ear on top. */
export type FruitShape = 'round' | 'crescent' | 'pear' | 'bunch' | 'coconut' | 'panicle' | 'stalk';

export const TREE_TRUNK_STYLES: readonly TreeTrunkStyle[] = ['woody', 'stem', 'vine', 'cane'];
export const TREE_CANOPY_SHAPES: readonly TreeCanopyShape[] = ['round', 'oval', 'fronds', 'bush', 'blades'];
export const FRUIT_SHAPES: readonly FruitShape[] = ['round', 'crescent', 'pear', 'bunch', 'coconut', 'panicle', 'stalk'];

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
  blossom?: boolean;
  bare?: boolean;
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
  };
  seasonal?: Partial<Record<Season, SeasonVisual>>;
  /** true: the plot stands under rippling water while the crop lives (paddy rice); absent = dry bed. */
  flooded?: boolean;
}

type RawColor = number | string;

/** Loose shape as read from JSON (literals widen to `string`); `CropRegistry` validates it into `TreeVisualDefinition`. */
export interface RawTreeVisualDefinition {
  kind: string;
  keyPrefix?: string;
  stageStates: string[];
  trunk: { width: number; height: number; color: RawColor; style?: string; smooth?: boolean };
  canopy: {
    sizeByState: Record<string, TreeSize>;
    baseColor: RawColor;
    variantColors?: RawColor[];
    shape?: string;
    fronds?: { count?: number; droop?: number; drape?: number; blade?: number; torn?: boolean; leaflets?: boolean };
    offset?: { x: number; y: number };
    hangingBoughs?: boolean;
  };
  fruit?: {
    fruitId: string;
    shape?: string;
    maxVisible?: number;
    scale?: number;
    bend?: number;
    slots?: FruitSlot[];
    ripeness: Record<string, RawColor>;
  };
  seasonal?: Record<string, { tint?: RawColor; blossom?: boolean; bare?: boolean }>;
  flooded?: boolean;
}
