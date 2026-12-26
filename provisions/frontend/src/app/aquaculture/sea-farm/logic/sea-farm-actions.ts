import {
  SeaBatch,
  SeaError,
  SeaErrorCode,
  SeaFarmConfig,
  SeaFarmState,
  SeaResult,
  SeaSuccess,
  SeaTile,
  SeaTileStatus,
  SupplyConfig,
  TankLot,
} from '../model/sea-farm.types';
import { Crustacean } from '../seafood/crustacean';
import { clamp, Seafood } from '../seafood/seafood';
import { SeafoodFactory } from '../seafood/seafood-factory';
import { emptyTile, isStarterTile } from './sea-farm-sim';

/** What an action needs besides the state: the rules, the species, the time and the player's wallet and level. */
export interface SeaContext {
  config: SeaFarmConfig;
  factory: SeafoodFactory;
  now: number;
  coins: number;
  level: number;
}

/** Inventory key of the juveniles of a species. */
export function juvenileKey(speciesId: string): string {
  return `juvenile:${speciesId}`;
}

function fail(code: SeaErrorCode, need?: number): SeaResult {
  return { ok: false, error: need === undefined ? { code } : { code, need } };
}

function done(state: SeaFarmState, changes: Partial<Omit<SeaSuccess, 'ok' | 'state'>> = {}): SeaSuccess {
  return { ok: true, state, cost: 0, earned: 0, xp: 0, ...changes };
}

function afford(ctx: SeaContext, cost: number): SeaResult | null {
  return cost > ctx.coins ? fail('coins', cost - ctx.coins) : null;
}

function have(state: SeaFarmState, key: string): number {
  return state.inventory[key] ?? 0;
}

/** The inventory with `delta` more of `key`; an item at 0 is dropped. */
function withItem(state: SeaFarmState, key: string, delta: number): SeaFarmState {
  const inventory = { ...state.inventory, [key]: have(state, key) + delta };
  if (inventory[key] <= 0) delete inventory[key];
  return { ...state, inventory };
}

function withTile(state: SeaFarmState, index: number, tile: SeaTile): SeaFarmState {
  const tiles = state.tiles.slice();
  tiles[index] = tile;
  return { ...state, tiles };
}

export function supplyOf(config: SeaFarmConfig, supplyId: string): SupplyConfig | undefined {
  return config.supplies.find((supply) => supply.id === supplyId);
}

// ---------------------------------------------------------------- reading

/** Coins the next tile costs to build: each one bought costs `buildStep` more than the last. */
export function tileBuildCost(config: SeaFarmConfig, state: SeaFarmState): number {
  const bought = state.tiles.filter((tile, index) => tile.built && !isStarterTile(config, index)).length;
  return config.grid.buildCost + config.grid.buildStep * bought;
}

export function tankCapacity(config: SeaFarmConfig, state: SeaFarmState): number {
  return (config.tank[state.tank.level] ?? config.tank[0]).capacity;
}

export function tankUsed(state: SeaFarmState): number {
  return state.tank.lots.reduce((sum, lot) => sum + lot.count, 0);
}

/** Coins one unit of a lot sells for: price × grade, less as it loses freshness (40 % at the very end). */
export function lotUnitPrice(config: SeaFarmConfig, factory: SeafoodFactory, lot: TankLot): number {
  const species = factory.species(lot.speciesId);
  if (!species) return 0;
  const grade = config.grades[lot.grade]?.price ?? 1;
  return Math.max(1, Math.round(species.sellPrice * grade * (0.4 + (0.6 * lot.freshness) / 100)));
}

export function seaTileStatus(state: SeaFarmState, index: number, ctx: Pick<SeaContext, 'config' | 'factory' | 'now'>): SeaTileStatus {
  const tile = state.tiles[index];
  if (!tile?.built) return 'locked';
  const batch = tile.batch;
  const model = ctx.factory.create(batch?.speciesId);
  if (!batch || !model) return 'empty';
  if (batch.growth >= 1) return 'ready';
  if (batch.sick) return 'sick';
  if (model.isHungry(batch, ctx.config.tuning)) return 'hungry';
  return model instanceof Crustacean && model.isSoftShell(batch, ctx.now) ? 'molting' : 'growing';
}

// ---------------------------------------------------------------- shop

/** Buys packs of juveniles of a species the player's level allows. */
function buyJuveniles(state: SeaFarmState, speciesId: string, packs: number, ctx: SeaContext): SeaResult {
  const species = ctx.factory.species(speciesId);
  if (!species) return fail('unknownSpecies');
  if (!Number.isInteger(packs) || packs < 1) return fail('quantity');
  if (ctx.level < species.unlockLevel) return fail('level', species.unlockLevel);
  const cost = species.seedCost * species.packSize * packs;
  const short = afford(ctx, cost);
  if (short) return short;
  return done(withItem(state, juvenileKey(species.id), species.packSize * packs), { cost });
}

