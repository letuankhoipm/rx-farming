export interface PestConfigValues {
  /** Chance per day (0..1) that pests settle on a living crop, before the season's `pestRate`. */
  spawnChance: number;
  /** Growth factor of an infested crop. */
  growthRate: number;
  /** Days a crop withstands pests; it withers on the day after. */
  daysToWither: number;
  /** Energy to pick the pests off one crop. */
  removeEnergyCost: number;
}

export const PestConfig: Readonly<PestConfigValues> = {
  spawnChance: 0.03,
  growthRate: 0.5,
  daysToWither: 4,
  removeEnergyCost: 1,
};
