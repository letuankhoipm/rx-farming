import { Animal } from '../animals/animal';
import { AnimalFactory } from '../animals/animal-factory';
import {
  AnimalState,
  LandQuery,
  LivestockAction,
  LivestockConfig,
  LivestockError,
  LivestockResult,
  LivestockState,
  PenAlert,
  PenState,
  PenType,
} from '../model/livestock.types';
import { penLevelOf, penTypeOf, storageRoom, storageUsed } from './livestock-sim';

/** What an action needs besides the state: the rules, the time, the player's coins and level, the farm. */
export interface LivestockContext {
  config: LivestockConfig;
  factory: AnimalFactory;
  now: number;
  coins: number;
  level: number;
  /** Units of a crop in the farm inventory, for the feed mill. */
  crops?: (itemId: string) => number;
  /** The farm map, for building. */
  land?: LandQuery;
}

/** A pen is cleaned only once it is this dirty; a cleaner one is refused (and its tool greyed out). */
export const CLEAN_BELOW = 90;

const fail = (code: LivestockError['code'], need?: number): LivestockResult => ({ ok: false, error: need === undefined ? { code } : { code, need } });

function done(state: LivestockState, change: Partial<Omit<Extract<LivestockResult, { ok: true }>, 'ok' | 'state'>> = {}): LivestockResult {
  return { ok: true, state, cost: change.cost ?? 0, earned: change.earned ?? 0, xp: change.xp ?? 0, crops: change.crops ?? {} };
}

function findPen(state: LivestockState, penId: number): PenState | undefined {
  return state.pens.find((pen) => pen.id === penId);
}

/** Runs `change` on a copy of the state and the copy of the pen; the original is never touched. */
function onPen(state: LivestockState, penId: number, change: (next: LivestockState, pen: PenState) => void): LivestockState {
  const next = structuredClone(state);
  change(next, findPen(next, penId)!);
  return next;
}

function addItem(state: LivestockState, itemId: string, n: number): void {
  state.inventory[itemId] = (state.inventory[itemId] ?? 0) + n;
}

function takeItem(state: LivestockState, itemId: string, n: number): void {
  const left = (state.inventory[itemId] ?? 0) - n;
  if (left > 0) state.inventory[itemId] = left;
  else delete state.inventory[itemId];
}

// ------------------------------------------------------------ building

/** Why a pen may not stand with its top-left tile on `(x, y)`; null when it may. */
export function penPlacementProblem(state: LivestockState, type: PenType, x: number, y: number, ctx: Pick<LivestockContext, 'config' | 'land'>): 'badPlace' | null {
  const land = ctx.land;
  if (!land || !Number.isInteger(x) || !Number.isInteger(y)) return 'badPlace';
  for (let dy = 0; dy < type.rows; dy++) {
    for (let dx = 0; dx < type.cols; dx++) {
      const tx = x + dx;
      const ty = y + dy;
      if (tx < 0 || ty < 0 || tx >= land.cols || ty >= land.rows || !land.isFree(tx, ty)) return 'badPlace';
    }
  }
  const overlaps = state.pens.some((pen) => {
    const other = penTypeOf(ctx.config, pen.typeId);
    return !!other && x < pen.x + other.cols && pen.x < x + type.cols && y < pen.y + other.rows && pen.y < y + type.rows;
  });
  return overlaps ? 'badPlace' : null;
}

export function canPlacePen(state: LivestockState, typeId: string, x: number, y: number, ctx: Pick<LivestockContext, 'config' | 'land'>): boolean {
  const type = penTypeOf(ctx.config, typeId);
  return !!type && penPlacementProblem(state, type, x, y, ctx) === null;
}

