import { AQUA_CONFIG, TICK_MS } from '../config/aquaculture.config';
import { createAquaState } from '../logic/aquaculture-sim';
import { MINUTE, newState, SEED, T0, withStock } from '../testing/aqua-test-kit';
import { repairAquaState } from './aquaculture-save';

describe('repairAquaState', () => {
  it('starts a new game from anything that is not a save of this version', () => {
    const fresh = createAquaState(AQUA_CONFIG, T0, 42);
    for (const data of [null, undefined, 'x', 3, [], {}, { version: 2 }]) {
      expect(repairAquaState(data, AQUA_CONFIG, T0, 42)).toEqual(fresh);
    }
  });

  it('gives back a good save as it was', () => {
    let state = withStock(newState(), 'pond-1', 'tilapia', { growth: 0.4, fedUntil: T0 + 3 * MINUTE, sick: true });
    state = { ...state, unlocked: ['offshore'], catch: { tilapia: 3 }, juveniles: { cobia: 2 } };
    expect(repairAquaState(JSON.parse(JSON.stringify(state)), AQUA_CONFIG, T0, 99)).toEqual(state);
  });

  it('repairs a save with unknown plots, species or regions, or bad numbers', () => {
    const state = JSON.parse(JSON.stringify(newState())) as Record<string, any>;
    state['seed'] = 'nope';
    state['unlocked'] = ['offshore', 'offshore', 'pond', 'moon', 7];
    state['plots']['ghost'] = { built: true, speciesId: 'tilapia' };
    state['plots']['pond-1'] = { built: true, speciesId: 'cobia', growth: 0.5 };
    state['plots']['pond-2'] = { speciesId: 'tilapia', growth: 7, cleanliness: -20, fedUntil: 'soon', sick: 'yes' };
    state['plots']['pond-3'] = { built: 'yes', speciesId: 'tilapia' };
    state['plots']['off-cage-1'] = 'broken';
    state['water']['pond'] = { oxygen: 400, cleanliness: 'muddy' };
    state['catch'] = { tilapia: 2.5, shrimp: -1, cobia: 4, whale: 9 };
    state['storms']['offshore'] = { nextAt: 'later', endsAt: null, count: 0 };

    const repaired = repairAquaState(state, AQUA_CONFIG, T0, 5);
    expect(repaired.seed).toBe(5);
    expect(repaired.unlocked).toEqual(['offshore']);
    expect(repaired.plots['ghost']).toBeUndefined();
    expect(repaired.plots['pond-1']).toEqual(jasmine.objectContaining({ built: true, speciesId: null, growth: 0 }));
    expect(repaired.plots['pond-2']).toEqual(jasmine.objectContaining({ speciesId: 'tilapia', growth: 1, cleanliness: 0, fedUntil: 0, sick: false }));
    expect(repaired.plots['pond-3']).toEqual(jasmine.objectContaining({ built: false, speciesId: null }));
    expect(repaired.plots['off-cage-1']).toEqual(createAquaState(AQUA_CONFIG, T0, 5).plots['off-cage-1']);
    expect(repaired.water['pond']).toEqual({ oxygen: 100, cleanliness: 100 });
    expect(repaired.catch).toEqual({ cobia: 4 });
    expect(repaired.storms['offshore']).toEqual(createAquaState(AQUA_CONFIG, T0, 5).storms['offshore']);
  });

  it('adds the plots of a config that grew since the save', () => {
    const state = JSON.parse(JSON.stringify(newState())) as Record<string, any>;
    delete state['plots']['pond-4'];
    delete state['storms'];
    const repaired = repairAquaState(state, AQUA_CONFIG, T0, SEED);
    expect(repaired.plots['pond-4']).toEqual(jasmine.objectContaining({ built: false, speciesId: null }));
    expect(repaired.storms['offshore']).toBeDefined();
  });

  it('brings a time in the future back to now, and a feeding back within its length', () => {
    const state = withStock(newState(), 'pond-1', 'tilapia', { fedUntil: T0 + 999 * MINUTE });
    const future = { ...JSON.parse(JSON.stringify(state)), updatedAt: T0 + 60 * MINUTE };
    const repaired = repairAquaState(future, AQUA_CONFIG, T0 + 7 * TICK_MS + 1, SEED);
    expect(repaired.updatedAt).toBe(T0 + 7 * TICK_MS);
    expect(repaired.plots['pond-1'].fedUntil).toBe(T0 + 7 * TICK_MS + TICK_MS + 8 * MINUTE);
  });

  it('keeps a storm in progress and drops one that ends before it starts', () => {
    const state = JSON.parse(JSON.stringify(newState())) as Record<string, any>;
    state['storms']['offshore'] = { nextAt: T0, endsAt: T0 + MINUTE, count: 3 };
    expect(repairAquaState(state, AQUA_CONFIG, T0, SEED).storms['offshore']).toEqual({ nextAt: T0, endsAt: T0 + MINUTE, count: 3 });
    state['storms']['offshore'] = { nextAt: T0, endsAt: T0 - MINUTE, count: 3 };
    expect(repairAquaState(state, AQUA_CONFIG, T0, SEED).storms['offshore'].count).toBe(0);
  });

  it('keeps the seed stock owned, drops unknown species and bad counts, and reads a save made before the Aqua Store', () => {
    const saved = JSON.parse(JSON.stringify(newState())) as Record<string, unknown>;
    saved['juveniles'] = { tilapia: 2, nope: 4, shrimp: -1, cobia: 1.5 };
    expect(repairAquaState(saved, AQUA_CONFIG, T0, SEED).juveniles).toEqual({ tilapia: 2 });
    delete saved['juveniles'];
    expect(repairAquaState(saved, AQUA_CONFIG, T0, SEED).juveniles).toEqual({});
  });
});
