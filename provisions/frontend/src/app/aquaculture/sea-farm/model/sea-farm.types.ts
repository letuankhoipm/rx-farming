import { LocalText, SalinityConfig } from '../../model/aquaculture.types';

export type SeafoodCategory = 'fish' | 'crustacean' | 'cephalopod' | 'shellfish';

/** How the animals move in the Underwater View. */
export type SeafoodMotion = 'school' | 'walk' | 'swim' | 'jet' | 'sessile' | 'crawl';

/** Which painter draws the species. */
export type SeafoodPainter = 'shrimp' | 'crab' | 'fish' | 'squid' | 'shell';

/** Shell of a `shell` painter. */
export type ShellShape = 'clam' | 'oyster' | 'spiral';

/** Patterns on the body: `banded` stripes the segments in the accent colour (tiger shrimp), `spotted` dots the shell. */
export type SeafoodMarkings = 'plain' | 'banded' | 'spotted';

/** Build of a `crab` painter: `mud` is bulky with heavy claws, `swimmer` has long side spines, slim claws and paddles. */
export type CrabForm = 'mud' | 'swimmer';

/** What one animal is doing; every painter draws a frame set for each. */
export type SeafoodAnimation = 'idle' | 'moving' | 'eating' | 'molting' | 'sick';

export const SEAFOOD_ANIMATIONS: readonly SeafoodAnimation[] = ['idle', 'moving', 'eating', 'molting', 'sick'];

export interface SeafoodStage {
  id: string;
  name: LocalText;
  /** Growth (0..1) at which the stage begins; the first stage begins at 0. */
  at: number;
  /** Drawn size, 1 for a grown animal. */
  size: number;
}

export interface SeafoodMolt {
  /** Molts between stocking and harvest, spread evenly over the growth. */
  count: number;
  /** How long the shell stays soft after a molt. */
  softShellMinutes: number;
  /** Disease risk is multiplied by this while the shell is soft, unless the tile has a shelter. */
  softRisk: number;
}

export interface SeafoodVisual {
  painter: SeafoodPainter;
  motion: SeafoodMotion;
  /** Body colour (`#rrggbb`). */
  color: string;
  /** Second colour: tail fan, claw tips, fins, shell rings. */
  accent: string;
  /** For the `shell` painter. */
  shell?: ShellShape;
  /** For the `shrimp` and `crab` painters; `plain` if left out. */
  markings?: SeafoodMarkings;
  /** For the `crab` painter; `mud` if left out. */
  crab?: CrabForm;
  /** Size it is drawn at in the Underwater View, against the other species of its painter; 1 if left out. */
  drawnSize?: number;
}

/** One entry of `seafood.json` before its prototype is merged in: everything may come from the prototype. */
export interface SeafoodDataEntry {
  id?: string;
  prototype?: string;
  [key: string]: unknown;
}

/** A species as `seafood.json` and its prototype give it, times in minutes. */
export interface RawSeafoodSpecies {
  id: string;
  name: LocalText;
  category: SeafoodCategory;
  /** Model class (`SeafoodFactory`); defaults to the category's. */
  model?: string;
  /** Coins per juvenile. */
  seedCost: number;
  /** Juveniles in one purchase. */
  packSize: number;
  /** Coins one unit of produce sells for, standard grade, fresh. */
  sellPrice: number;
  unlockLevel: number;
  stages: SeafoodStage[];
  growthMinutes: number;
  /** Supply id of its feed; null for filter feeders. */
  feedType: string | null;
  feedIntervalMinutes: number | null;
  /** Units of feed per animal per feeding. */
  feedPerHead: number;
  idealSalinity: [number, number];
  idealTemperature: [number, number];
  /** Animals one tile holds before it is crowded. */
  maxDensity: number;
  /** Health of a batch when stocked, 0..100. */
  health: number;
  /** How fast it gets hungry: 1 is hungry right at the feeding interval. */
  hungerRate: number;
  /** 0..1: share of the disease risk it shrugs off. */
  diseaseResistance: number;
  /** Units of produce per animal harvested. */
  yield: number;
  xp: number;
  /** Crustaceans: weight on low oxygen, 0..1. */
  oxygenSensitivity?: number;
  /** Crustaceans: hardness of a grown shell, 0..100. */
  shellHardness?: number;
  molt?: SeafoodMolt;
  /** Numbers only one model reads (crab aggression, shrimp crowding risk...). */
  behavior?: Record<string, number>;
  visual: SeafoodVisual;
}

