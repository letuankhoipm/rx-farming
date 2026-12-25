import { AnimalFactory } from '../animals/animal-factory';
import { LIVESTOCK_CONFIG, LIVESTOCK_TICK_MS } from '../config/livestock.config';
import { LivestockConfig, LivestockState } from '../model/livestock.types';
import { MINUTE, newState, stateWithPen, T0 } from '../testing/livestock-test-kit';
import { advanceLivestock, alignToLivestockTick, createLivestockState, penAt, storageUsed } from './livestock-sim';

const factory = AnimalFactory.default;

/** Advances minute by minute, feeding every animal each minute, so hunger never gets in the way. */
function runFed(state: LivestockState, minutes: number, config: LivestockConfig = LIVESTOCK_CONFIG): LivestockState {
  let current = state;
  for (let minute = 1; minute <= minutes; minute++) {
    current = advanceLivestock(current, current.updatedAt + MINUTE, config, factory).state;
    for (const pen of current.pens) for (const animal of pen.animals) animal.hunger = 0;
  }
  return current;
}

describe('livestock-sim', () => {
  it('starts a new game with no pen and the starter supplies in the barn', () => {
    const state = createLivestockState(LIVESTOCK_CONFIG, T0 + 1234, 9);
    expect(state.pens).toEqual([]);
    expect(state.inventory).toEqual(LIVESTOCK_CONFIG.starterInventory);
    expect(state.updatedAt).toBe(alignToLivestockTick(T0 + 1234));
  });

  it('returns the same state when no tick is due', () => {
    const state = newState();
    expect(advanceLivestock(state, state.updatedAt + LIVESTOCK_TICK_MS - 1, LIVESTOCK_CONFIG).state).toBe(state);
  });

  it('dirties a pen with its animals, faster in the rain', () => {
    const calm = advanceLivestock(stateWithPen('pig_pen', 'pig', 2), T0 + 5 * MINUTE, LIVESTOCK_CONFIG, factory, 'sunny').state;
    const rain = advanceLivestock(stateWithPen('pig_pen', 'pig', 2), T0 + 5 * MINUTE, LIVESTOCK_CONFIG, factory, 'rainy').state;
    const lost = 100 - calm.pens[0].cleanliness;
    expect(lost).toBeCloseTo(2 * factory.catalog.get('pig')!.dirtRate * 5, 6);
    expect(100 - rain.pens[0].cleanliness).toBeCloseTo(lost * LIVESTOCK_CONFIG.tuning.rainDirt, 6);
    // An empty pen stays clean.
    expect(advanceLivestock(stateWithPen('pig_pen', null), T0 + 5 * MINUTE, LIVESTOCK_CONFIG).state.pens[0].cleanliness).toBe(100);
  });

  it('loses an animal whose health runs out', () => {
    const state = stateWithPen('chicken_coop', 'chicken', 2);
    state.pens[0].animals[0].health = 2;
    state.pens[0].animals[0].hunger = 100;
    const { state: next, events } = advanceLivestock(state, T0 + MINUTE, LIVESTOCK_CONFIG, factory);
    expect(next.pens[0].animals.map((animal) => animal.id)).toEqual([2]);
    expect(events).toContain({ type: 'died', penId: 1, animalId: 1, speciesId: 'chicken' });
  });

  it('stops production at the storage limit, also while the game is closed', () => {
    const state = stateWithPen('chicken_coop', 'chicken', 4);
    for (const animal of state.pens[0].animals) animal.growth = 1;
    const limit = LIVESTOCK_CONFIG.pens.find((type) => type.id === 'chicken_coop')!.levels[0].storage;
    // Open, fed every minute.
    const open = runFed(state, 60);
    expect(storageUsed(open.pens[0])).toBe(limit);
    // Closed for a day: the hens starve before long, but what they laid still stops at the limit.
    const { state: closed, events } = advanceLivestock(state, T0 + 24 * 60 * MINUTE, LIVESTOCK_CONFIG, factory);
    expect(storageUsed(closed.pens[0])).toBeLessThanOrEqual(limit);
    expect(events.filter((event) => event.type === 'storageFull').length).toBeLessThanOrEqual(1);
  });

  it('keeps producing while the game is closed, as if it had stayed open', () => {
    const state = stateWithPen('chicken_coop', 'chicken', 2);
    for (const animal of state.pens[0].animals) animal.growth = 1;
    const stepwise = [1, 2, 3, 4, 5, 6].reduce((current, minute) => advanceLivestock(current, T0 + minute * MINUTE, LIVESTOCK_CONFIG, factory).state, state);
    const atOnce = advanceLivestock(state, T0 + 6 * MINUTE, LIVESTOCK_CONFIG, factory).state;
    expect(atOnce).toEqual(stepwise);
    expect(storageUsed(atOnce.pens[0])).toBeGreaterThan(0);
  });

  it('hurts animals left out in a storm, and spares sheltered ones', () => {
    const state = stateWithPen('cow_barn', 'cow', 1);
    state.pens.push({ ...structuredClone(state.pens[0]), id: 2, x: 10, sheltered: true, animals: [{ ...state.pens[0].animals[0], id: 2 }] });
    const next = advanceLivestock(state, T0 + 2 * MINUTE, LIVESTOCK_CONFIG, factory, 'stormy').state;
    expect(next.pens[0].animals[0].health).toBeLessThan(100);
    expect(next.pens[1].animals[0].health).toBe(100);
  });

  it('finds the pen under a tile', () => {
    const state = stateWithPen('sheep_pen', null);
    expect(penAt(LIVESTOCK_CONFIG, state, 3, 2)?.id).toBe(1);
    expect(penAt(LIVESTOCK_CONFIG, state, 4, 0)).toBeUndefined();
    expect(penAt(LIVESTOCK_CONFIG, state, 0, 3)).toBeUndefined();
  });
});