function buildPen(state: LivestockState, typeId: string, x: number, y: number, ctx: LivestockContext): LivestockResult {
  const type = penTypeOf(ctx.config, typeId);
  if (!type) return fail('unknownPenType');
  if (ctx.level < type.unlockLevel) return fail('level', type.unlockLevel);
  if (penPlacementProblem(state, type, x, y, ctx)) return fail('badPlace');
  if (ctx.coins < type.buildCost) return fail('coins', type.buildCost - ctx.coins);
  const next = structuredClone(state);
  next.pens.push({ id: next.nextPenId++, typeId, x, y, level: 0, cleanliness: 100, sheltered: false, animals: [], storage: {} });
  return done(next, { cost: type.buildCost });
}

function upgradePen(state: LivestockState, penId: number, ctx: LivestockContext): LivestockResult {
  const pen = findPen(state, penId);
  const type = pen && penTypeOf(ctx.config, pen.typeId);
  if (!pen || !type) return fail('unknownPen');
  const level = type.levels[pen.level + 1];
  if (!level) return fail('maxLevel');
  if (ctx.coins < level.cost) return fail('coins', level.cost - ctx.coins);
  return done(
    onPen(state, penId, (_next, copy) => copy.level++),
    { cost: level.cost },
  );
}

// ------------------------------------------------------------ animals

function buyAnimal(state: LivestockState, penId: number, speciesId: string, ctx: LivestockContext): LivestockResult {
  const pen = findPen(state, penId);
  if (!pen) return fail('unknownPen');
  const model = ctx.factory.create(speciesId);
  if (!model) return fail('unknownSpecies');
  if (model.species.pen !== pen.typeId) return fail('wrongPen');
  if (ctx.level < model.species.unlockLevel) return fail('level', model.species.unlockLevel);
  if (pen.animals.length >= penLevelOf(ctx.config, pen).capacity) return fail('full');
  if (ctx.coins < model.species.cost) return fail('coins', model.species.cost - ctx.coins);
  const next = structuredClone(state);
  findPen(next, penId)!.animals.push(model.newAnimal(next.nextAnimalId++, ctx.now));
  return done(next, { cost: model.species.cost });
}

/** Sells one animal for its value now; a grown one gives its XP. */
function sellAnimal(state: LivestockState, penId: number, animalId: number, ctx: LivestockContext): LivestockResult {
  const pen = findPen(state, penId);
  if (!pen) return fail('unknownPen');
  const animal = pen.animals.find((entry) => entry.id === animalId);
  const model = animal && ctx.factory.create(animal.speciesId);
  if (!animal || !model) return fail('unknownAnimal');
  const earned = model.sellValue(animal, ctx.config.tuning);
  const next = onPen(state, penId, (_next, copy) => (copy.animals = copy.animals.filter((entry) => entry.id !== animalId)));
  return done(next, { earned, xp: model.isGrown(animal) ? model.species.xp : 0 });
}

// ------------------------------------------------------------ care

/** The animals of a pen that will eat now, each with its model. */
function eaters(pen: PenState, ctx: Pick<LivestockContext, 'config' | 'factory'>): { animal: AnimalState; model: Animal }[] {
  return pen.animals.flatMap((animal) => {
    const model = ctx.factory.create(animal.speciesId);
    return model && model.willEat(animal, ctx.config.tuning) ? [{ animal, model }] : [];
  });
}

/** Feed every feeding of the pen takes now, by feed id. */
export function feedNeeded(pen: PenState, ctx: Pick<LivestockContext, 'config' | 'factory'>): Record<string, number> {
  const need: Record<string, number> = {};
  for (const { model } of eaters(pen, ctx)) need[model.species.feedType] = (need[model.species.feedType] ?? 0) + model.feedUnits();
  return need;
}

/** Feeds every animal of the pen that will eat, one feed unit per head each; all of them or none. */
function feedPen(state: LivestockState, penId: number, ctx: LivestockContext): LivestockResult {
  const pen = findPen(state, penId);
  if (!pen) return fail('unknownPen');
  if (pen.animals.length === 0) return fail('empty');
  const need = feedNeeded(pen, ctx);
  if (Object.keys(need).length === 0) return fail('notHungry');
  for (const [feedId, units] of Object.entries(need)) {
    const have = state.inventory[feedId] ?? 0;
    if (have < units) return fail('noFeed', units - have);
  }
  const next = onPen(state, penId, (copy, copyPen) => {
    for (const { animal, model } of eaters(copyPen, ctx)) model.feed(animal, ctx.now);
    for (const [feedId, units] of Object.entries(need)) takeItem(copy, feedId, units);
  });
  return done(next);
}

