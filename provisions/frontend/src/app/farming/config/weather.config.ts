import { Weather } from '../model/types';

/** The weather that is a storm: it lasts whole days, floods the soil and kills crops. */
export const STORM_WEATHER: Weather = 'stormy';

export interface StormConfigValues {
  /** Whole days a storm lasts, rolled when it starts. */
  durationDays: { min: number; max: number };
  /** Share (0..1) of each crop type that dies, rolled per type and storm; a crop's `stormDeathRate` replaces it. */
  deathRate: { min: number; max: number };
  /**
   * Real time from the start of the storm to its first death: it has rained hard for a while and the field has stood under
   * water for a few seconds (the renderer floods it after `weather.floodDelayMs`, 10 s). Then the crops die one at a time,
   * `deathGapMs` apart; those still standing when the day ends die in the night.
   */
  firstDeathMs: number;
  deathGapMs: { min: number; max: number };
  /** Energy to put a net over one crop before a storm. */
  coverEnergyCost: number;
}

export const StormConfig: Readonly<StormConfigValues> = {
  durationDays: { min: 1, max: 2 },
  deathRate: { min: 0.1, max: 0.15 },
  firstDeathMs: 15_000,
  deathGapMs: { min: 1200, max: 3500 },
  coverEnergyCost: 1,
};
