/** Text in both languages of the game. */
export interface LocalText {
  en: string;
  vi: string;
}

export type AnimalCategory = 'poultry' | 'cattle' | 'swine' | 'wool';

export const ANIMAL_CATEGORIES: readonly AnimalCategory[] = ['poultry', 'cattle', 'swine', 'wool'];

/** Which painter draws the species. */
export type AnimalPainter = 'bird' | 'cow' | 'pig' | 'sheep';

/** What one animal is doing; the painters draw frames for each. */
export type AnimalAnimation = 'idle' | 'walk' | 'eat' | 'sleep' | 'sick' | 'ready';

export const ANIMAL_ANIMATIONS: readonly AnimalAnimation[] = ['idle', 'walk', 'eat', 'sleep', 'sick', 'ready'];

export interface AnimalStage {
  id: string;
  name: LocalText;
  /** Growth (0..1) at which the stage begins; the first stage begins at 0. */
  at: number;
  /** Drawn size, 1 for a grown animal. */
  size: number;
}

/** What a species makes while adult. */
export interface AnimalProduct {
  /** Barn item id, `product:<id>`. */
  itemId: string;
  name: LocalText;
  /** Units made each time. */
  amount: number;
  /** Minutes between two at full speed. */
  minutes: number;
  /** Coins one unit sells for. */
  price: number;
  /** XP for each unit collected. */
  xp: number;
}

export interface AnimalVisual {
  painter: AnimalPainter;
  /** Body colour (`#rrggbb`). */
  color: string;
  /** Second colour: comb and wattle, spots, snout, face. */
  accent: string;
  /** Third colour: beak, hooves, horns; the painter's own if left out. */
  detail?: string;
  /** Size it is drawn at against the other species, 1 if left out. */
  drawnSize?: number;
}

/** One entry of `animals.json` before its prototype is merged in: everything may come from the prototype. */
export interface AnimalDataEntry {
  id?: string;
  prototype?: string;
  [key: string]: unknown;
}

/** A species as `animals.json` and its prototype give it, times in minutes. */
export interface RawAnimalSpecies {
  id: string;
  name: LocalText;
  category: AnimalCategory;
  /** Model class (`AnimalFactory`); defaults to the category's. */
  model?: string;
  /** Id of the pen type that houses it. */
  pen: string;
  /** Coins for one young animal. */
  cost: number;
  /** Coins a grown, healthy, happy animal sells for. */
  sellPrice: number;
  unlockLevel: number;
  stages: AnimalStage[];
  growthMinutes: number;
  /** Barn item id of its feed, `feed:<id>`. */
  feedType: string;
  feedIntervalMinutes: number;
  /** Units of feed one animal eats at a feeding. */
  feedPerHead: number;
  /** Health of a young animal when bought, 0..100. */
  health: number;
  /** How fast it gets hungry: 1 is hungry right at the feeding interval. */
  hungerRate: number;
  /** Cleanliness it takes off its pen per minute. */
  dirtRate: number;
  /** 0..1: share of the disease risk it shrugs off. */
  diseaseResistance: number;
  /** What it makes while adult; null for an animal sold for its meat. */
  product: AnimalProduct | null;
  /** XP for buying one, and again for selling it grown. */
  xp: number;
  /** Numbers only one model reads (swine weight gain, poultry laying bonus...). */
  behavior?: Record<string, number>;
  visual: AnimalVisual;
}

/** A species ready for the game: times in ms. */
export interface AnimalSpecies extends RawAnimalSpecies {
  model: string;
  growthMs: number;
  feedIntervalMs: number;
}

/** Ground drawn inside a pen. */
export type PenGround = 'straw' | 'mud' | 'grass' | 'water';

export interface PenLevel {
  /** Animals it houses. */
  capacity: number;
  /** Units of product it holds before production stops. */
  storage: number;
  /** Coins to upgrade to this level; 0 for the first. */
  cost: number;
}

/** One kind of pen, from `LivestockConfig.pens`. */
export interface PenType {
  id: string;
  name: LocalText;
  /** Tiles it covers. */
  cols: number;
  rows: number;
  buildCost: number;
  unlockLevel: number;
  levels: PenLevel[];
  ground: PenGround;
  /** Look of the shelter at its back: wall, roof and trim colours. */
  look: { wall: string; roof: string; trim: string };
}

export type SupplyKind = 'feed' | 'medicine';

export interface LivestockSupply {
  /** `feed:<id>` or `med:<id>`: the barn key. */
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
}

/** Feed made at the feed mill from one of several crops of the farm. */
export interface FeedRecipe {
  id: string;
  /** The feed it makes. */
  feedId: string;
  /** Units of feed one batch makes. */
  output: number;
  /** Crops it may be made of: farm inventory item id and the units one batch takes. */
  inputs: { itemId: string; count: number }[];
}

