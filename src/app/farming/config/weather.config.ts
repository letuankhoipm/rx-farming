import { Weather } from '../model/types';

/** The weather that is a storm: it lasts whole days, floods the soil and kills crops. */
export const STORM_WEATHER: Weather = 'stormy';

export interface StormConfigValues {
  /** Whole days a storm lasts, rolled when it starts. */
  durationDays: { min: number; max: number };
  /** Share (0..1) of each crop type that dies, rolled per type and storm; a crop's `stormDeathRate` replaces it. */
  deathRate: { min: number; max: number };
  /** Energy to put a net over one crop before a storm. */
  coverEnergyCost: number;
}

export const StormConfig: Readonly<StormConfigValues> = {
  durationDays: { min: 1, max: 2 },
  deathRate: { min: 0.1, max: 0.15 },
  coverEnergyCost: 1,
};