/** Buys packs of feed, medicine or equipment. */
function buySupply(state: SeaFarmState, supplyId: string, packs: number, ctx: SeaContext): SeaResult {
  const supply = supplyOf(ctx.config, supplyId);
  if (!supply) return fail('unknownSupply');
  if (!Number.isInteger(packs) || packs < 1) return fail('quantity');
  const cost = supply.price * packs;
  const short = afford(ctx, cost);
  if (short) return short;
  return done(withItem(state, supply.id, supply.pack * packs), { cost });
}

/** The species of a juvenile item, or undefined for any other item. */
export function itemSpeciesId(key: string): string | undefined {
  return key.startsWith('juvenile:') ? key.slice('juvenile:'.length) : undefined;
}

/** Coins one unit of an inventory item (a juvenile, a pellet, a dose) is bought for; undefined for an unknown item. */
export function itemUnitPrice(ctx: Pick<SeaContext, 'config' | 'factory'>, key: string): number | undefined {
  const speciesId = itemSpeciesId(key);
  if (speciesId !== undefined) return ctx.factory.species(speciesId)?.seedCost;
  const supply = supplyOf(ctx.config, key);
  return supply ? supply.price / supply.pack : undefined;
}

/** Coins `quantity` units of an item sell back for, at `rate` of their price; whole coins, rounded down. */
export function itemSellValue(ctx: Pick<SeaContext, 'config' | 'factory'>, key: string, quantity: number, rate: number): number {
  return Math.floor((itemUnitPrice(ctx, key) ?? 0) * quantity * rate + 1e-9);
}

/** Sells juveniles or supplies that are not needed back to the Aqua Store, at `rate` of their price. */
function sellItem(state: SeaFarmState, key: string, quantity: number, rate: number, ctx: SeaContext): SeaResult {
  if (itemUnitPrice(ctx, key) === undefined) return fail(itemSpeciesId(key) !== undefined ? 'unknownSpecies' : 'unknownSupply');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > have(state, key)) return fail('quantity');
  const earned = itemSellValue(ctx, key, quantity, rate);
  // Selling a few pellets worth less than a coin would give them away.
  if (earned < 1) return fail('quantity');
  return done(withItem(state, key, -quantity), { earned });
}

// ---------------------------------------------------------------- tiles

interface Target {
  tile: SeaTile;
  batch: SeaBatch;
  model: Seafood;
}

function builtTile(state: SeaFarmState, index: number): SeaTile | SeaResult {
  const tile = state.tiles[index];
  if (!Number.isInteger(index) || !tile) return fail('unknownTile');
  return tile.built ? tile : fail('notBuilt');
}

function isTile(value: SeaTile | SeaResult): value is SeaTile {
  return 'built' in value;
}

/** The stocked tile at `index`. */
function stocked(state: SeaFarmState, index: number, ctx: SeaContext): Target | SeaResult {
  const tile = builtTile(state, index);
  if (!isTile(tile)) return tile;
  const model = ctx.factory.create(tile.batch?.speciesId);
  if (!tile.batch || !model) return fail('empty');
  return { tile, batch: tile.batch, model };
}

function isTarget(value: Target | SeaResult): value is Target {
  return 'model' in value;
}

/** Builds one more tile of the bay. */
function buildTile(state: SeaFarmState, index: number, ctx: SeaContext): SeaResult {
  const tile = state.tiles[index];
  if (!Number.isInteger(index) || !tile) return fail('unknownTile');
  if (tile.built) return fail('alreadyBuilt');
  const cost = tileBuildCost(ctx.config, state);
  const short = afford(ctx, cost);
  if (short) return short;
  return done(withTile(state, index, { ...tile, built: true }), { cost });
}

/** Releases `count` juveniles from the inventory into an empty tile; they come fed. */
function stockTile(state: SeaFarmState, index: number, speciesId: string, count: number, ctx: SeaContext): SeaResult {
  const tile = builtTile(state, index);
  if (!isTile(tile)) return tile;
  const model = ctx.factory.create(speciesId);
  if (!model) return fail('unknownSpecies');
  if (tile.batch) return fail('occupied');
  if (ctx.level < model.species.unlockLevel) return fail('level', model.species.unlockLevel);
  if (!Number.isInteger(count) || count < 1 || count > model.maxStock(ctx.config.tuning)) return fail('quantity', model.maxStock(ctx.config.tuning));
  const owned = have(state, juvenileKey(model.id));
  if (owned < count) return fail('noJuveniles', count - owned);
  const next = withItem(state, juvenileKey(model.id), -count);
  return done(withTile(next, index, { ...tile, batch: model.newBatch(count, ctx.now) }));
}

