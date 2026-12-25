import { AQUA_CONFIG, MAX_CATCH_UP_MS, TICK_MS } from '../config/aquaculture.config';
import { repairAquaState } from '../persistence/aquaculture-save';
import { MINUTE, newState, SEED, T0, withStock, withStorm } from '../testing/aqua-test-kit';
import { regionStorm } from './aquaculture-actions';
import { advance, alignToTick, createAquaState } from './aquaculture-sim';
import { hashRandom } from './hash-random';
import { salinityAt, salinityGood } from './water';

describe('aquaculture simulation', () => {
  it('starts with the free plots built, clean water and the first storm planned', () => {
    const state = newState();
    expect(state.plots['pond-1'].built).toBeTrue();
    expect(state.plots['pond-3'].built).toBeFalse();
    expect(state.water['pond']).toEqual({ oxygen: 100, cleanliness: 100 });
    expect(state.water['sea-bay']).toBeUndefined();
    const storm = state.storms['offshore'];
    expect(storm.endsAt).toBeNull();
    expect(storm.nextAt).toBeGreaterThanOrEqual(T0 + 40 * MINUTE);
    expect(storm.nextAt).toBeLessThanOrEqual(T0 + 90 * MINUTE);
  });

  it('puts the start on a tick', () => {
    expect(createAquaState(AQUA_CONFIG, T0 + 1234, SEED).updatedAt).toBe(T0);
    expect(alignToTick(T0 + TICK_MS - 1)).toBe(T0);
  });

  it('returns the same state while no tick is due, and never changes its input', () => {
    const state = withStock(newState(), 'pond-1', 'tilapia');
    expect(advance(state, T0 + TICK_MS - 1, AQUA_CONFIG).state).toBe(state);
    const copy = structuredClone(state);
    advance(state, T0 + 10 * MINUTE, AQUA_CONFIG);
    expect(state).toEqual(copy);
  });

  it('grows a fed plot at full speed in good water', () => {
    const state = withStock(newState(), 'pond-1', 'tilapia');
    const { state: later } = advance(state, T0 + 10 * MINUTE, AQUA_CONFIG);
    expect(later.plots['pond-1'].growth).toBeCloseTo(0.5, 5);
  });

  it('does not grow a hungry plot', () => {
    const state = withStock(newState(), 'pond-1', 'tilapia', { fedUntil: T0 + 8 * MINUTE });
    const fedPart = advance(state, T0 + 8 * MINUTE, AQUA_CONFIG).state;
    expect(fedPart.plots['pond-1'].growth).toBeCloseTo(0.4, 5);
    const later = advance(fedPart, T0 + 20 * MINUTE, AQUA_CONFIG).state;
    expect(later.plots['pond-1'].growth).toBe(fedPart.plots['pond-1'].growth);
  });

  it('grows filter feeders without feeding, and stops at ready with a ready event', () => {
    const calm = withStorm({ intervalMs: [10_000 * MINUTE, 20_000 * MINUTE] });
    const state = withStock(newState(calm), 'off-rack-1', 'pearl_oyster', { fedUntil: 0 });
    const { state: later, events } = advance(state, T0 + 70 * MINUTE, calm);
    expect(later.plots['off-rack-1'].growth).toBe(1);
    expect(events).toContain({ type: 'ready', regionId: 'offshore', plotId: 'off-rack-1', speciesId: 'pearl_oyster' });
  });

  it('lowers pond oxygen faster when the pond is overcrowded', () => {
    let within = newState();
    within = withStock(withStock(within, 'pond-1', 'tilapia'), 'pond-2', 'tilapia');
    let crowded = within;
    crowded = withStock(withStock(crowded, 'pond-3', 'tilapia'), 'pond-4', 'tilapia');
    const a = advance(within, T0 + 5 * MINUTE, AQUA_CONFIG).state.water['pond'];
    const b = advance(crowded, T0 + 5 * MINUTE, AQUA_CONFIG).state.water['pond'];
    expect(a.oxygen).toBeCloseTo(93, 5);
    expect(b.oxygen).toBeLessThan(a.oxygen - 20);
    expect(b.cleanliness).toBeLessThan(a.cleanliness);
  });

  it('slows the fouling of a fish cage when filter feeders (pearl oysters) are near', () => {
    const alone = withStock(newState(), 'off-cage-1', 'cobia');
    const shared = withStock(alone, 'off-rack-1', 'pearl_oyster');
    const a = advance(alone, T0 + 10 * MINUTE, AQUA_CONFIG).state.plots['off-cage-1'].cleanliness;
    const b = advance(shared, T0 + 10 * MINUTE, AQUA_CONFIG).state.plots['off-cage-1'].cleanliness;
    expect(a).toBeCloseTo(86.8, 5);
    expect(b).toBeCloseTo(90, 5);
  });

  it('lets an empty sea plot clean itself', () => {
    const state = newState();
    state.plots['off-cage-1'].cleanliness = 50;
    expect(advance(state, T0 + 5 * MINUTE, AQUA_CONFIG).state.plots['off-cage-1'].cleanliness).toBeCloseTo(60, 5);
  });

  it('makes a plot in poor water fall sick, and a sick plot stops growing', () => {
    const state = withStock(newState(), 'pond-1', 'tilapia');
    state.water['pond'] = { oxygen: 0, cleanliness: 0 };
    const { state: later, events } = advance(state, T0 + 60 * MINUTE, AQUA_CONFIG);
    expect(later.plots['pond-1'].sick).toBeTrue();
    expect(events.some((event) => event.type === 'fellSick' && event.plotId === 'pond-1')).toBeTrue();
    const growth = later.plots['pond-1'].growth;
    expect(growth).toBeLessThan(1);
    expect(advance(later, T0 + 90 * MINUTE, AQUA_CONFIG).state.plots['pond-1'].growth).toBe(growth);
  });

  it('never makes a plot sick in good water', () => {
    const state = withStock(newState(), 'pond-1', 'tilapia');
    expect(advance(state, T0 + 15 * MINUTE, AQUA_CONFIG).state.plots['pond-1'].sick).toBeFalse();
  });

  it('puts the salinity of the bay out of its band at the top of the tide', () => {
    const salinity = AQUA_CONFIG.regions.find((region) => region.id === 'sea-bay')!.salinity!;
    // A quarter period after a peak of the tide the salinity is at its base, inside the band; at the peak it is above it.
    expect(salinityGood(salinity, 0)).toBeTrue();
    expect(salinityAt(salinity, salinity.periodMs / 4)).toBeCloseTo(36, 5);
    expect(salinityGood(salinity, salinity.periodMs / 4)).toBeFalse();
  });

  it('grows a game left open and a save brought up to the same time the same way (growth continues offline)', () => {
    let state = withStock(newState(), 'pond-1', 'tilapia', { fedUntil: T0 + 20 * MINUTE });
    state = withStock(state, 'off-cage-1', 'cobia', { fedUntil: T0 + 15 * MINUTE });
    state = withStock(state, 'off-rack-1', 'pearl_oyster', { fedUntil: 0 });
    state.water['pond'] = { oxygen: 30, cleanliness: 35 };
    const end = T0 + 3 * 60 * MINUTE;

    let open = state;
    for (let t = T0; t <= end; t += 7_000) open = advance(open, t, AQUA_CONFIG).state;
    open = advance(open, end, AQUA_CONFIG).state;

    const mid = advance(state, T0 + 47 * MINUTE + 3_000, AQUA_CONFIG).state;
    const saved = repairAquaState(JSON.parse(JSON.stringify(mid)), AQUA_CONFIG, T0 + 47 * MINUTE + 3_000, 999);
    const offline = advance(saved, end, AQUA_CONFIG).state;

    expect(offline).toEqual(open);
    expect(offline.storms['offshore'].count).toBeGreaterThan(0);
  });

  it('brings at most the catch-up limit up to date and skips older time (7 days in the game)', () => {
    expect(MAX_CATCH_UP_MS).toBe(7 * 24 * 60 * MINUTE);
    const calm = withStorm({ intervalMs: [60 * 24 * 60 * MINUTE, 61 * 24 * 60 * MINUTE] });
    const state = withStock(newState(calm), 'off-rack-1', 'pearl_oyster');
    const { state: later } = advance(state, T0 + 30 * 24 * 60 * MINUTE, calm, 30 * MINUTE);
    expect(later.updatedAt).toBe(T0 + 30 * 24 * 60 * MINUTE);
    // Pearl oysters take 60 minutes: only the last 30 were run.
    expect(later.plots['off-rack-1'].growth).toBeCloseTo(0.5, 5);
  });

  describe('storms', () => {
    it('announces a storm warnMs ahead', () => {
      const state = newState();
      const storm = AQUA_CONFIG.regions.find((region) => region.id === 'offshore')!.storm!;
      const nextAt = state.storms['offshore'].nextAt;
      expect(regionStorm(AQUA_CONFIG, state, 'offshore', nextAt - storm.warnMs - TICK_MS)).toBe('calm');
      expect(regionStorm(AQUA_CONFIG, state, 'offshore', nextAt - storm.warnMs)).toBe('warning');
      const raging = advance(state, nextAt, AQUA_CONFIG).state;
      expect(regionStorm(AQUA_CONFIG, raging, 'offshore', nextAt)).toBe('storm');
      expect(regionStorm(AQUA_CONFIG, raging, 'pond', nextAt)).toBe('calm');
    });

    it('destroys only the plots that are not reinforced, and uses the reinforcement up', () => {
      const config = withStorm({ lossRate: 1 });
      let state = newState(config);
      state = withStock(state, 'off-cage-1', 'cobia', { reinforced: true });
      state = withStock(state, 'off-rack-1', 'pearl_oyster');
      const nextAt = state.storms['offshore'].nextAt;
      const hit = advance(state, nextAt, config);
      expect(hit.events).toContain({ type: 'stormStarted', regionId: 'offshore' });
      expect(hit.events).toContain({ type: 'batchLost', regionId: 'offshore', plotId: 'off-rack-1', speciesId: 'pearl_oyster' });
      expect(hit.state.plots['off-rack-1'].speciesId).toBeNull();
      expect(hit.state.plots['off-cage-1'].speciesId).toBe('cobia');

      const after = advance(hit.state, nextAt + 3 * MINUTE, config);
      expect(after.events).toContain({ type: 'stormEnded', regionId: 'offshore' });
      expect(after.state.plots['off-cage-1'].reinforced).toBeFalse();
      expect(after.state.storms['offshore']).toEqual(jasmine.objectContaining({ endsAt: null, count: 1 }));
      expect(after.state.storms['offshore'].nextAt).toBeGreaterThanOrEqual(nextAt + 3 * MINUTE + 40 * MINUTE);
    });

    it('spares every plot when the loss rate is 0', () => {
      const config = withStorm({ lossRate: 0 });
      const state = withStock(newState(config), 'off-rack-1', 'pearl_oyster');
      expect(advance(state, state.storms['offshore'].nextAt, config).state.plots['off-rack-1'].speciesId).toBe('pearl_oyster');
    });

    it('stops growth while a storm rages', () => {
      const config = withStorm({ lossRate: 0 });
      const state = withStock(newState(config), 'off-rack-1', 'pearl_oyster');
      const nextAt = state.storms['offshore'].nextAt;
      const start = advance(state, nextAt, config).state;
      const during = advance(start, nextAt + 2 * MINUTE, config).state;
      expect(during.plots['off-rack-1'].growth).toBe(start.plots['off-rack-1'].growth);
    });
  });

  it('rolls stable numbers in [0, 1) from the seed', () => {
    const a = hashRandom(1, 2, 3);
    expect(hashRandom(1, 2, 3)).toBe(a);
    expect(hashRandom(2, 2, 3)).not.toBe(a);
    for (let i = 0; i < 200; i++) {
      const n = hashRandom(7, i);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });
});