function cleanPen(state: LivestockState, penId: number, ctx: LivestockContext): LivestockResult {
  const pen = findPen(state, penId);
  if (!pen) return fail('unknownPen');
  if (pen.cleanliness >= CLEAN_BELOW) return fail('notDirty');
  const cost = ctx.config.tuning.cleanCost;
  if (ctx.coins < cost) return fail('coins', cost - ctx.coins);
  return done(
    onPen(state, penId, (_next, copy) => (copy.cleanliness = 100)),
    { cost },
  );
}

/** One unit of medicine cures one sick animal and gives back some health; every sick animal of the pen or none. */
function treatPen(state: LivestockState, penId: number, ctx: LivestockContext): LivestockResult {
  const pen = findPen(state, penId);
  if (!pen) return fail('unknownPen');
  const sick = pen.animals.filter((animal) => animal.sick).length;
  if (sick === 0) return fail('notSick');
  const medicine = ctx.config.supplies.find((supply) => supply.kind === 'medicine');
  if (!medicine) return fail('unknownSupply');
  const have = state.inventory[medicine.id] ?? 0;
  if (have < sick) return fail('noMedicine', sick - have);
  const next = onPen(state, penId, (copy, copyPen) => {
    for (const animal of copyPen.animals) {
      if (!animal.sick) continue;
      animal.sick = false;
      animal.health = Math.min(100, animal.health + (medicine.heal ?? 0));
    }
    takeItem(copy, medicine.id, sick);
  });
  return done(next);
}

/** Brings the animals into the shelter (or lets them out again). */
function setShelter(state: LivestockState, penId: number, sheltered: boolean): LivestockResult {
  const pen = findPen(state, penId);
  if (!pen) return fail('unknownPen');
  if (pen.sheltered === sheltered) return fail('nothing');
  return done(onPen(state, penId, (_next, copy) => (copy.sheltered = sheltered)));
}

/** Every pen with animals into its shelter (the storm banner), or out again. */
function shelterAll(state: LivestockState, sheltered: boolean): LivestockResult {
  if (!state.pens.some((pen) => pen.sheltered !== sheltered && pen.animals.length > 0)) return fail('nothing');
  const next = structuredClone(state);
  for (const pen of next.pens) if (pen.animals.length > 0) pen.sheltered = sheltered;
  return done(next);
}

// ------------------------------------------------------------ collecting

/** What collecting the pen would give: products by item id, and grown animals sold for their meat. */
export function collectable(pen: PenState, ctx: Pick<LivestockContext, 'config' | 'factory'>): { products: Record<string, number>; sold: AnimalState[] } {
  const products: Record<string, number> = { ...pen.storage };
  const sold: AnimalState[] = [];
  for (const animal of pen.animals) {
    const model = ctx.factory.create(animal.speciesId);
    if (!model) continue;
    const product = model.species.product;
    if (product && model.holdsProduct() && animal.product >= 1) products[product.itemId] = (products[product.itemId] ?? 0) + product.amount;
    if (!model.makesProduct() && model.isGrown(animal)) sold.push(animal);
  }
  for (const [itemId, n] of Object.entries(products)) if (n <= 0) delete products[itemId];
  return { products, sold };
}

/**
 * Collects the pen: its products go to the barn (with their XP), fleeces are sheared, and grown animals kept for their
 * meat (pigs) are sold.
 */
