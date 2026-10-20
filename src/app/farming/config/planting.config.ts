export interface PlantingConfigValues {
  tillEnergyCost: number;
  plantEnergyCost: number;
  waterEnergyCost: number;
  clearEnergyCost: number;
  daysPerSeason: number;
  defaultMaxWitherDays: number;
}

export const PlantingConfig: Readonly<PlantingConfigValues> = {
  tillEnergyCost: 2,
  plantEnergyCost: 1,
  waterEnergyCost: 1,
  clearEnergyCost: 1,
  daysPerSeason: 28,
  defaultMaxWitherDays: 3,
};
