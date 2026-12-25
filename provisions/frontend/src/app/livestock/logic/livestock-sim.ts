import { hashRandom } from '@aquaculture/logic/hash-random';
import { AnimalFactory } from '../animals/animal-factory';
import { AnimalStep, clamp } from '../animals/animal';
import { LIVESTOCK_MAX_CATCH_UP_MS, LIVESTOCK_TICK_MS, LIVESTOCK_VERSION } from '../config/livestock.config';
import { LivestockConfig, LivestockEvent, LivestockState, LivestockWeather, PenLevel, PenState, PenType } from '../model/livestock.types';

const MINUTE = 60_000;
/** Keeps the rolls of livestock apart from those of the other farms. */
const LIVESTOCK_SALT = 130_363;

/** The last tick at or before `t`. */
export function alignToLivestockTick(t: number): number {
  return t - (((t % LIVESTOCK_TICK_MS) + LIVESTOCK_TICK_MS) % LIVESTOCK_TICK_MS);
}

/** A new game: no pen yet, the starter supplies in the barn. */
export function createLivestockState(config: LivestockConfig, now: number, seed: number): LivestockState {
  return { version: LIVESTOCK_VERSION, seed: seed | 0, updatedAt: alignToLivestockTick(now), pens: [], inventory: { ...config.starterInventory }, nextPenId: 1, nextAnimalId: 1 };
}

export function penTypeOf(config: LivestockConfig, typeId: string | null | undefined): PenType | undefined {
  return config.pens.find((type) => type.id === typeId);
}

/** The level a pen is at; the first of its type for a level that does not exist. */
export function penLevelOf(config: LivestockConfig, pen: Pick<PenState, 'typeId' | 'level'>): PenLevel {
  const type = penTypeOf(config, pen.typeId);
  if (!type) return { capacity: 0, storage: 0, cost: 0 };
  return type.levels[pen.level] ?? type.levels[0];
}

/** Units of product waiting in a pen. */
export function storageUsed(pen: Pick<PenState, 'storage'>): number {
  return Object.values(pen.storage).reduce((sum, n) => sum + n, 0);
}

export function storageRoom(config: LivestockConfig, pen: PenState): number {
  return Math.max(0, penLevelOf(config, pen).storage - storageUsed(pen));
}

/** Does the tile lie under the pen? */
export function penCovers(config: LivestockConfig, pen: Pick<PenState, 'typeId' | 'x' | 'y'>, x: number, y: number): boolean {
  const type = penTypeOf(config, pen.typeId);
  return !!type && x >= pen.x && y >= pen.y && x < pen.x + type.cols && y < pen.y + type.rows;
}

export function penAt(config: LivestockConfig, state: LivestockState, x: number, y: number): PenState | undefined {
  return state.pens.find((pen) => penCovers(config, pen, x, y));
}

export interface LivestockAdvance {
  state: LivestockState;
  events: LivestockEvent[];
}

/**
 * Runs every tick from the state's last one up to `now` (at most `maxCatchUpMs`), the same ticks whether the game stayed
 * open or the save is brought up to date later. `weather` is the farm's weather for all of them: null (calm) for the time
 * the game was closed, as the farm's own weather does not move then. Returns the same state when no tick is due.
 */
export function advanceLivestock(
  state: LivestockState,
  now: number,
  config: LivestockConfig,
  factory: AnimalFactory = AnimalFactory.default,
  weather: LivestockWeather = null,
  maxCatchUpMs = LIVESTOCK_MAX_CATCH_UP_MS,
): LivestockAdvance {
  const end = alignToLivestockTick(now);
  if (end <= state.updatedAt) return { state, events: [] };
  const next = structuredClone(state);
  const events: LivestockEvent[] = [];
  const start = Math.max(state.updatedAt, end - alignToLivestockTick(maxCatchUpMs));
  for (let t = start + LIVESTOCK_TICK_MS; t <= end; t += LIVESTOCK_TICK_MS) step(next, t, config, factory, weather, events);
  next.updatedAt = end;
  return { state: next, events };
}

function step(state: LivestockState, t: number, config: LivestockConfig, factory: AnimalFactory, weather: LivestockWeather, events: LivestockEvent[]): void {
  const minutes = LIVESTOCK_TICK_MS / MINUTE;
  const tuning = config.tuning;
  const tick = t / LIVESTOCK_TICK_MS;
  for (const pen of state.pens) {
    if (pen.animals.length === 0) continue;
    const wasDirty = pen.cleanliness < tuning.dirtyBelow;
    let dirt = 0;
    for (const animal of pen.animals) dirt += factory.catalog.get(animal.speciesId)?.dirtRate ?? 0;
    pen.cleanliness = clamp(pen.cleanliness - dirt * (weather === 'rainy' ? tuning.rainDirt : 1) * minutes);
    if (!wasDirty && pen.cleanliness < tuning.dirtyBelow) events.push({ type: 'dirty', penId: pen.id });

    let room = storageRoom(config, pen);
    const context: Omit<AnimalStep, 'roll'> = {
      t,
      minutes,
      penId: pen.id,
      pen: { cleanliness: pen.cleanliness, sheltered: pen.sheltered },
      weather,
      tuning,
      store: (itemId, amount) => {
        const fitted = Math.min(room, amount);
        if (fitted <= 0) return 0;
        pen.storage[itemId] = (pen.storage[itemId] ?? 0) + fitted;
        room -= fitted;
        if (room === 0) events.push({ type: 'storageFull', penId: pen.id });
        return fitted;
      },
      events,
    };
    pen.animals = pen.animals.filter((animal) => {
      const model = factory.create(animal.speciesId);
      if (!model) return true;
      const alive = model.step(animal, { ...context, roll: (salt) => hashRandom(state.seed, tick, pen.id, animal.id, LIVESTOCK_SALT + salt) });
      if (!alive) events.push({ type: 'died', penId: pen.id, animalId: animal.id, speciesId: animal.speciesId });
      return alive;
    });
  }
}

/** Dev tools: moves the state's clock back by `ms`, so the next advance runs that much time. */
export function rewindLivestock(state: LivestockState, ms: number): LivestockState {
  return { ...state, updatedAt: state.updatedAt - alignToLivestockTick(Math.max(0, ms)) };
}