function collectPen(state: LivestockState, penId: number, ctx: LivestockContext): LivestockResult {
  const pen = findPen(state, penId);
  if (!pen) return fail('unknownPen');
  const { products, sold } = collectable(pen, ctx);
  if (Object.keys(products).length === 0 && sold.length === 0) return fail('nothing');
  let xp = 0;
  let earned = 0;
  const next = onPen(state, penId, (copy, copyPen) => {
    for (const [itemId, n] of Object.entries(products)) {
      addItem(copy, itemId, n);
      const product = ctx.factory.allSpecies().find((species) => species.product?.itemId === itemId)?.product;
      xp += (product?.xp ?? 0) * n;
    }
    copyPen.storage = {};
    for (const animal of copyPen.animals) ctx.factory.create(animal.speciesId)?.takeHeld(animal);
    const soldIds = new Set(sold.map((animal) => animal.id));
    for (const animal of copyPen.animals) {
      if (!soldIds.has(animal.id)) continue;
      const model = ctx.factory.create(animal.speciesId)!;
      earned += model.sellValue(animal, ctx.config.tuning);
      xp += model.species.xp;
    }
    copyPen.animals = copyPen.animals.filter((animal) => !soldIds.has(animal.id));
  });
  return done(next, { earned, xp });
}

// ------------------------------------------------------------ the barn

function buySupply(state: LivestockState, supplyId: string, packs: number, ctx: LivestockContext): LivestockResult {
  const supply = ctx.config.supplies.find((entry) => entry.id === supplyId);
  if (!supply) return fail('unknownSupply');
  if (!Number.isInteger(packs) || packs < 1) return fail('quantity');
  const cost = supply.price * packs;
  if (ctx.coins < cost) return fail('coins', cost - ctx.coins);
  const next = structuredClone(state);
  addItem(next, supply.id, supply.pack * packs);
  return done(next, { cost });
}

/** Coins one unit of a product sells for; 0 for anything else. */
export function productPrice(ctx: Pick<LivestockContext, 'factory'>, itemId: string): number {
  return ctx.factory.allSpecies().find((species) => species.product?.itemId === itemId)?.product?.price ?? 0;
}

function sellProduct(state: LivestockState, itemId: string, quantity: number, ctx: LivestockContext): LivestockResult {
  const price = productPrice(ctx, itemId);
  if (price <= 0) return fail('unknownSupply');
  if (!Number.isInteger(quantity) || quantity < 1) return fail('quantity');
  const have = state.inventory[itemId] ?? 0;
  if (have < quantity) return fail('stock', quantity - have);
  const next = structuredClone(state);
  takeItem(next, itemId, quantity);
  return done(next, { earned: price * quantity });
}

/** Sells every product in the barn; feed and medicine stay. */
function sellAllProducts(state: LivestockState, ctx: LivestockContext): LivestockResult {
  const lines = Object.entries(state.inventory).filter(([itemId, n]) => n > 0 && productPrice(ctx, itemId) > 0);
  if (lines.length === 0) return fail('nothing');
  const next = structuredClone(state);
  let earned = 0;
  for (const [itemId, n] of lines) {
    earned += productPrice(ctx, itemId) * n;
    takeItem(next, itemId, n);
  }
  return done(next, { earned });
}

/** Makes `batches` of a feed from one of the crops its recipe lists, taken from the farm inventory. */
function makeFeed(state: LivestockState, recipeId: string, cropItemId: string, batches: number, ctx: LivestockContext): LivestockResult {
  const recipe = ctx.config.recipes.find((entry) => entry.id === recipeId);
  if (!recipe) return fail('unknownRecipe');
  const input = recipe.inputs.find((entry) => entry.itemId === cropItemId);
  if (!input) return fail('noCrop');
  if (!Number.isInteger(batches) || batches < 1) return fail('quantity');
  const units = input.count * batches;
  const have = ctx.crops?.(cropItemId) ?? 0;
  if (have < units) return fail('noCrop', units - have);
  const next = structuredClone(state);
  addItem(next, recipe.feedId, recipe.output * batches);
  return done(next, { crops: { [cropItemId]: units } });
}

