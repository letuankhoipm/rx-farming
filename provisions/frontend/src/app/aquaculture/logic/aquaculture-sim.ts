import { MAX_CATCH_UP_MS, TICK_MS } from '../config/aquaculture.config';
import { AquaConfig, AquaEvent, AquaState, PlotState, RegionConfig, StormConfig, StormState } from '../model/aquaculture.types';
import { hashRandom } from './hash-random';
import { allPlots, PlotRef, speciesOf } from './lookup';
import { growthFactor, plotScore, regionLoad } from './water';

const MINUTE = 60_000;
/** Growth this close to 1 is ready: adding up ticks leaves rounding dust. */
const READY_AT = 1 - 1e-9;
/** Keeps the storm rolls apart from the plot rolls. */
const STORM_SALT = 7919;

/** The tick at or before `t`. */
export function alignToTick(t: number): number {
  return t - (((t % TICK_MS) + TICK_MS) % TICK_MS);
}

export function emptyPlot(built: boolean): PlotState {
  return { built, speciesId: null, growth: 0, fedUntil: 0, sick: false, cleanliness: 100, reinforced: false };
}

/** When the storm after storm number `count` starts, counted from `from`. */
export function nextStormAt(storm: StormConfig, seed: number, regionIndex: number, count: number, from: number): number {
  const [min, max] = storm.intervalMs;
  return alignToTick(from + min + Math.floor(hashRandom(seed, STORM_SALT, regionIndex, count) * (max - min)));
}

/** A new game: every plot that costs nothing is built and empty, the water is clean, the first storms are planned. */
export function createAquaState(config: AquaConfig, now: number, seed: number): AquaState {
  const updatedAt = alignToTick(now);
  const state: AquaState = { version: 1, seed: seed | 0, updatedAt, unlocked: [], plots: {}, water: {}, catch: {}, juveniles: {}, storms: {} };
  config.regions.forEach((region, index) => {
    for (const plot of region.plots) state.plots[plot.id] = emptyPlot(plot.buildCost === 0);
    if (region.kind === 'freshwater') state.water[region.id] = { oxygen: 100, cleanliness: 100 };
    if (region.storm) state.storms[region.id] = { nextAt: nextStormAt(region.storm, state.seed, index, 0, updatedAt), endsAt: null, count: 0 };
  });
  return state;
}

export interface AdvanceResult {
  state: AquaState;
  events: AquaEvent[];
}

/** A region with its plots, worked out once per `advance`. */
interface RegionRun {
  region: RegionConfig;
  index: number;
  plots: PlotRef[];
}

/**
 * Runs every tick from the state's last one up to `now` (at most `maxCatchUpMs`; older time is skipped). Returns the
 * same state when no tick is due, else a new one: the input is never changed.
 */
export function advance(state: AquaState, now: number, config: AquaConfig, maxCatchUpMs = MAX_CATCH_UP_MS): AdvanceResult {
  const end = alignToTick(now);
  if (end <= state.updatedAt) return { state, events: [] };
  const next = structuredClone(state);
  const events: AquaEvent[] = [];
  const start = Math.max(state.updatedAt, end - alignToTick(maxCatchUpMs));
  const plots = allPlots(config);
  const runs: RegionRun[] = config.regions
    .map((region, index) => ({ region, index, plots: plots.filter((ref) => ref.region === region) }))
    .filter((run) => run.plots.length > 0);
  for (let t = start + TICK_MS; t <= end; t += TICK_MS) step(next, t, config, runs, events);
  next.updatedAt = end;
  return { state: next, events };
}

function step(state: AquaState, t: number, config: AquaConfig, runs: RegionRun[], events: AquaEvent[]): void {
  const minutes = TICK_MS / MINUTE;
  for (const { region, index, plots } of runs) {
    const stormy = region.storm ? stepStorm(state, region, region.storm, index, t, events) : false;
    stepWater(state, config, region, minutes);
    for (const ref of plots) stepPlot(state, config, ref, t, minutes, stormy, events);
  }
}

