import { TICK_MS } from '../../config/aquaculture.config';
import { SEA_FARM_CONFIG } from '../config/sea-farm.config';
import { SEA_WEATHERS, SeaWeather, SeaWeatherConfig, SeaWeatherState } from '../model/sea-farm.types';
import { repairSeaFarmState } from '../persistence/sea-farm-save';
import { FACTORY, MINUTE, newSea, SEED, T0 } from '../testing/sea-test-kit';
import { rewindSeaFarm } from './sea-farm-dev';
import { advanceSeaFarm } from './sea-farm-sim';
import { createSeaWeather, forceSeaWeather, repairSeaWeather, rollSeaWeather, seaSpellMs, seaWeatherOf, stepSeaWeather } from './sea-weather';

const CONFIG = SEA_FARM_CONFIG.weather;

/** The weather of every spell from a new game, `spells` of them. */
function spells(config: SeaWeatherConfig, seed: number, count: number): SeaWeather[] {
  const weather = createSeaWeather(config, seed, T0);
  const seen = [weather.current];
  for (let i = 0; i < count; i++) {
    stepSeaWeather(weather, weather.changesAt, config, seed);
    seen.push(weather.current);
  }
  return seen;
}

describe('sea weather', () => {
  it('starts a new game on the starting weather, with a forecast and a spell of the configured length', () => {
    const weather = createSeaWeather(CONFIG, SEED, T0);
    expect(weather.current).toBe(CONFIG.start);
    expect(SEA_WEATHERS).toContain(weather.next);
    expect(weather.changesAt - T0).toBeGreaterThanOrEqual(CONFIG.spellMinutes.clear.min * MINUTE);
    expect(weather.changesAt - T0).toBeLessThanOrEqual(CONFIG.spellMinutes.clear.max * MINUTE);
    expect(weather.forced).toBeNull();
  });

  it('rolls the same weather for the same seed and spell, and other weather for another seed', () => {
    expect(spells(CONFIG, SEED, 40)).toEqual(spells(CONFIG, SEED, 40));
    expect(spells(CONFIG, SEED, 40)).not.toEqual(spells(CONFIG, SEED + 1, 40));
    expect(seaSpellMs(CONFIG, 'storm', SEED, 3)).toBe(seaSpellMs(CONFIG, 'storm', SEED, 3));
  });

  it('has all three weathers over a long run', () => {
    const seen = new Set(spells(CONFIG, SEED, 200));
    expect([...seen].sort()).toEqual(['clear', 'rain', 'storm']);
  });

  it('never rolls a weather that may not follow', () => {
    const config: SeaWeatherConfig = { ...CONFIG, follows: { clear: { clear: 0, rain: 1, storm: 0 }, rain: { clear: 0, rain: 0, storm: 1 }, storm: { clear: 1, rain: 0, storm: 0 } } };
    expect(spells(config, SEED, 9)).toEqual(['clear', 'rain', 'storm', 'clear', 'rain', 'storm', 'clear', 'rain', 'storm', 'clear']);
    const stuck: SeaWeatherConfig = { ...CONFIG, follows: { ...CONFIG.follows, rain: { clear: 0, rain: 0, storm: 0 } } };
    expect(rollSeaWeather(stuck, 'rain', SEED, 1)).toBe('rain');
  });

  it('keeps the weather until its spell ends, then brings the forecast', () => {
    const weather = createSeaWeather(CONFIG, SEED, T0);
    const forecast = weather.next;
    expect(stepSeaWeather(weather, weather.changesAt - 1, CONFIG, SEED)).toBeFalse();
    expect(weather.count).toBe(0);
    expect(stepSeaWeather(weather, weather.changesAt, CONFIG, SEED)).toBeTrue();
    expect(weather.current).toBe(forecast);
    expect(weather.count).toBe(1);
  });

  it('replays a long gap spell by spell, the same as a game that stayed open', () => {
    const open = createSeaWeather(CONFIG, SEED, T0);
    for (let t = T0; t <= T0 + 6 * 60 * MINUTE; t += TICK_MS) stepSeaWeather(open, t, CONFIG, SEED);
    const later = createSeaWeather(CONFIG, SEED, T0);
    stepSeaWeather(later, T0 + 6 * 60 * MINUTE, CONFIG, SEED);
    expect(later).toEqual(open);
  });

  it('runs inside the farm: a save brought up to date rolls the weather of a farm that stayed open', () => {
    let open = newSea();
    for (let minute = 1; minute <= 90; minute++) open = advanceSeaFarm(open, T0 + minute * MINUTE, SEA_FARM_CONFIG, FACTORY).state;
    const later = advanceSeaFarm(newSea(), T0 + 90 * MINUTE, SEA_FARM_CONFIG, FACTORY).state;
    expect(later.weather).toEqual(open.weather);
    expect(later.weather.count).toBeGreaterThan(0);
  });

  it('skips over the spells of a save older than the catch-up at once', () => {
    const state = newSea();
    const { state: next } = advanceSeaFarm(state, T0 + 30 * 24 * 60 * MINUTE, SEA_FARM_CONFIG, FACTORY);
    expect(next.weather.changesAt).toBeGreaterThan(next.updatedAt);
  });

  it('holds a forced weather whatever the forecast, until it is let go', () => {
    const weather = createSeaWeather(CONFIG, SEED, T0);
    const held = forceSeaWeather(weather, 'storm');
    expect(seaWeatherOf(held)).toBe('storm');
    stepSeaWeather(held, held.changesAt, CONFIG, SEED);
    expect(seaWeatherOf(held)).toBe('storm');
    expect(forceSeaWeather(held, 'storm')).toBe(held);
    expect(seaWeatherOf(forceSeaWeather(held, null))).toBe(held.current);
  });

  it('moves the change of weather back with the dev time skip', () => {
    const state = newSea();
    expect(rewindSeaFarm(state, 10 * MINUTE).weather.changesAt).toBe(state.weather.changesAt - 10 * MINUTE);
  });

  it('is saved with the farm and put back unchanged, forced weather included', () => {
    const state = newSea();
    state.weather = { ...forceSeaWeather(state.weather, 'rain'), count: 4 };
    const saved = JSON.parse(JSON.stringify(state));
    expect(repairSeaFarmState(saved, SEA_FARM_CONFIG, FACTORY, T0, 99).weather).toEqual(state.weather);
  });

  it('gives a save from before the weather the weather of a new game', () => {
    const saved = JSON.parse(JSON.stringify(newSea()));
    delete saved.weather;
    const repaired = repairSeaFarmState(saved, SEA_FARM_CONFIG, FACTORY, T0, SEED);
    expect(repaired.weather).toEqual(createSeaWeather(CONFIG, SEED, T0));
  });

  it('repairs a bad weather part by part', () => {
    const fresh: SeaWeatherState = createSeaWeather(CONFIG, SEED, T0);
    const repaired = repairSeaWeather({ current: 'hail', next: 'storm', changesAt: T0 + 999 * 60 * MINUTE, count: -2, forced: 'fog' }, fresh, CONFIG, T0);
    expect(repaired.current).toBe(fresh.current);
    expect(repaired.next).toBe('storm');
    expect(repaired.changesAt).toBe(T0 + CONFIG.spellMinutes.clear.max * MINUTE);
    expect(repaired.count).toBe(fresh.count);
    expect(repaired.forced).toBeNull();
    expect(repairSeaWeather('nope', fresh, CONFIG, T0)).toBe(fresh);
  });
});
