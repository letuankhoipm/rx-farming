import { TICK_MS } from '../../config/aquaculture.config';
import { SEA_FARM_CONFIG } from '../config/sea-farm.config';
import { SeaContext } from '../logic/sea-farm-actions';
import { createSeaFarmState, tileIndex } from '../logic/sea-farm-sim';
import { SeaBatch, SeaFarmConfig, SeaFarmState, SeaResult, SeaSuccess, SeaTuning, SeaWater } from '../model/sea-farm.types';
import { SeafoodStep } from '../seafood/seafood';
import { SeafoodFactory } from '../seafood/seafood-factory';

export const MINUTE = 60_000;
/** A start time on a tick. */
export const T0 = 1_700_000_000_000;
export const SEED = 7;

export const FACTORY = SeafoodFactory.default;

/** A starter tile, built and empty in a new game. */
export const TILE = tileIndex(SEA_FARM_CONFIG, 1, 1);
/** A tile that is not built in a new game. */
export const LOCKED_TILE = tileIndex(SEA_FARM_CONFIG, 5, 3);

export function newSea(config: SeaFarmConfig = SEA_FARM_CONFIG, now = T0): SeaFarmState {
  return createSeaFarmState(config, now, SEED);
}

/** A rich player at `now`. */
export function seaCtx(now = T0, coins = 100_000, level = 50, config: SeaFarmConfig = SEA_FARM_CONFIG): SeaContext {
  return { config, factory: FACTORY, now, coins, level };
}

/** The state with `tile` holding a fresh batch of `speciesId`, changed by `changes`. */
export function withBatch(state: SeaFarmState, tile: number, speciesId: string, changes: Partial<SeaBatch> = {}, count?: number): SeaFarmState {
  const model = FACTORY.create(speciesId);
  if (!model) throw new Error(`unknown species ${speciesId}`);
  const batch = { ...model.newBatch(count ?? model.species.maxDensity, T0), ...changes };
  const tiles = state.tiles.slice();
  tiles[tile] = { ...tiles[tile], built: true, batch };
  return { ...state, tiles };
}

export function withItems(state: SeaFarmState, items: Record<string, number>): SeaFarmState {
  return { ...state, inventory: { ...state.inventory, ...items } };
}

export function ok(result: SeaResult): SeaSuccess {
  if (!result.ok) throw new Error(`expected success, got ${result.error.code}`);
  return result;
}

export function code(result: SeaResult): string {
  return result.ok ? 'ok' : result.error.code;
}

export const CLEAN_WATER: SeaWater = { salinity: 25, temperature: 28, oxygen: 100, cleanliness: 100 };

/** One tick of a model's rules, rolls fixed to `roll`. */
export function stepOf(changes: Partial<SeafoodStep> & { tuning?: SeaTuning } = {}, roll = 0.99): SeafoodStep {
  return {
    t: T0 + TICK_MS,
    minutes: TICK_MS / MINUTE,
    tile: 0,
    water: CLEAN_WATER,
    tuning: SEA_FARM_CONFIG.tuning,
    gear: new Set(),
    roll: () => roll,
    events: [],
    ...changes,
  };
}

/** The config with a still sea: salinity 25 and 28 °C all the time, inside every band of the game's species. */
export function calmConfig(): SeaFarmConfig {
  const config = structuredClone(SEA_FARM_CONFIG);
  config.salinity = { ...config.salinity, base: 25, amplitude: 0 };
  config.temperature = { ...config.temperature, base: 28, amplitude: 0 };
  return config;
}