/** Feeds a tile with its species' feed from the inventory; the leftovers dirty the water. */
function feedTile(state: SeaFarmState, index: number, ctx: SeaContext): SeaResult {
  const found = stocked(state, index, ctx);
  if (!isTarget(found)) return found;
  const { tile, batch, model } = found;
  const feedType = model.species.feedType;
  if (!model.needsFeed() || feedType === null) return fail('noFeeding');
  if (batch.growth >= 1) return fail('notNeeded');
  if (!model.canFeed(batch, ctx.config.tuning)) return fail('notHungry');
  const units = model.feedUnits(batch);
  const owned = have(state, feedType);
  if (owned < units) return fail('noFeed', units - owned);
  const fed: SeaTile = { ...tile, cleanliness: clamp(tile.cleanliness - ctx.config.tuning.feedDirt), batch: { ...batch, hunger: 0, fedAt: ctx.now } };
  return done(withTile(withItem(state, feedType, -units), index, fed));
}

/** Cleans the net and the water of a tile. */
function cleanTile(state: SeaFarmState, index: number, ctx: SeaContext): SeaResult {
  const tile = builtTile(state, index);
  if (!isTile(tile)) return tile;
  if (tile.cleanliness >= 100) return fail('notNeeded');
  const cost = ctx.config.tuning.cleanCost;
  const short = afford(ctx, cost);
  if (short) return short;
  return done(withTile(state, index, { ...tile, cleanliness: 100 }), { cost });
}

/** The first medicine the player owns, else the first there is. */
export function medicineFor(config: SeaFarmConfig, state: SeaFarmState): SupplyConfig | undefined {
  const medicines = config.supplies.filter((supply) => supply.kind === 'medicine');
  return medicines.find((supply) => have(state, supply.id) > 0) ?? medicines[0];
}

/** Cures a sick tile with one dose of medicine, which also gives some health back. */
function treatTile(state: SeaFarmState, index: number, ctx: SeaContext, medicineId?: string): SeaResult {
  const found = stocked(state, index, ctx);
  if (!isTarget(found)) return found;
  if (!found.batch.sick) return fail('notSick');
  const medicine = medicineId ? supplyOf(ctx.config, medicineId) : medicineFor(ctx.config, state);
  if (!medicine || medicine.kind !== 'medicine') return fail('unknownSupply');
  if (have(state, medicine.id) < 1) return fail('noMedicine', 1);
  const batch: SeaBatch = { ...found.batch, sick: false, health: clamp(found.batch.health + (medicine.heal ?? 0)) };
  return done(withTile(withItem(state, medicine.id, -1), index, { ...found.tile, batch }));
}

/** Installs one piece of equipment from the inventory on a tile; it stays for every batch after. */
function installGear(state: SeaFarmState, index: number, gearId: string, ctx: SeaContext): SeaResult {
  const tile = builtTile(state, index);
  if (!isTile(tile)) return tile;
  const gear = supplyOf(ctx.config, gearId);
  if (!gear || gear.kind !== 'equipment') return fail('unknownSupply');
  if (tile.equipment.includes(gear.id)) return fail('installed');
  if (have(state, gear.id) < 1) return fail('noGear', 1);
  return done(withTile(withItem(state, gear.id, -1), index, { ...tile, equipment: [...tile.equipment, gear.id] }));
}

/** Harvests a ready tile as one batch into the holding tank, graded by its model. */
function harvestTile(state: SeaFarmState, index: number, ctx: SeaContext): SeaResult {
  const found = stocked(state, index, ctx);
  if (!isTarget(found)) return found;
  const { tile, batch, model } = found;
  if (batch.growth < 1) return fail('notReady');
  const units = model.harvestUnits(batch);
  const room = tankCapacity(ctx.config, state) - tankUsed(state);
  if (units > room) return fail('tankFull', units - room);
  const lot: TankLot = { id: state.tank.nextLotId, speciesId: model.id, count: units, grade: model.grade(batch), harvestedAt: ctx.now, freshness: 100 };
  const next = withTile(state, index, { ...emptyTile(true), cleanliness: tile.cleanliness, oxygen: tile.oxygen, equipment: tile.equipment });
  return done({ ...next, tank: { ...state.tank, lots: [...state.tank.lots, lot], nextLotId: lot.id + 1 } }, { xp: model.species.xp });
}

// ---------------------------------------------------------------- holding tank

/** Sells one lot of the tank. */
function sellLot(state: SeaFarmState, lotId: number, ctx: SeaContext): SeaResult {
  const lot = state.tank.lots.find((entry) => entry.id === lotId);
  if (!lot) return fail('nothing');
  const earned = lotUnitPrice(ctx.config, ctx.factory, lot) * lot.count;
  return done({ ...state, tank: { ...state.tank, lots: state.tank.lots.filter((entry) => entry !== lot) } }, { earned });
}