/** A species ready for the game: times in ms. */
export interface SeafoodSpecies extends RawSeafoodSpecies {
  model: string;
  growthMs: number;
  feedIntervalMs: number | null;
}

export type SupplyKind = 'feed' | 'medicine' | 'equipment';

/** What an installed equipment does to its tile. */
export type GearEffect = 'shelter' | 'aerator';

export interface SupplyConfig {
  /** `feed:<id>`, `med:<id>` or `gear:<id>`: the inventory key. */
  id: string;
  kind: SupplyKind;
  name: LocalText;
  /** Coins for one pack. */
  price: number;
  /** Units in one pack. */
  pack: number;
  color: string;
  /** Medicine: health given back with the cure. */
  heal?: number;
  /** Equipment. */
  effect?: GearEffect;
}

export interface TankLevel {
  /** Units of live produce it holds. */
  capacity: number;
  /** Coins to upgrade to this level; 0 for the first. */
  cost: number;
  /** Freshness lost per minute, 0..100. */
  freshnessLoss: number;
}

export interface GradeConfig {
  name: LocalText;
  /** Multiplies the sell price. */
  price: number;
}

/** Rates per minute; see `sea-farm-sim.ts`. */
export interface SeaTuning {
  oxygenRecover: number;
  aeratorBonus: number;
  oxygenPerLoad: number;
  foulBase: number;
  foulPerLoad: number;
  emptyRecover: number;
  feedDirt: number;
  /** Hunger at which a batch stops growing. */
  hungryAt: number;
  /** Least hunger that takes food. */
  feedFrom: number;
  /** Water score taken off per unit of salinity / temperature outside the ideal band. */
  salinityPenalty: number;
  temperaturePenalty: number;
  maxPenalty: number;
  /** Oxygen below which sensitive animals lose health. */
  oxygenLow: number;
  sickBelow: number;
  sickPerMinute: number;
  healthRecover: number;
  starveDamage: number;
  sickDamage: number;
  poorWaterDamage: number;
  oxygenDamage: number;
  /** Below this health animals start to die. */
  dieBelow: number;
  /** Share of the batch dying per minute at health 0. */
  diePerMinute: number;
  /** Minutes over which the quality (the base of the grades) follows the conditions. */
  qualityMinutes: number;
  /** Stocking may go this far over `maxDensity`. */
  overstock: number;
  /** Coins to clean a tile. */
  cleanCost: number;
}

export interface SeaGridConfig {
  cols: number;
  rows: number;
  /** Tiles built from the start, as `[x, y]`. */
  starter: [number, number][];
  /** Coins for the first tile bought; each further one costs `buildStep` more. */
  buildCost: number;
  buildStep: number;
}

/** Weather of the Sea bay: a calm clear sea, light rain with some thunder, or a storm. It changes the look only. */
export type SeaWeather = 'clear' | 'rain' | 'storm';

export const SEA_WEATHERS: readonly SeaWeather[] = ['clear', 'rain', 'storm'];

export interface SeaWeatherConfig {
  /** The weather of a new game. */
  start: SeaWeather;
  /** How long a spell of each weather lasts, in minutes: picked in `[min, max]`. */
  spellMinutes: Record<SeaWeather, { min: number; max: number }>;
  /** Weights of the weather that follows each weather (a spell may be followed by the same weather). */
  follows: Record<SeaWeather, Record<SeaWeather, number>>;
}

export interface SeaFarmConfig {
  grid: SeaGridConfig;
  weather: SeaWeatherConfig;
  /** Salinity of the bay in ‰, fixed (no tide): the best for every species, inside each one's `idealSalinity`. */
  salinity: number;
  /** A slow swing around `base`; `good` is not used: each species has its own band. */
  temperature: SalinityConfig;
  supplies: SupplyConfig[];
  tank: TankLevel[];
  grades: Record<string, GradeConfig>;
  /** What a new game finds in the inventory. */
  starterInventory: Record<string, number>;
  tuning: SeaTuning;
}

