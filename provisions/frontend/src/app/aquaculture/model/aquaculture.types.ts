/** A name in each language of the game. */
export interface LocalText {
  en: string;
  vi: string;
}

/** `land` is the garden (no plots here); the water of the others decides how they are kept. */
export type RegionKind = 'land' | 'freshwater' | 'sea';

/** How a region is maintained: a pond is aerated as a whole, a sea cage is cleaned one by one. */
export type MaintenanceKind = 'aerate' | 'clean';

export type PlotKind = 'enclosure' | 'cage' | 'rack' | 'line';

/** What the plot shows: swimming fish, shrimp, shells on a rack, strands of seaweed. */
export type SpeciesLook = 'fish' | 'shrimp' | 'oyster' | 'seaweed' | 'pearl';

export interface SpeciesConfig {
  id: string;
  name: LocalText;
  look: SpeciesLook;
  /** Main colour of the drawing. */
  color: string;
  /** Coins to stock one plot: the price of one seed stock in the Aqua Store. */
  seedCost: number;
  /** Time to grow from stocking to ready, at full speed. */
  growthMs: number;
  /** Coins per feeding; 0 with `feedLastsMs` null for filter feeders. */
  feedCost: number;
  /** How long one feeding lasts; null: never needs feeding. */
  feedLastsMs: number | null;
  /** Units of produce a ready plot gives. */
  yield: number;
  /** Coins one unit sells for. */
  price: number;
  /** XP a ready harvest gives. */
  xp: number;
  /** Weight on the water: fish and shrimp above 0, filter feeders below 0 (they clean it). */
  load: number;
}

export interface PlotConfig {
  id: string;
  kind: PlotKind;
  /** Species that can be stocked here, by id. */
  species: string[];
  /** Coins to build the plot; 0: built from the start. */
  buildCost: number;
}

/** Salinity of a sea region: a slow tide around `base`. Growth is full speed inside `good`. */
export interface SalinityConfig {
  base: number;
  amplitude: number;
  periodMs: number;
  good: [number, number];
}

export interface StormConfig {
  /** How long before a storm the player is told of it. */
  warnMs: number;
  durationMs: number;
  /** Time between the end of a storm and the start of the next: picked in `[min, max]`. */
  intervalMs: [number, number];
  /** Chance that a stocked plot without reinforcement is lost. */
  lossRate: number;
  reinforceCost: number;
  /** Least growth (0..1) that can be harvested early, during a warning. */
  earlyHarvestMin: number;
}

export interface RegionConfig {
  id: string;
  kind: RegionKind;
  name: LocalText;
  /** What lives there, for the map. */
  content: LocalText;
  /** Level and coins to open it; null: open from the start. */
  unlock: { level: number; cost: number } | null;
  /** Load the water takes before it is overcrowded. */
  capacity: number;
  /** Coins one maintenance (aerate or clean) costs. */
  maintenanceCost: number;
  salinity?: SalinityConfig;
  storm?: StormConfig;
  plots: PlotConfig[];
}

/** Rates per minute of the water; see `water.ts`. */
export interface WaterTuning {
  pondOxygenRecover: number;
  pondOxygenPerLoad: number;
  pondCleanRecover: number;
  pondCleanPerLoad: number;
  crowdRate: number;
  feedDirt: number;
  aerateClean: number;
  seaFoulBase: number;
  seaFoulPerLoad: number;
  seaFilterClean: number;
  seaEmptyRecover: number;
  /** Score below which a growing plot may fall sick. */
  sickBelow: number;
  /** Chance per minute of falling sick at a score of 0; less as the score nears `sickBelow`. */
  sickPerMinute: number;
  /** Score taken off a sea plot while the salinity is outside its band. */
  salinityPenalty: number;
}

export interface AquaConfig {
  regions: RegionConfig[];
  species: SpeciesConfig[];
  water: WaterTuning;
}

/** One plot, as saved. */
export interface PlotState {
  built: boolean;
  speciesId: string | null;
  /** 0..1; 1 is ready. */
  growth: number;
  /** Time the last feeding runs out. */
  fedUntil: number;
  sick: boolean;
  /** 0..100, used by sea plots (fouling). */
  cleanliness: number;
  /** Safe from the next storm. */
  reinforced: boolean;
}

/** The water of a pond (sea regions keep only `cleanliness` per plot). */
export interface WaterState {
  oxygen: number;
  cleanliness: number;
}

export interface StormState {
  /** Time the next storm starts (or the current one started). */
  nextAt: number;
  /** Time the current storm ends; null between storms. */
  endsAt: number | null;
  /** Storms so far, so each is rolled apart. */
  count: number;
}

/** Everything about aquaculture and the world map that is saved; plain JSON. */
export interface AquaState {
  version: 1;
  seed: number;
  /** Time of the last tick processed; always a multiple of `TICK_MS`. */
  updatedAt: number;
  /** Regions bought, by id. */
  unlocked: string[];
  plots: Record<string, PlotState>;
  water: Record<string, WaterState>;
  /** Produce waiting to be sold, by species id. */
  catch: Record<string, number>;
  /** Seed stock bought in the Aqua Store, by species id: one stocks one plot. */
  juveniles: Record<string, number>;
  storms: Record<string, StormState>;
}

export type AquaEvent =
  | { type: 'ready'; regionId: string; plotId: string; speciesId: string }
  | { type: 'fellSick'; regionId: string; plotId: string; speciesId: string }
  | { type: 'stormStarted'; regionId: string }
  | { type: 'stormEnded'; regionId: string }
  | { type: 'batchLost'; regionId: string; plotId: string; speciesId: string };

export type PlotStatus = 'locked' | 'empty' | 'growing' | 'hungry' | 'sick' | 'ready';

export type AquaErrorCode =
  | 'unknownRegion'
  | 'unknownPlot'
  | 'unknownSpecies'
  | 'locked'
  | 'notBuilt'
  | 'alreadyBuilt'
  | 'occupied'
  | 'empty'
  | 'speciesNotAllowed'
  | 'coins'
  | 'level'
  | 'noFeed'
  | 'notHungry'
  | 'notReady'
  | 'storm'
  | 'noStorm'
  | 'reinforced'
  | 'notNeeded'
  | 'alreadyUnlocked'
  | 'quantity'
  | 'nothing';

export interface AquaError {
  code: AquaErrorCode;
  /** Coins still missing, for `coins`; level needed, for `level`. */
  need?: number;
}

/** What a player action did: the new state, and what the store pays out or takes in. */
export interface AquaSuccess {
  ok: true;
  state: AquaState;
  cost: number;
  earned: number;
  xp: number;
  /** Produce harvested, by species id. */
  gained: Record<string, number>;
}

export type AquaResult = AquaSuccess | { ok: false; error: AquaError };