/** A player action on the livestock: what to do, and to which pen, animal or item. */
export type LivestockCommand =
  | { kind: 'build'; typeId: string; x: number; y: number }
  | { kind: 'upgrade'; penId: number }
  | { kind: 'buyAnimal'; penId: number; speciesId: string }
  | { kind: 'sellAnimal'; penId: number; animalId: number }
  | { kind: 'feed'; penId: number }
  | { kind: 'clean'; penId: number }
  | { kind: 'treat'; penId: number }
  | { kind: 'shelter'; penId: number; sheltered: boolean }
  | { kind: 'shelterAll'; sheltered: boolean }
  | { kind: 'collect'; penId: number }
  | { kind: 'buySupply'; supplyId: string; packs: number }
  | { kind: 'sellProduct'; itemId: string; quantity: number }
  | { kind: 'sellAllProducts' }
  | { kind: 'makeFeed'; recipeId: string; cropItemId: string; batches: number };

/** Runs one player action on a copy of the state; a refused one changes nothing. */
export function runLivestockAction(state: LivestockState, command: LivestockCommand, ctx: LivestockContext): LivestockResult {
  switch (command.kind) {
    case 'build':
      return buildPen(state, command.typeId, command.x, command.y, ctx);
    case 'upgrade':
      return upgradePen(state, command.penId, ctx);
    case 'buyAnimal':
      return buyAnimal(state, command.penId, command.speciesId, ctx);
    case 'sellAnimal':
      return sellAnimal(state, command.penId, command.animalId, ctx);
    case 'feed':
      return feedPen(state, command.penId, ctx);
    case 'clean':
      return cleanPen(state, command.penId, ctx);
    case 'treat':
      return treatPen(state, command.penId, ctx);
    case 'shelter':
      return setShelter(state, command.penId, command.sheltered);
    case 'shelterAll':
      return shelterAll(state, command.sheltered);
    case 'collect':
      return collectPen(state, command.penId, ctx);
    case 'buySupply':
      return buySupply(state, command.supplyId, command.packs, ctx);
    case 'sellProduct':
      return sellProduct(state, command.itemId, command.quantity, ctx);
    case 'sellAllProducts':
      return sellAllProducts(state, ctx);
    case 'makeFeed':
      return makeFeed(state, command.recipeId, command.cropItemId, command.batches, ctx);
  }
}

// ------------------------------------------------------------ what a pen shows

/** May the action be used on the pen? Coins and supplies do not count: using the tool says what is missing. */
export function penAllows(state: LivestockState, penId: number, action: LivestockAction, ctx: Pick<LivestockContext, 'config' | 'factory'>): boolean {
  const pen = findPen(state, penId);
  if (!pen) return false;
  switch (action) {
    case 'buy':
      return pen.animals.length < penLevelOf(ctx.config, pen).capacity;
    case 'feed':
      return eaters(pen, ctx).length > 0;
    case 'clean':
      return pen.cleanliness < CLEAN_BELOW;
    case 'treat':
      return pen.animals.some((animal) => animal.sick);
    case 'collect': {
      const { products, sold } = collectable(pen, ctx);
      return Object.keys(products).length > 0 || sold.length > 0;
    }
  }
}

/** The icons on a pen's sign, in order: sick, hungry, dirty, ready. */
export function penAlerts(pen: PenState, ctx: Pick<LivestockContext, 'config' | 'factory'>): PenAlert[] {
  const tuning = ctx.config.tuning;
  const alerts: PenAlert[] = [];
  if (pen.animals.some((animal) => animal.sick)) alerts.push('sick');
  if (pen.animals.some((animal) => ctx.factory.create(animal.speciesId)?.isHungry(animal, tuning))) alerts.push('hungry');
  if (pen.animals.length > 0 && pen.cleanliness < tuning.dirtyBelow) alerts.push('dirty');
  const stored = storageUsed(pen) > 0;
  if (stored || pen.animals.some((animal) => ctx.factory.create(animal.speciesId)?.isReady(animal, stored))) alerts.push('ready');
  return alerts;
}

/** Room left in the pen's storage, for the detail view. */
export function penStorageRoom(state: LivestockState, penId: number, config: LivestockConfig): number {
  const pen = findPen(state, penId);
  return pen ? storageRoom(config, pen) : 0;
}