/** One batch of animals on a tile, as saved. */
export interface SeaBatch {
  speciesId: string;
  /** Animals alive. */
  count: number;
  stocked: number;
  /** 0..1; 1 is ready. */
  growth: number;
  /** 0..100. */
  health: number;
  /** 0 just fed .. 100 starving. */
  hunger: number;
  sick: boolean;
  stockedAt: number;
  /** Time of the last feeding (stocking counts). */
  fedAt: number;
  molts: number;
  /** The shell is soft until then (crustaceans). */
  softUntil: number;
  /** Numbers the model keeps: `quality` for every species, `clawless` and `meat` for crabs... */
  traits: Record<string, number>;
}

export interface SeaTile {
  built: boolean;
  batch: SeaBatch | null;
  /** 0..100. */
  cleanliness: number;
  /** 0..100. */
  oxygen: number;
  /** Supply ids of the equipment installed. */
  equipment: string[];
}

/** Live produce in the holding tank. */
export interface TankLot {
  id: number;
  speciesId: string;
  count: number;
  grade: string;
  harvestedAt: number;
  /** 0..100; at 0 the lot is lost. */
  freshness: number;
}

export interface HoldingTank {
  /** Index in `SeaFarmConfig.tank`. */
  level: number;
  lots: TankLot[];
  nextLotId: number;
}

/** The weather of the bay, as saved: the spell now, the forecast and when it comes. */
export interface SeaWeatherState {
  current: SeaWeather;
  /** The forecast: the weather that comes at `changesAt`. */
  next: SeaWeather;
  /** Time the current spell ends. */
  changesAt: number;
  /** Spells so far, so each is rolled apart. */
  count: number;
  /** Dev tools: a weather held whatever the forecast says; null lets the weather run. */
  forced: SeaWeather | null;
}

/** Everything of the sea farm that is saved; plain JSON. */
export interface SeaFarmState {
  version: 1;
  seed: number;
  /** Time of the last tick processed; a multiple of `TICK_MS`. */
  updatedAt: number;
  /** Row-major, `cols × rows`. */
  tiles: SeaTile[];
  inventory: Record<string, number>;
  tank: HoldingTank;
  weather: SeaWeatherState;
}

/** Water of one tile at one time. */
export interface SeaWater {
  salinity: number;
  temperature: number;
  oxygen: number;
  cleanliness: number;
}

export type SeaEvent =
  | { type: 'ready'; tile: number; speciesId: string }
  | { type: 'hungry'; tile: number; speciesId: string }
  | { type: 'fellSick'; tile: number; speciesId: string }
  | { type: 'molted'; tile: number; speciesId: string }
  | { type: 'died'; tile: number; speciesId: string; count: number }
  | { type: 'batchLost'; tile: number; speciesId: string }
  | { type: 'fight'; tile: number; speciesId: string; killed: boolean }
  | { type: 'spoiled'; lotId: number; speciesId: string };

export type SeaTileStatus = 'locked' | 'empty' | 'growing' | 'molting' | 'hungry' | 'sick' | 'ready';

export type SeaErrorCode =
  | 'unknownTile'
  | 'unknownSpecies'
  | 'unknownSupply'
  | 'notBuilt'
  | 'alreadyBuilt'
  | 'occupied'
  | 'empty'
  | 'level'
  | 'coins'
  | 'quantity'
  | 'noJuveniles'
  | 'noFeed'
  | 'noMedicine'
  | 'noGear'
  | 'notHungry'
  | 'noFeeding'
  | 'notReady'
  | 'notSick'
  | 'notNeeded'
  | 'installed'
  | 'tankFull'
  | 'maxLevel'
  | 'nothing';

export interface SeaError {
  code: SeaErrorCode;
  /** Coins still missing, level needed, units missing or tank room missing. */
  need?: number;
}

export interface SeaSuccess {
  ok: true;
  state: SeaFarmState;
  cost: number;
  earned: number;
  xp: number;
}

export type SeaResult = SeaSuccess | { ok: false; error: SeaError };
