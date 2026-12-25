import { MAX_CATCH_UP_MS, TICK_MS } from '../../config/aquaculture.config';
import { SeaBatch, SeaFarmConfig, SeaFarmState, SeaTile } from '../model/sea-farm.types';
import { Crustacean } from '../seafood/crustacean';
import { SeafoodFactory } from '../seafood/seafood-factory';
import { juvenileKey } from './sea-farm-actions';
import { emptyTile } from './sea-farm-sim';

/**
 * Cheats of the Sea bay dev panel (demo farm only). Pure like the rest of the domain: each takes a state and returns a
 * new one, or the same state when there is nothing to change, and never pays or gives XP. They skip the rules on
 * purpose, so nothing in the game itself calls them.
 */

/** What the dev panel can do to the batch of a tile at once. */
export type SeaDevBatchChange = 'ready' | 'fed' | 'hungry' | 'healed' | 'sick' | 'molt';

export const SEA_DEV_BATCH_CHANGES: readonly SeaDevBatchChange[] = ['ready', 'fed', 'hungry', 'healed', 'sick', 'molt'];

/** Just under a molt point, so the next tick that grows crosses it and the simulation molts the batch itself. */
const BEFORE_MOLT = 0.001;

/**
 * Moves every time of the state back by `ms` (in whole ticks, at most `MAX_CATCH_UP_MS`), so that bringing it up to the
 * clock runs `ms` more of the farm: the clock itself never moves, and a save never holds a time in the future.
 */
export function rewindSeaFarm(state: SeaFarmState, ms: number): SeaFarmState {
  const shift = Math.floor(Math.min(Math.max(0, ms), MAX_CATCH_UP_MS) / TICK_MS) * TICK_MS;
  if (shift === 0) return state;
  const next = structuredClone(state);
  next.updatedAt -= shift;
  for (const tile of next.tiles) {
    const batch = tile.batch;
    if (!batch) continue;
    batch.stockedAt -= shift;
    batch.fedAt -= shift;
    if (batch.softUntil > 0) batch.softUntil -= shift;
  }
  for (const lot of next.tank.lots) lot.harvestedAt -= shift;
  next.weather.changesAt -= shift;
  return next;
}

/**
 * Changes the batch of a tile: `ready` grows it up, `fed` empties its hunger, `hungry` makes it hungry (species that
 * feed), `healed` cures it to full health, `sick` makes it sick, `molt` (crustaceans with molts left) puts its growth
 * right before the next molt point. Returns the same state when the tile has no batch or the change does not apply.
 */
export function changeSeaBatch(
  state: SeaFarmState,
  index: number,
  change: SeaDevBatchChange,
  now: number,
  config: SeaFarmConfig,
  factory: SeafoodFactory = SeafoodFactory.default,
): SeaFarmState {
  const batch = state.tiles[index]?.batch;
  const model = factory.create(batch?.speciesId);
  if (!batch || !model) return state;
  let changes: Partial<SeaBatch> | null;
  switch (change) {
    case 'ready':
      changes = { growth: 1, hunger: 0, sick: false, health: Math.max(batch.health, 80) };
      break;
    case 'fed':
      changes = model.needsFeed() ? { hunger: 0, fedAt: now } : null;
      break;
    case 'hungry':
      changes = model.needsFeed() ? { hunger: Math.min(100, Math.max(batch.hunger, config.tuning.hungryAt + 10)) } : null;
      break;
    case 'healed':
      changes = { sick: false, health: 100 };
      break;
    case 'sick':
      changes = batch.sick ? null : { sick: true };
      break;
    case 'molt': {
      const point = model instanceof Crustacean ? model.moltPoints()[batch.molts] : undefined;
      changes = point === undefined ? null : { growth: Math.max(0, point - BEFORE_MOLT), hunger: 0, sick: false };
      break;
    }
  }
  if (!changes) return state;
  return withTile(state, index, (tile) => ({ ...tile, batch: { ...batch, ...changes } }));
}

/** Clear, oxygen-rich water on one built tile, or on every built tile with `index` null. */
export function cleanSeaWater(state: SeaFarmState, index: number | null): SeaFarmState {
  return mapTiles(state, index, (tile) => (tile.built && (tile.cleanliness < 100 || tile.oxygen < 100) ? { ...tile, cleanliness: 100, oxygen: 100 } : tile));
}

/** Empties one tile (its equipment stays), or every tile with `index` null. */
export function clearSeaTile(state: SeaFarmState, index: number | null): SeaFarmState {
  return mapTiles(state, index, (tile) => (tile.batch ? { ...tile, batch: null } : tile));
}

/** Every tile built, free. */
export function buildAllSeaTiles(state: SeaFarmState): SeaFarmState {
  return mapTiles(state, null, (tile) => (tile.built ? tile : { ...emptyTile(true), equipment: tile.equipment }));
}

/** Grows up every batch at once. */
export function readyAllSeaBatches(state: SeaFarmState, now: number, config: SeaFarmConfig, factory: SeafoodFactory = SeafoodFactory.default): SeaFarmState {
  return state.tiles.reduce((next, _tile, index) => changeSeaBatch(next, index, 'ready', now, config, factory), state);
}

/** Adds items to the inventory (keys as the inventory names them: supply ids and `juvenile:<species>`). */
export function giveSeaItems(state: SeaFarmState, items: Readonly<Record<string, number>>): SeaFarmState {
  const given = Object.entries(items).filter(([, count]) => Number.isInteger(count) && count > 0);
  if (given.length === 0) return state;
  const inventory = { ...state.inventory };
  for (const [key, count] of given) inventory[key] = (inventory[key] ?? 0) + count;
  return { ...state, inventory };
}

/** `packs` packs of juveniles of every species and of every supply, as inventory keys. */
export function seaDevGifts(config: SeaFarmConfig, factory: SeafoodFactory, packs: number): Record<string, number> {
  const items: Record<string, number> = {};
  for (const model of factory.all()) items[juvenileKey(model.id)] = model.species.packSize * packs;
  for (const supply of config.supplies) items[supply.id] = supply.pack * packs;
  return items;
}

/** The state with `change` applied to one tile or to all (`index` null); the same state when no tile changed. */
function mapTiles(state: SeaFarmState, index: number | null, change: (tile: SeaTile) => SeaTile): SeaFarmState {
  let changed = false;
  const tiles = state.tiles.map((tile, i) => {
    if (index !== null && i !== index) return tile;
    const next = change(tile);
    changed ||= next !== tile;
    return next;
  });
  return changed ? { ...state, tiles } : state;
}

function withTile(state: SeaFarmState, index: number, change: (tile: SeaTile) => SeaTile): SeaFarmState {
  const tiles = state.tiles.slice();
  tiles[index] = change(tiles[index]);
  return { ...state, tiles };
}
