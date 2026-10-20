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

/** Width × height in tile fractions (1 = one tile edge); pixels are derived from `RenderConfig.tileSize`. */
export interface TreeSize {
  width: number;
  height: number;
}

export interface FruitSlot {
  /** Offset from the canopy centre in tile units (-1..1). */
  x: number;
  y: number;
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
  trunk: TreeSize & { color: number };
  canopy: {
    /** Overall bounding box of the tree per texture state. */
    sizeByState: Record<TreeTextureState, TreeSize>;
    baseColor: number;
    /** Per-tree tints applied to the canopy sprite (seeded by tile). */
    variantColors: number[];
    shape: 'round' | 'oval';
    /** Extra canopy offset relative to the trunk top, in tile units. */
    offset: { x: number; y: number };
  };
  fruit?: {
    fruitId: string;
    maxVisible: number;
    /** Empty → the renderer's default slot set. */
    slots: FruitSlot[];
    ripeness: Record<Ripeness, number>;
  };
  seasonal?: Partial<Record<Season, SeasonVisual>>;
}

type RawColor = number | string;

/** Loose shape as read from JSON (literals widen to `string`); `CropRegistry` validates it into `TreeVisualDefinition`. */
export interface RawTreeVisualDefinition {
  kind: string;
  keyPrefix?: string;
  stageStates: string[];
  trunk: { width: number; height: number; color: RawColor };
  canopy: {
    sizeByState: Record<string, TreeSize>;
    baseColor: RawColor;
    variantColors?: RawColor[];
    shape?: string;
    offset?: { x: number; y: number };
  };
  fruit?: {
    fruitId: string;
    maxVisible?: number;
    slots?: FruitSlot[];
    ripeness: Record<string, RawColor>;
  };
  seasonal?: Record<string, { tint?: RawColor; blossom?: boolean; bare?: boolean }>;
}
