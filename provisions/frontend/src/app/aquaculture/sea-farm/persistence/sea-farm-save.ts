import { TICK_MS } from '../../config/aquaculture.config';
import { alignToTick } from '../../logic/aquaculture-sim';
import { HoldingTank, SeaBatch, SeaFarmConfig, SeaFarmState, SeaTile, TankLot } from '../model/sea-farm.types';
import { createSeaFarmState, emptyTile, isStarterTile, SEA_FARM_VERSION } from '../logic/sea-farm-sim';
import { SeafoodFactory } from '../seafood/seafood-factory';
import { repairSeaWeather } from '../logic/sea-weather';

type Loose = Record<string, unknown>;

function record(value: unknown): Loose | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Loose) : null;
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function between(value: unknown, fallback: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, finite(value, fallback)));
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * A saved sea farm put back in shape, never thrown on: a missing or bad part takes its value of a new game. Tiles past the
 * grid are dropped and missing ones added, unknown species and items are taken out, numbers are bounded and a time in
 * the future is brought back to `now`, and a save from before the weather gets the weather of a new game. Anything that is not
 * a save of this version gives a new game.
 */
export function repairSeaFarmState(data: unknown, config: SeaFarmConfig, factory: SeafoodFactory, now: number, seed: number): SeaFarmState {
  const fresh = createSeaFarmState(config, now, seed);
  const save = record(data);
  if (!save || save['version'] !== SEA_FARM_VERSION) return fresh;
  const updatedAt = Math.min(alignToTick(finite(save['updatedAt'], fresh.updatedAt)), fresh.updatedAt);
  const tiles = Array.isArray(save['tiles']) ? save['tiles'] : [];
  return {
    ...fresh,
    seed: Number.isInteger(save['seed']) ? (save['seed'] as number) : fresh.seed,
    updatedAt,
    tiles: fresh.tiles.map((_, index) => repairTile(tiles[index], isStarterTile(config, index), config, factory, updatedAt)),
    inventory: repairInventory(save['inventory'], config, factory),
    tank: repairTank(save['tank'], config, factory, updatedAt),
    weather: repairSeaWeather(save['weather'], fresh.weather, config.weather, fresh.updatedAt),
  };
}

function repairTile(value: unknown, starter: boolean, config: SeaFarmConfig, factory: SeafoodFactory, updatedAt: number): SeaTile {
  const saved = record(value);
  if (!saved) return emptyTile(starter);
  const built = starter || saved['built'] === true;
  const gear = new Set(config.supplies.filter((supply) => supply.kind === 'equipment').map((supply) => supply.id));
  const equipment = Array.isArray(saved['equipment']) ? saved['equipment'] : [];
  return {
    built,
    batch: built ? repairBatch(saved['batch'], config, factory, updatedAt) : null,
    cleanliness: between(saved['cleanliness'], 100, 0, 100),
    oxygen: between(saved['oxygen'], 100, 0, 100),
    equipment: built ? [...new Set(equipment.filter((id): id is string => typeof id === 'string' && gear.has(id)))] : [],
  };
}

function repairBatch(value: unknown, config: SeaFarmConfig, factory: SeafoodFactory, updatedAt: number): SeaBatch | null {
  const saved = record(value);
  const model = factory.create(typeof saved?.['speciesId'] === 'string' ? (saved['speciesId'] as string) : null);
  const alive = count(saved?.['count']);
  if (!saved || !model || alive === null) return null;
  const fresh = model.newBatch(Math.min(alive, model.maxStock(config.tuning)), updatedAt);
  const traits: Record<string, number> = { ...fresh.traits };
  for (const [key, n] of Object.entries(record(saved['traits']) ?? {})) if (typeof n === 'number' && Number.isFinite(n)) traits[key] = n;
  return {
    ...fresh,
    stocked: Math.max(fresh.count, count(saved['stocked']) ?? fresh.count),
    growth: between(saved['growth'], 0, 0, 1),
    health: between(saved['health'], fresh.health, 0, 100),
    hunger: between(saved['hunger'], 0, 0, 100),
    sick: saved['sick'] === true,
    stockedAt: Math.min(finite(saved['stockedAt'], updatedAt), updatedAt),
    fedAt: Math.min(finite(saved['fedAt'], updatedAt), updatedAt + TICK_MS),
    molts: Math.max(0, Math.floor(finite(saved['molts'], 0))),
    // A soft shell lasts at most one molt past the last tick.
    softUntil: Math.min(Math.max(0, finite(saved['softUntil'], 0)), updatedAt + TICK_MS + 24 * 60 * 60_000),
    traits,
  };
}

function repairInventory(value: unknown, config: SeaFarmConfig, factory: SeafoodFactory): Record<string, number> {
  const saved = record(value) ?? {};
  const known = new Set([...config.supplies.map((supply) => supply.id), ...factory.catalog.all().map((species) => `juvenile:${species.id}`)]);
  const inventory: Record<string, number> = {};
  for (const [key, n] of Object.entries(saved)) {
    const units = count(n);
    if (known.has(key) && units !== null) inventory[key] = units;
  }
  return inventory;
}

function repairTank(value: unknown, config: SeaFarmConfig, factory: SeafoodFactory, updatedAt: number): HoldingTank {
  const saved = record(value) ?? {};
  const level = Number.isInteger(saved['level']) ? Math.min(config.tank.length - 1, Math.max(0, saved['level'] as number)) : 0;
  const lots: TankLot[] = [];
  for (const entry of Array.isArray(saved['lots']) ? saved['lots'] : []) {
    const lot = record(entry);
    const units = count(lot?.['count']);
    const id = count(lot?.['id']);
    if (!lot || units === null || id === null || !factory.catalog.get(lot['speciesId'] as string)) continue;
    if (lots.some((other) => other.id === id)) continue;
    const grade = typeof lot['grade'] === 'string' && lot['grade'] in config.grades ? lot['grade'] : 'B';
    const freshness = between(lot['freshness'], 0, 0, 100);
    if (freshness > 0) lots.push({ id, speciesId: lot['speciesId'] as string, count: units, grade, harvestedAt: Math.min(finite(lot['harvestedAt'], updatedAt), updatedAt), freshness });
  }
  const nextLotId = Math.max(count(saved['nextLotId']) ?? 1, ...lots.map((lot) => lot.id + 1));
  return { level, lots, nextLotId };
}