/** Starts or ends the storm of a region; returns whether one is raging after this tick. */
function stepStorm(state: AquaState, region: RegionConfig, storm: StormConfig, regionIndex: number, t: number, events: AquaEvent[]): boolean {
  const current: StormState | undefined = state.storms[region.id];
  if (!current) return false;
  if (current.endsAt === null && t >= current.nextAt) {
    current.endsAt = current.nextAt + storm.durationMs;
    events.push({ type: 'stormStarted', regionId: region.id });
    region.plots.forEach((plot, plotIndex) => {
      const ref = state.plots[plot.id];
      if (!ref?.speciesId || ref.reinforced) return;
      if (hashRandom(state.seed, STORM_SALT + 1, regionIndex, current.count, plotIndex) < storm.lossRate) {
        events.push({ type: 'batchLost', regionId: region.id, plotId: plot.id, speciesId: ref.speciesId });
        state.plots[plot.id] = { ...emptyPlot(true), cleanliness: ref.cleanliness };
      }
    });
  }
  if (current.endsAt !== null && t >= current.endsAt) {
    const ended = current.endsAt;
    current.count += 1;
    current.endsAt = null;
    current.nextAt = nextStormAt(storm, state.seed, regionIndex, current.count, ended);
    for (const plot of region.plots) if (state.plots[plot.id]) state.plots[plot.id].reinforced = false;
    events.push({ type: 'stormEnded', regionId: region.id });
  }
  return current.endsAt !== null;
}

function clamp(value: number): number {
  return Math.min(100, Math.max(0, value));
}

/** Pond water follows its stock; each sea plot fouls, and filter feeders of the region clean them all. */
function stepWater(state: AquaState, config: AquaConfig, region: RegionConfig, minutes: number): void {
  const tuning = config.water;
  const { load, filter, crowd } = regionLoad(config, state, region);
  if (region.kind === 'freshwater') {
    const water = state.water[region.id];
    if (!water) return;
    const stock = Math.max(0, load);
    water.oxygen = clamp(water.oxygen + (tuning.pondOxygenRecover - tuning.pondOxygenPerLoad * stock - tuning.crowdRate * crowd) * minutes);
    water.cleanliness = clamp(water.cleanliness + (tuning.pondCleanRecover - tuning.pondCleanPerLoad * stock - tuning.crowdRate * crowd) * minutes);
    return;
  }
  for (const plot of region.plots) {
    const ref = state.plots[plot.id];
    if (!ref?.built) continue;
    const species = speciesOf(config, ref.speciesId);
    const change = species
      ? -tuning.seaFoulBase - tuning.seaFoulPerLoad * Math.max(0, species.load) - tuning.crowdRate * crowd + tuning.seaFilterClean * filter
      : tuning.seaEmptyRecover;
    ref.cleanliness = clamp(ref.cleanliness + change * minutes);
  }
}

function stepPlot(state: AquaState, config: AquaConfig, ref: PlotRef, t: number, minutes: number, stormy: boolean, events: AquaEvent[]): void {
  const plot = state.plots[ref.plot.id];
  const species = speciesOf(config, plot?.speciesId ?? null);
  if (!plot || !species || plot.growth >= 1 || plot.sick || stormy) return;
  const hungry = species.feedLastsMs !== null && t > plot.fedUntil;
  if (hungry) return;
  const score = plotScore(config, state, ref.region, ref.plot.id, t);
  plot.growth = plot.growth + (minutes * MINUTE * growthFactor(score)) / species.growthMs;
  if (plot.growth >= READY_AT) {
    plot.growth = 1;
    events.push({ type: 'ready', regionId: ref.region.id, plotId: ref.plot.id, speciesId: species.id });
    return;
  }
  const tuning = config.water;
  if (score < tuning.sickBelow) {
    const perMinute = tuning.sickPerMinute * (1 - score / tuning.sickBelow);
    const chance = 1 - Math.pow(1 - perMinute, minutes);
    if (hashRandom(state.seed, t / TICK_MS, ref.index) < chance) {
      plot.sick = true;
      events.push({ type: 'fellSick', regionId: ref.region.id, plotId: ref.plot.id, speciesId: species.id });
    }
  }
}