/** Rates per minute; see `animal.ts` and `livestock-sim.ts`. */
export interface LivestockTuning {
  /** Hunger at which an animal is hungry. */
  hungryAt: number;
  /** Least hunger that takes food. */
  feedFrom: number;
  /** Cleanliness below which a pen is dirty. */
  dirtyBelow: number;
  /** Speed of growth and production while hungry / dirty / unhappy, 1 is full speed. */
  hungrySpeed: number;
  dirtySpeed: number;
  unhappySpeed: number;
  /** Happiness below which an animal is unhappy. */
  unhappyBelow: number;
  /** Chance per minute of falling sick in a clean pen, and what hunger and dirt add. */
  sickBase: number;
  sickHungry: number;
  sickDirty: number;
  sickStorm: number;
  /** Health per minute. */
  starveDamage: number;
  sickDamage: number;
  stormDamage: number;
  healthRecover: number;
  /** Happiness per minute. */
  happyRecover: number;
  hungryUnhappy: number;
  dirtyUnhappy: number;
  sickUnhappy: number;
  stormUnhappy: number;
  /** Sheltered without a storm. */
  coopedUnhappy: number;
  /** Multiplies the dirt rate in rain, and the hunger rate in snow. */
  rainDirt: number;
  snowHunger: number;
  /** Coins to clean a pen. */
  cleanCost: number;
  /** A young animal sells for this share of its price, a grown one for all of it. */
  youngSellShare: number;
  /** How long an animal shows the eating animation after a feeding, in ms. */
  eatingMs: number;
}

export interface LivestockConfig {
  pens: PenType[];
  supplies: LivestockSupply[];
  recipes: FeedRecipe[];
  /** What a new game finds in the barn. */
  starterInventory: Record<string, number>;
  tuning: LivestockTuning;
}

/** One animal, as saved. */
export interface AnimalState {
  id: number;
  speciesId: string;
  /** 0..1; 1 is grown. */
  growth: number;
  /** 0..100. */
  health: number;
  /** 0 just fed .. 100 starving. */
  hunger: number;
  /** 0..100. */
  happiness: number;
  sick: boolean;
  boughtAt: number;
  /** Time of the last feeding (buying counts). */
  fedAt: number;
  /** 0..1 towards the next product; waits at 1 while the storage is full. */
  product: number;
  /** Numbers the model keeps: `weight` for swine... */
  traits: Record<string, number>;
}

/** One pen, as saved. */
export interface PenState {
  id: number;
  typeId: string;
  /** Top-left tile of its footprint on the farm map. */
  x: number;
  y: number;
  /** Index in its type's `levels`. */
  level: number;
  /** 0..100. */
  cleanliness: number;
  /** The animals are inside the shelter. */
  sheltered: boolean;
  animals: AnimalState[];
  /** Products waiting to be collected, by barn item id. */
  storage: Record<string, number>;
}

/** Everything of the livestock that is saved; plain JSON. */
export interface LivestockState {
  version: 1;
  seed: number;
  /** Time of the last tick processed; a multiple of `LIVESTOCK_TICK_MS`. */
  updatedAt: number;
  pens: PenState[];
  /** The barn: products, feed and medicine by item id. */
  inventory: Record<string, number>;
  nextPenId: number;
  nextAnimalId: number;
}

/** Farm weather as the animals feel it; null is calm (the time the game was closed). */
export type LivestockWeather = 'sunny' | 'cloudy' | 'rainy' | 'stormy' | 'snowy' | null;

/** What the map says about a tile, for building: the farm answers it (crop land, house, trees). */
export interface LandQuery {
  cols: number;
  rows: number;
  /** May a pen cover this tile (grass outside the crop land, not the house's lot, no tree)? */
  isFree(x: number, y: number): boolean;
}

export type LivestockEvent =
  | { type: 'grown'; penId: number; animalId: number; speciesId: string }
  | { type: 'hungry'; penId: number; animalId: number; speciesId: string }
  | { type: 'fellSick'; penId: number; animalId: number; speciesId: string }
  | { type: 'died'; penId: number; animalId: number; speciesId: string }
  | { type: 'storageFull'; penId: number }
  | { type: 'dirty'; penId: number };

/** What a pen shows on its sign, by priority of its icons. */
export type PenAlert = 'sick' | 'hungry' | 'dirty' | 'ready';

export type LivestockAction = 'buy' | 'feed' | 'clean' | 'treat' | 'collect';

export type LivestockErrorCode =
  | 'unknownPen'
  | 'unknownPenType'
  | 'unknownSpecies'
  | 'unknownAnimal'
  | 'unknownSupply'
  | 'unknownRecipe'
  | 'badPlace'
  | 'wrongPen'
  | 'full'
  | 'empty'
  | 'level'
  | 'coins'
  | 'quantity'
  | 'noFeed'
  | 'notHungry'
  | 'noMedicine'
  | 'notSick'
  | 'notDirty'
  | 'nothing'
  | 'notGrown'
  | 'maxLevel'
  | 'noCrop'
  | 'stock';

export interface LivestockError {
  code: LivestockErrorCode;
  /** Coins still missing, level needed, units missing. */
  need?: number;
}

export interface LivestockSuccess {
  ok: true;
  state: LivestockState;
  /** Coins to take from the player. */
  cost: number;
  /** Coins to give the player. */
  earned: number;
  xp: number;
  /** Crops to take from the farm inventory. */
  crops: Record<string, number>;
}

export type LivestockResult = LivestockSuccess | { ok: false; error: LivestockError };