/** Sells everything in the tank. */
function sellAllLots(state: SeaFarmState, ctx: SeaContext): SeaResult {
  if (state.tank.lots.length === 0) return fail('nothing');
  const earned = state.tank.lots.reduce((sum, lot) => sum + lotUnitPrice(ctx.config, ctx.factory, lot) * lot.count, 0);
  return done({ ...state, tank: { ...state.tank, lots: [] } }, { earned });
}

/** Buys the next size of holding tank: more room, slower loss of freshness. */
function upgradeTank(state: SeaFarmState, ctx: SeaContext): SeaResult {
  const next = ctx.config.tank[state.tank.level + 1];
  if (!next) return fail('maxLevel');
  const short = afford(ctx, next.cost);
  if (short) return short;
  return done({ ...state, tank: { ...state.tank, level: state.tank.level + 1 } }, { cost: next.cost });
}

/** A player action on the Sea Bay farm: what to do, and to which tile, lot or item. */
export type SeaCommand =
  | { kind: 'buyJuveniles'; speciesId: string; packs: number }
  | { kind: 'buySupply'; supplyId: string; packs: number }
  | { kind: 'sellItem'; key: string; quantity: number; rate: number }
  | { kind: 'build'; index: number }
  | { kind: 'stock'; index: number; speciesId: string; count: number }
  | { kind: 'feed'; index: number }
  | { kind: 'clean'; index: number }
  | { kind: 'treat'; index: number }
  | { kind: 'installGear'; index: number; gearId: string }
  | { kind: 'harvest'; index: number }
  | { kind: 'sellLot'; lotId: number }
  | { kind: 'sellAllLots' }
  | { kind: 'upgradeTank' };

/** Runs one player action on a copy of the state; a refused one changes nothing. */
export function runSeaAction(state: SeaFarmState, command: SeaCommand, ctx: SeaContext): SeaResult {
  switch (command.kind) {
    case 'buyJuveniles':
      return buyJuveniles(state, command.speciesId, command.packs, ctx);
    case 'buySupply':
      return buySupply(state, command.supplyId, command.packs, ctx);
    case 'sellItem':
      return sellItem(state, command.key, command.quantity, command.rate, ctx);
    case 'build':
      return buildTile(state, command.index, ctx);
    case 'stock':
      return stockTile(state, command.index, command.speciesId, command.count, ctx);
    case 'feed':
      return feedTile(state, command.index, ctx);
    case 'clean':
      return cleanTile(state, command.index, ctx);
    case 'treat':
      return treatTile(state, command.index, ctx);
    case 'installGear':
      return installGear(state, command.index, command.gearId, ctx);
    case 'harvest':
      return harvestTile(state, command.index, ctx);
    case 'sellLot':
      return sellLot(state, command.lotId, ctx);
    case 'sellAllLots':
      return sellAllLots(state, ctx);
    case 'upgradeTank':
      return upgradeTank(state, ctx);
  }
}

// ---------------------------------------------------------------- what a tile allows

export type SeaTileAction = 'stock' | 'feed' | 'harvest' | 'clean' | 'treat' | 'shelter' | 'aerator';

/** Refusals that are about the player's means, not the tile: the action is still offered, and says what is missing. */
const MEANS: readonly SeaErrorCode[] = ['coins', 'noJuveniles', 'noFeed', 'noMedicine', 'noGear', 'tankFull', 'quantity'];

export function isMeansError(error: SeaError): boolean {
  return MEANS.includes(error.code);
}

/** The first equipment of an effect. */
export function gearFor(config: SeaFarmConfig, effect: 'shelter' | 'aerator'): SupplyConfig | undefined {
  return config.supplies.find((supply) => supply.kind === 'equipment' && supply.effect === effect);
}

/**
 * Whether an action makes sense on a tile now, wallet and stock aside: Feed is offered on a hungry tile even with no
 * feed in the inventory, and says so when used.
 */
export function tileAllows(state: SeaFarmState, index: number, action: SeaTileAction, ctx: SeaContext): boolean {
  const rich: SeaContext = { ...ctx, coins: Number.MAX_SAFE_INTEGER };
  const result = ((): SeaResult => {
    switch (action) {
      case 'stock': {
        const tile = state.tiles[index];
        return !tile?.built ? fail('notBuilt') : tile.batch ? fail('occupied') : done(state);
      }
      case 'feed':
        return feedTile(state, index, rich);
      case 'harvest':
        return harvestTile(state, index, rich);
      case 'clean':
        return cleanTile(state, index, rich);
      case 'treat':
        return treatTile(state, index, rich);
      case 'shelter':
      case 'aerator': {
        const gear = gearFor(ctx.config, action);
        return gear ? installGear(state, index, gear.id, rich) : fail('unknownSupply');
      }
    }
  })();
  return result.ok || isMeansError(result.error);
}
