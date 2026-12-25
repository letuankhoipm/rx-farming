import { MAX_CATCH_UP_MS, TICK_MS } from '../../config/aquaculture.config';
import { alignToTick } from '../../logic/aquaculture-sim';
import { hashRandom } from '../../logic/hash-random';
import { salinityAt } from '../../logic/water';
import { GearEffect, SeaEvent, SeaFarmConfig, SeaFarmState, SeaTile, SeaWater } from '../model/sea-farm.types';
import { clamp, SeafoodStep } from '../seafood/seafood';
import { SeafoodFactory } from '../seafood/seafood-factory';
import { createSeaWeather, stepSeaWeather } from './sea-weather';

const MINUTE = 60_000;
/** Keeps the rolls of the sea farm apart from those of the other regions. */
const SEA_SALT = 104_729;

export const SEA_FARM_VERSION = 1;

export function tileIndex(config: SeaFarmConfig, x: number, y: number): number {
  return y * config.grid.cols + x;
}

export function tileXY(config: SeaFarmConfig, index: number): { x: number; y: number } {
  return { x: index % config.grid.cols, y: Math.floor(index / config.grid.cols) };
}

export function isStarterTile(config: SeaFarmConfig, index: number): boolean {
  const { x, y } = tileXY(config, index);
  return config.grid.starter.some(([sx, sy]) => sx === x && sy === y);
}

export function emptyTile(built: boolean): SeaTile {
  return { built, batch: null, cleanliness: 100, oxygen: 100, equipment: [] };
}

/** A new sea farm: the starter tiles built and empty, clean water, the starter supplies, the smallest tank, the first weather. */
export function createSeaFarmState(config: SeaFarmConfig, now: number, seed: number): SeaFarmState {
  const count = config.grid.cols * config.grid.rows;
  const updatedAt = alignToTick(now);
  return {
    version: SEA_FARM_VERSION,
    seed: seed | 0,
    updatedAt,
    tiles: Array.from({ length: count }, (_, index) => emptyTile(isStarterTile(config, index))),
    inventory: { ...config.starterInventory },
    tank: { level: 0, lots: [], nextLotId: 1 },
    weather: createSeaWeather(config.weather, seed | 0, updatedAt),
  };
}

/** Effects of the equipment installed on a tile. */
export function gearEffects(config: SeaFarmConfig, tile: SeaTile): Set<GearEffect> {
  const effects = new Set<GearEffect>();
  for (const id of tile.equipment) {
    const effect = config.supplies.find((supply) => supply.id === id)?.effect;
    if (effect) effects.add(effect);
  }
  return effects;
}

/** The water of a tile at time `t`: the bay's fixed salinity and its warmth, the tile's own oxygen and cleanliness. */
export function seaWaterAt(config: SeaFarmConfig, tile: SeaTile, t: number): SeaWater {
  return {
    salinity: config.salinity,
    temperature: salinityAt(config.temperature, t),
    oxygen: tile.oxygen,
    cleanliness: tile.cleanliness,
  };
}

export interface SeaAdvance {
  state: SeaFarmState;
  events: SeaEvent[];
}

/**
 * Runs every tick from the state's last one up to `now` (at most `maxCatchUpMs`), the same ticks whether the game stayed
 * open or the save is brought up to date later. Returns the same state when no tick is due, else a new one.
 */
export function advanceSeaFarm(
  state: SeaFarmState,
  now: number,
  config: SeaFarmConfig,
  factory: SeafoodFactory = SeafoodFactory.default,
  maxCatchUpMs = MAX_CATCH_UP_MS,
): SeaAdvance {
  const end = alignToTick(now);
  if (end <= state.updatedAt) return { state, events: [] };
  const next = structuredClone(state);
  const events: SeaEvent[] = [];
  const start = Math.max(state.updatedAt, end - alignToTick(maxCatchUpMs));
  const gear = next.tiles.map((tile) => gearEffects(config, tile));
  // Spells that ended before the ticks replayed (a save older than the catch-up) are skipped over at once.
  stepSeaWeather(next.weather, start, config.weather, next.seed);
  for (let t = start + TICK_MS; t <= end; t += TICK_MS) step(next, t, config, factory, gear, events);
  next.updatedAt = end;
  return { state: next, events };
}

function step(state: SeaFarmState, t: number, config: SeaFarmConfig, factory: SeafoodFactory, gear: Set<GearEffect>[], events: SeaEvent[]): void {
  const minutes = TICK_MS / MINUTE;
  const tuning = config.tuning;
  const tick = t / TICK_MS;
  const salinity = config.salinity;
  const temperature = salinityAt(config.temperature, t);
  stepSeaWeather(state.weather, t, config.weather, state.seed);
  state.tiles.forEach((tile, index) => {
    if (!tile.built) return;
    const batch = tile.batch;
    const model = factory.create(batch?.speciesId);
    const load = batch && model ? model.load(batch) : 0;
    const oxygenGain = tuning.oxygenRecover + (gear[index].has('aerator') ? tuning.aeratorBonus : 0) - tuning.oxygenPerLoad * load;
    tile.oxygen = clamp(tile.oxygen + oxygenGain * minutes);
    tile.cleanliness = clamp(tile.cleanliness + (batch ? -(tuning.foulBase + tuning.foulPerLoad * load) : tuning.emptyRecover) * minutes);
    if (!batch || !model) return;
    const context: SeafoodStep = {
      t,
      minutes,
      tile: index,
      water: { salinity, temperature, oxygen: tile.oxygen, cleanliness: tile.cleanliness },
      tuning,
      gear: gear[index],
      roll: (salt) => hashRandom(state.seed, tick, index, SEA_SALT + salt),
      events,
    };
    if (!model.step(batch, context)) {
      tile.batch = null;
      events.push({ type: 'batchLost', tile: index, speciesId: batch.speciesId });
    }
  });
  stepTank(state, config, minutes, events);
}

/** Live produce loses freshness in the tank; a lot at 0 is lost. */
function stepTank(state: SeaFarmState, config: SeaFarmConfig, minutes: number, events: SeaEvent[]): void {
  if (state.tank.lots.length === 0) return;
  const loss = (config.tank[state.tank.level] ?? config.tank[0]).freshnessLoss * minutes;
  state.tank.lots = state.tank.lots.filter((lot) => {
    lot.freshness = clamp(lot.freshness - loss);
    if (lot.freshness > 0) return true;
    events.push({ type: 'spoiled', lotId: lot.id, speciesId: lot.speciesId });
    return false;
  });
}
