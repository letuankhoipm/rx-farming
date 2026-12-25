import { AquaConfig, AquaState, RegionConfig, SalinityConfig, StormConfig, StormState } from '../model/aquaculture.types';
import { speciesOf } from './lookup';

export type StormPhase = 'calm' | 'warning' | 'storm';

/** Salinity of a sea region at time `t`: a slow tide around its base. */
export function salinityAt(salinity: SalinityConfig, t: number): number {
  return salinity.base + salinity.amplitude * Math.sin((2 * Math.PI * t) / salinity.periodMs);
}

export function salinityGood(salinity: SalinityConfig, t: number): boolean {
  const value = salinityAt(salinity, t);
  return value >= salinity.good[0] && value <= salinity.good[1];
}

export interface RegionLoad {
  /** Sum of the loads of what is stocked; filter feeders take it down. */
  load: number;
  /** How much filter feeders clean (sum of their loads, as a positive number). */
  filter: number;
  /** Load over the capacity: overcrowding. */
  crowd: number;
}

export function regionLoad(config: AquaConfig, state: AquaState, region: RegionConfig): RegionLoad {
  let load = 0;
  let filter = 0;
  for (const plot of region.plots) {
    const species = speciesOf(config, state.plots[plot.id]?.speciesId ?? null);
    if (!species) continue;
    load += species.load;
    if (species.load < 0) filter -= species.load;
  }
  return { load, filter, crowd: Math.max(0, load - region.capacity) };
}

/**
 * How good the water is for one plot, 0..100: the worse of oxygen and cleanliness in a pond; the plot's own cleanliness
 * at sea, less a penalty while the salinity is outside its band.
 */
export function plotScore(config: AquaConfig, state: AquaState, region: RegionConfig, plotId: string, t: number): number {
  if (region.kind === 'freshwater') {
    const water = state.water[region.id];
    return water ? Math.min(water.oxygen, water.cleanliness) : 100;
  }
  const clean = state.plots[plotId]?.cleanliness ?? 100;
  const penalty = region.salinity && !salinityGood(region.salinity, t) ? config.water.salinityPenalty : 0;
  return Math.max(0, clean - penalty);
}

/** Speed of growth for a water score. */
export function growthFactor(score: number): number {
  if (score >= 60) return 1;
  return score >= 30 ? 0.6 : 0.25;
}

export function stormPhase(storm: StormConfig | undefined, state: StormState | undefined, t: number): StormPhase {
  if (!storm || !state) return 'calm';
  if (state.endsAt !== null) return 'storm';
  return t >= state.nextAt - storm.warnMs ? 'warning' : 'calm';
}
