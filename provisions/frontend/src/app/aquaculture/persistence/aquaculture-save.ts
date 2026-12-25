import { TICK_MS } from '../config/aquaculture.config';
import { AquaConfig, AquaState, PlotState, StormState, WaterState } from '../model/aquaculture.types';
import { alignToTick, createAquaState, emptyPlot } from '../logic/aquaculture-sim';
import { speciesOf } from '../logic/lookup';

export const AQUA_SAVE_VERSION = 1;

type Loose = Record<string, unknown>;

function record(value: unknown): Loose | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Loose) : null;
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function percent(value: unknown, fallback: number): number {
  return Math.min(100, Math.max(0, finite(value, fallback)));
}

/**
 * A saved state put back in shape for `config`, never thrown on: a missing or bad part takes its value of a new game.
 * Plots and regions the config no longer has are dropped, new ones are added; a species a plot may no longer keep is
 * taken out; numbers are bounded; a time in the future is brought back to `now`. Returns a new game for anything that is
 * not a save of this version.
 */
export function repairAquaState(data: unknown, config: AquaConfig, now: number, seed: number): AquaState {
  const fresh = createAquaState(config, now, seed);
  const save = record(data);
  if (!save || save['version'] !== AQUA_SAVE_VERSION) return fresh;
  const updatedAt = Math.min(alignToTick(finite(save['updatedAt'], fresh.updatedAt)), fresh.updatedAt);
  const state: AquaState = { ...fresh, seed: Number.isInteger(save['seed']) ? (save['seed'] as number) : fresh.seed, updatedAt };

  const unlockable = new Set(config.regions.filter((region) => region.unlock).map((region) => region.id));
  const unlocked = Array.isArray(save['unlocked']) ? save['unlocked'] : [];
  state.unlocked = [...new Set(unlocked.filter((id): id is string => typeof id === 'string' && unlockable.has(id)))];

  const plots = record(save['plots']) ?? {};
  for (const region of config.regions) {
    for (const plot of region.plots) state.plots[plot.id] = repairPlot(plots[plot.id], plot.buildCost === 0, plot.species, config, updatedAt);
  }

  const water = record(save['water']) ?? {};
  for (const id of Object.keys(state.water)) state.water[id] = repairWater(water[id]);

  const caught = record(save['catch']) ?? {};
  state.catch = {};
  for (const species of config.species) {
    const n = caught[species.id];
    if (typeof n === 'number' && Number.isInteger(n) && n > 0) state.catch[species.id] = n;
  }

  const owned = record(save['juveniles']) ?? {};
  state.juveniles = {};
  for (const species of config.species) {
    const n = owned[species.id];
    if (typeof n === 'number' && Number.isInteger(n) && n > 0) state.juveniles[species.id] = n;
  }

  const storms = record(save['storms']) ?? {};
  for (const id of Object.keys(state.storms)) state.storms[id] = repairStorm(storms[id], state.storms[id]);
  return state;
}

function repairPlot(value: unknown, builtFromStart: boolean, allowed: string[], config: AquaConfig, updatedAt: number): PlotState {
  const saved = record(value);
  if (!saved) return emptyPlot(builtFromStart);
  const built = builtFromStart || saved['built'] === true;
  const plot: PlotState = {
    built,
    speciesId: null,
    growth: 0,
    fedUntil: 0,
    sick: false,
    cleanliness: percent(saved['cleanliness'], 100),
    reinforced: false,
  };
  const speciesId = typeof saved['speciesId'] === 'string' ? saved['speciesId'] : null;
  if (!built || !speciesId || !allowed.includes(speciesId) || !speciesOf(config, speciesId)) return plot;
  return {
    ...plot,
    speciesId,
    growth: Math.min(1, Math.max(0, finite(saved['growth'], 0))),
    // A feeding given after the last tick lasts at most one tick past it.
    fedUntil: Math.min(finite(saved['fedUntil'], 0), updatedAt + TICK_MS + (speciesOf(config, speciesId)?.feedLastsMs ?? 0)),
    sick: saved['sick'] === true,
    reinforced: saved['reinforced'] === true,
  };
}

function repairWater(value: unknown): WaterState {
  const saved = record(value) ?? {};
  return { oxygen: percent(saved['oxygen'], 100), cleanliness: percent(saved['cleanliness'], 100) };
}

function repairStorm(value: unknown, fresh: StormState): StormState {
  const saved = record(value);
  if (!saved) return fresh;
  const nextAt = finite(saved['nextAt'], NaN);
  const endsAt = saved['endsAt'] === null ? null : finite(saved['endsAt'], NaN);
  const count = saved['count'];
  if (!Number.isFinite(nextAt) || (endsAt !== null && (!Number.isFinite(endsAt) || endsAt < nextAt)) || !Number.isInteger(count) || (count as number) < 0) return fresh;
  return { nextAt, endsAt, count: count as number };
}
