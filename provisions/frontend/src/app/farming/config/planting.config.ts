export interface PlantingConfigValues {
  tillEnergyCost: number;
  plantEnergyCost: number;
  clearEnergyCost: number;
  defaultMaxWitherDays: number;
}

export const PlantingConfig: Readonly<PlantingConfigValues> = {
  tillEnergyCost: 2,
  plantEnergyCost: 1,
  clearEnergyCost: 1,
  defaultMaxWitherDays: 3,
};
