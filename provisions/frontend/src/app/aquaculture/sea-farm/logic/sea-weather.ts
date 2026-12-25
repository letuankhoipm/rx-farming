import { hashRandom } from '../../logic/hash-random';
import { SEA_WEATHERS, SeaWeather, SeaWeatherConfig, SeaWeatherState } from '../model/sea-farm.types';

const MINUTE = 60_000;
/** Keeps the weather rolls apart from those of the tiles. */
const WEATHER_SALT = 7_919;
/** A save further behind than this many spells starts a new spell at once instead of replaying them all. */
const MAX_SPELLS = 10_000;

/**
 * The weather of the Sea bay, the way the farm's weather works (RXF-005, RXF-011) but without seasons: one weather at a
 * time, the next one known ahead (the forecast), each spell lasting a few minutes of play. Pure and stateless in its
 * rolls: spell `n` follows spell `n - 1` through `follows`, rolled from the save's seed and `n` with `hashRandom`, so a
 * save brought up to date later rolls exactly the weather of a game that stayed open. It changes the look of the bay
 * only, never the farm.
 */

/** How long spell number `count` of `weather` lasts, in ms. */
export function seaSpellMs(config: SeaWeatherConfig, weather: SeaWeather, seed: number, count: number): number {
  const { min, max } = config.spellMinutes[weather];
  return Math.max(MINUTE, Math.round((min + hashRandom(seed, WEATHER_SALT, count, 1) * (max - min)) * MINUTE));
}

/** The weather of spell number `count`, after a spell of `after`. */
export function rollSeaWeather(config: SeaWeatherConfig, after: SeaWeather, seed: number, count: number): SeaWeather {
  const weights = config.follows[after];
  const weight = (weather: SeaWeather) => Math.max(0, weights?.[weather] ?? 0);
  const total = SEA_WEATHERS.reduce((sum, weather) => sum + weight(weather), 0);
  if (total <= 0) return after;
  let roll = hashRandom(seed, WEATHER_SALT, count, 2) * total;
  for (const weather of SEA_WEATHERS) {
    roll -= weight(weather);
    if (roll < 0) return weather;
  }
  return after;
}

/** The weather of a new game: the starting weather, its forecast and when it changes. */
export function createSeaWeather(config: SeaWeatherConfig, seed: number, now: number): SeaWeatherState {
  const current = config.start;
  return { current, next: rollSeaWeather(config, current, seed, 1), changesAt: now + seaSpellMs(config, current, seed, 0), count: 0, forced: null };
}

/** The weather the bay shows: the one forced by the dev tools, else the spell of now. */
export function seaWeatherOf(state: SeaWeatherState): SeaWeather {
  return state.forced ?? state.current;
}

/** Runs the spells that ended by time `t`, changing `state` in place. Returns whether the weather changed. */
export function stepSeaWeather(state: SeaWeatherState, t: number, config: SeaWeatherConfig, seed: number): boolean {
  if (t < state.changesAt) return false;
  for (let spells = 0; t >= state.changesAt && spells < MAX_SPELLS; spells++) {
    state.count += 1;
    state.current = state.next;
    state.changesAt += seaSpellMs(config, state.current, seed, state.count);
    state.next = rollSeaWeather(config, state.current, seed, state.count + 1);
  }
  if (t >= state.changesAt) state.changesAt = t + seaSpellMs(config, state.current, seed, state.count);
  return true;
}

/** Dev tools: holds `weather` until it is let go (null). Returns the same object when nothing changes. */
export function forceSeaWeather(state: SeaWeatherState, weather: SeaWeather | null): SeaWeatherState {
  return state.forced === weather ? state : { ...state, forced: weather };
}

export function isSeaWeather(value: unknown): value is SeaWeather {
  return typeof value === 'string' && (SEA_WEATHERS as readonly string[]).includes(value);
}

/**
 * A saved weather put back in shape, never thrown on: a bad part takes the value of `fresh`, an unknown weather is
 * dropped, and a change further ahead than the longest spell is brought back to `now`.
 */
export function repairSeaWeather(value: unknown, fresh: SeaWeatherState, config: SeaWeatherConfig, now: number): SeaWeatherState {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return fresh;
  const saved = value as Record<string, unknown>;
  const current = isSeaWeather(saved['current']) ? saved['current'] : fresh.current;
  const next = isSeaWeather(saved['next']) ? saved['next'] : fresh.next;
  const longest = Math.max(...SEA_WEATHERS.map((weather) => config.spellMinutes[weather].max)) * MINUTE;
  const at = saved['changesAt'];
  const changesAt = typeof at === 'number' && Number.isFinite(at) ? Math.min(at, now + longest) : fresh.changesAt;
  const count = Number.isInteger(saved['count']) && (saved['count'] as number) >= 0 ? (saved['count'] as number) : fresh.count;
  const forced = isSeaWeather(saved['forced']) ? saved['forced'] : null;
  return { current, next, changesAt, count, forced };
}
