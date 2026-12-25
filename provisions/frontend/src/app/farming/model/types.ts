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
  /** Seasons it can be planted in and survives; it dies when any other one begins. */
  seasons: Season[];
  /** Those of `seasons` in which it grows at full speed; all of them when left out. */
  preferredSeasons?: Season[];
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
  /** Fruit clusters set on ripening (e.g. banana bunches); when present, harvest yields `fruitCount * perFruit` instead of `yield`. */
  fruitSet?: FruitSetDefinition;
  /** Share (0..1) of this crop that a storm kills; `StormConfig.deathRate` when left out. */
  stormDeathRate?: { min: number; max: number };
  /**
   * A decoration: planted already grown, on any ground the grid lets it stand on (`PlotGrid.isPlaceable`), grass too;
   * it never withers, gets no pests, is not hit by storms, bears nothing and can be moved (`PlantingService.moveCrop`).
   */
  ornamental?: boolean;
}

/**
 * How many fruit clusters a crop sets when it reaches its last stage: a roll in [min, max], shifted by the season and
 * the weather at that moment, then clamped back into [min, max].
 */
export interface FruitSetDefinition {
  min: number;
  max: number;
  /** Harvested units per cluster. */
  perFruit: number;
  /** Clusters added (or removed, when negative) in a season; a missing season adds 0. */
  season?: Partial<Record<Season, number>>;
  /** Clusters added (or removed, when negative) in a weather; a missing weather adds 0. */
  weather?: Partial<Record<Weather, number>>;
}

/** Crop definition as read from a data file; optional fields get defaults in `CropRegistry`. */
export interface RawCropDefinition extends Omit<CropDefinition, 'seasons' | 'preferredSeasons' | 'requiredFarmingLevel' | 'maxWitherDays' | 'visual'> {
  seasons: string[];
  preferredSeasons?: string[];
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

export const WEATHERS: readonly Weather[] = ['sunny', 'cloudy', 'rainy', 'stormy', 'snowy'];

export interface StormState {
  /** Absolute game day. */
  startedOnDay: number;
  /** Days until it is over, today included (>= 1). */
  daysLeft: number;
  /** Crops the storm has yet to kill, in the order they die; absent once none is left. */
  doomed?: DoomedCrop[];
  /** Real time until the next of them dies. */
  msToNextDeath?: number;
}

/** A crop picked by the storm when it started; it dies only if that same crop still stands there. */
export interface DoomedCrop {
  x: number;
  y: number;
  cropId: string;
  plantedOnDay: number;
}

/** What a save keeps of the weather; `storm` is set exactly while the weather is stormy. */
export interface WeatherState {
  weather: Weather;
  storm: StormState | null;
  /** Tomorrow's weather, as the forecast shows it; rolled again when left out. */
  tomorrow?: Weather;
}

/** The date, as a save keeps it. */
export interface SeasonState {
  /** Absolute game day. */
  day: number;
  season: Season;
  /** 1-based. */
  dayInSeason: number;
}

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
  /** Watered days accumulated in the current stage; a fraction, because seasons speed growth up or slow it down. */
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
  /** Fruit clusters set when the crop reached its last stage (crops with `fruitSet` only); cleared on regrow. */
  fruitCount?: number;
  /** Which bloom colour this plant has: 0 = the species' own, i = `bloom.variantColors[i - 1]`; absent = the own colour. */
  colorIndex?: number;
  /** Days since pests settled on the crop; absent = none. */
  pestDays?: number;
  /** A fertilizer working on the crop; absent = none. One at a time. */
  fertilizer?: CropFertilizer;
  /** Under a net until the next storm is over: the storm cannot kill it. */
  covered?: boolean;
  /** An ornamental planted on grass: its plot goes back to `untilled` (not `tilled`) when it leaves. */
  onGrass?: boolean;
}

/** Whether a crop is a decoration (`CropDefinition.ornamental`); an unknown crop is not. */
export function isOrnamentalCrop(registry: { get(cropId: string): CropDefinition | undefined } | undefined, crop: Readonly<CropInstance> | null | undefined): boolean {
  return !!crop && registry?.get(crop.cropId)?.ornamental === true;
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

/** Whether the plot shows soil: tilled, or planted on tilled ground (an ornamental on grass keeps the grass). */
export function hasSoil(plot: Readonly<Plot> | null | undefined): boolean {
  return !!plot && (plot.state === 'tilled' || (plot.state === 'planted' && plot.crop?.onGrass !== true));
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
  | 'NO_ITEM_IN_INVENTORY'
  | 'INVENTORY_FULL'
  | 'INSUFFICIENT_ENERGY'
  | 'UNKNOWN_CROP'
  | 'STORM_ACTIVE'
  | 'NO_STORM_COMING'
  | 'NO_PESTS'
  | 'ALREADY_FERTILIZED'
  | 'NOT_FERTILIZABLE'
  | 'UNKNOWN_BLOCK'
  | 'BLOCK_ALREADY_UNLOCKED'
  | 'BLOCK_ALREADY_LOCKED'
  | 'BLOCK_NOT_EMPTY'
  | 'TILE_NOT_PLACEABLE'
  | 'NOT_MOVABLE'
  | 'NOT_HARVESTABLE';

/**
 * What a fertilizer does, from the data of the item (the shop catalogue): `growth` multiplies a day's growth by
 * `1 + rate`, `yield` multiplies the harvest by `1 + rate` (rounded). It works for `days` day ends after it is applied.
 */
export interface FertilizerEffect {
  kind: 'growth' | 'yield';
  /** 0.2 = +20%. */
  rate: number;
  days: number;
}

/** A fertilizer on a crop: its effect and the day ends it still works for. */
export interface CropFertilizer {
  itemId: string;
  kind: FertilizerEffect['kind'];
  rate: number;
  daysLeft: number;
}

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
