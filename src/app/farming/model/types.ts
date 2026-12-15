import { RawTreeVisualDefinition, TreeVisualDefinition } from './tree-visual';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** Calendar order of the seasons. */
export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

export interface CropStageDefinition {
  /** "seed" | "sprout" | "growing" | "mature" (free-form allowed). */
  name: string;
  /** Watered days needed in THIS stage before advancing; last stage = 0. */
  daysRequired: number;
  /** Presentation reference only. */
  spriteKey: string;
}

export interface CropDefinition {
  id: string;
  displayName: string;
  seedItemId: string;
  harvestItemId: string;
  seasons: Season[];
  /** Ordered, length >= 2, last stage = mature. */
  stages: CropStageDefinition[];
  yield: { min: number; max: number };
  xpOnHarvest: number;
  requiredFarmingLevel: number;
  regrow?: { daysToRegrow: number; maxHarvests?: number };
  /** Consecutive unwatered days before withering. */
  maxWitherDays: number;
  /** Presentation descriptor; absent → rendered as a normal crop. */
  visual?: TreeVisualDefinition;
}

/** Crop definition as read from a data file; optional fields get defaults in `CropRegistry`. */
export interface RawCropDefinition extends Omit<CropDefinition, 'seasons' | 'requiredFarmingLevel' | 'maxWitherDays' | 'visual'> {
  seasons: string[];
  requiredFarmingLevel?: number;
  maxWitherDays?: number;
  visual?: RawTreeVisualDefinition;
}

export type DeepPartial<T> = T extends readonly (infer U)[]
  ? DeepPartial<U>[]
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

/**
 * A crop as authored in data. Any field a named `prototype` (see `data/crop-prototypes.json`) already provides may be
 * omitted; `CropRegistry` resolves it into a full `RawCropDefinition`.
 */
export type CropDataEntry = DeepPartial<RawCropDefinition> & { prototype?: string };

export type Weather = 'sunny' | 'cloudy' | 'rainy' | 'stormy' | 'snowy';

export interface TimeOfDay {
  /** 0–23. */
  hour: number;
  /** 0–59. */
  minute: number;
  isNight: boolean;
}

export type TileState = 'untilled' | 'tilled' | 'planted';

export interface CropInstance {
  cropId: string;
  stageIndex: number;
  /** Watered days accumulated in the current stage. */
  daysInStage: number;
  consecutiveDryDays: number;
  withered: boolean;
  /** Absolute game day, for debugging/stats. */
  plantedOnDay: number;
  harvestsDone: number;
  /** Replaces the current stage's `daysRequired` (set when a regrowing crop resets, RXF-001 Q3). */
  requiredDaysOverride?: number;
  /** Unix timestamp (ms) when the crop was planted, for real-time growth. */
  plantedAtRealTime?: number;
  /** Cumulative real-time growth progress in [0, 1) within the current stage (0 = just entered, 1 = ready to advance). */
  stageProgress?: number;
}

export interface Plot {
  x: number;
  y: number;
  state: TileState;
  /** Reset to false at day rollover. */
  watered: boolean;
  /** Non-null iff state === "planted". */
  crop: CropInstance | null;
}

export type FailureReason =
  | 'OUT_OF_BOUNDS'
  | 'TILE_NOT_TILLABLE'
  | 'TILE_NOT_TILLED'
  | 'TILE_OCCUPIED'
  | 'NO_CROP'
  | 'NOT_MATURE'
  | 'WRONG_SEASON'
  | 'LEVEL_TOO_LOW'
  | 'NO_SEED_IN_INVENTORY'
  | 'INVENTORY_FULL'
  | 'INSUFFICIENT_ENERGY'
  | 'UNKNOWN_CROP';

export type ActionResult<T = void> = { ok: true; value: T } | { ok: false; reason: FailureReason };

export function ok<T>(value: T): ActionResult<T>;
export function ok(): ActionResult<void>;
export function ok<T>(value?: T): ActionResult<T | undefined> {
  return { ok: true, value };
}

export function fail(reason: FailureReason): { ok: false; reason: FailureReason } {
  return { ok: false, reason };
}

/** Extension hook (§12): decides whether a plot counts as watered for growth purposes. */
export type GrowthModifier = (watered: boolean, plot: Plot, crop: CropInstance, definition: CropDefinition) => boolean;

/** Extension hook (§12): adjusts the rolled harvest quantity. */
export type YieldModifier = (quantity: number, crop: CropInstance, definition: CropDefinition) => number;
