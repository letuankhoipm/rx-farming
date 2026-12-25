import { AquaConfig, PlotConfig, RegionConfig, SpeciesConfig } from '../model/aquaculture.types';

export interface PlotRef {
  region: RegionConfig;
  plot: PlotConfig;
  /** Place of the plot among all plots of the config, for the random rolls. */
  index: number;
}

export function regionOf(config: AquaConfig, regionId: string): RegionConfig | undefined {
  return config.regions.find((region) => region.id === regionId);
}

export function speciesOf(config: AquaConfig, speciesId: string | null): SpeciesConfig | undefined {
  return speciesId === null ? undefined : config.species.find((species) => species.id === speciesId);
}

/** Every plot of the config with its region, in order. */
export function allPlots(config: AquaConfig): PlotRef[] {
  const refs: PlotRef[] = [];
  for (const region of config.regions) for (const plot of region.plots) refs.push({ region, plot, index: refs.length });
  return refs;
}

export function plotOf(config: AquaConfig, plotId: string): PlotRef | undefined {
  return allPlots(config).find((ref) => ref.plot.id === plotId);
}

/** Aerate for fresh water, clean for the sea; land has none. */
export function maintenanceOf(region: RegionConfig): 'aerate' | 'clean' | null {
  if (region.kind === 'freshwater') return 'aerate';
  return region.kind === 'sea' ? 'clean' : null;
}
