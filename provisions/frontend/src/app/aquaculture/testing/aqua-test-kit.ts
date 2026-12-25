import { AQUA_CONFIG } from '../config/aquaculture.config';
import { ActionContext } from '../logic/aquaculture-actions';
import { createAquaState } from '../logic/aquaculture-sim';
import { AquaConfig, AquaState, PlotState } from '../model/aquaculture.types';

export const MINUTE = 60_000;

/** A start time on a tick. */
export const T0 = 1_700_000_000_000;

export const SEED = 1;

export function newState(config: AquaConfig = AQUA_CONFIG, now = T0): AquaState {
  return createAquaState(config, now, SEED);
}

/** A rich player at `now`. */
export function ctx(now = T0, coins = 100_000, level = 50, config: AquaConfig = AQUA_CONFIG): ActionContext {
  return { config, now, coins, level };
}

/** The state with `plotId` built and holding `speciesId`, fed for a long time unless told otherwise. */
export function withStock(state: AquaState, plotId: string, speciesId: string, changes: Partial<PlotState> = {}): AquaState {
  const plot: PlotState = { ...state.plots[plotId], built: true, speciesId, growth: 0, fedUntil: T0 + 10_000 * MINUTE, sick: false, ...changes };
  return { ...state, plots: { ...state.plots, [plotId]: plot } };
}

/** The config with the storm of Offshore changed. */
export function withStorm(changes: Partial<NonNullable<AquaConfig['regions'][number]['storm']>>): AquaConfig {
  const config = structuredClone(AQUA_CONFIG);
  const offshore = config.regions.find((region) => region.id === 'offshore');
  if (offshore?.storm) Object.assign(offshore.storm, changes);
  return config;
}
