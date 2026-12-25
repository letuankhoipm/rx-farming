import { AnimalStep } from '../animals/animal';
import { AnimalFactory } from '../animals/animal-factory';
import { LIVESTOCK_CONFIG } from '../config/livestock.config';
import { LivestockContext } from '../logic/livestock-actions';
import { createLivestockState } from '../logic/livestock-sim';
import { LandQuery, LivestockConfig, LivestockState } from '../model/livestock.types';

/** A fixed start time, on a tick. */
export const T0 = 1_700_000_000_000;
export const MINUTE = 60_000;

/** A 20 × 20 map whose middle (5..14) is crop land, like the farm: pens go on the grass around it. */
export function testLand(extraBlocked: (x: number, y: number) => boolean = () => false): LandQuery {
  return { cols: 20, rows: 20, isFree: (x, y) => !(x >= 5 && x < 15 && y >= 5 && y < 15) && !extraBlocked(x, y) };
}

export function testContext(overrides: Partial<LivestockContext> = {}): LivestockContext {
  return { config: LIVESTOCK_CONFIG, factory: AnimalFactory.default, now: T0, coins: 100_000, level: 99, land: testLand(), crops: () => 0, ...overrides };
}

export function newState(config: LivestockConfig = LIVESTOCK_CONFIG): LivestockState {
  return createLivestockState(config, T0, 7);
}

/** A state with one pen of `typeId` at (0, 0) holding `count` young animals of `speciesId`. */
export function stateWithPen(typeId: string, speciesId: string | null, count = 0, ctx: LivestockContext = testContext()): LivestockState {
  const state = newState(ctx.config);
  const species = speciesId ? ctx.factory.create(speciesId) : undefined;
  const animals = Array.from({ length: count }, (_, i) => species!.newAnimal(i + 1, ctx.now));
  return { ...state, pens: [{ id: 1, typeId, x: 0, y: 0, level: 0, cleanliness: 100, sheltered: false, animals, storage: {} }], nextPenId: 2, nextAnimalId: count + 1 };
}

/** One tick of `minutes` for a single animal: clean pen, calm weather, rolls that never hit unless `roll` says so. */
export function stepOf(overrides: Partial<AnimalStep> = {}, config: LivestockConfig = LIVESTOCK_CONFIG): AnimalStep & { stored: Record<string, number> } {
  const stored: Record<string, number> = {};
  return {
    t: T0,
    minutes: 1,
    penId: 1,
    pen: { cleanliness: 100, sheltered: false },
    weather: null,
    tuning: config.tuning,
    store: (itemId, amount) => {
      stored[itemId] = (stored[itemId] ?? 0) + amount;
      return amount;
    },
    roll: () => 0.999,
    events: [],
    stored,
    ...overrides,
  };
}
