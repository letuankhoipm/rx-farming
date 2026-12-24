import { Weather } from '../model/types';

/** Real time between two automatic waterings. */
export const WATER_INTERVAL_MS = 20_000;

export interface EnvironmentConfigValues {
  waterIntervalMs: number;
  /** Weathers that water the field themselves; the automatic watering is paused meanwhile. */
  rainWeathers: readonly Weather[];
  /** Rain waters this many times as often as the automatic watering. */
  rainWateringRate: number;
  /** Days of growth a watered crop gains from a day on which it rained, however briefly. */
  rainGrowthDays: number;
  /** In-game minutes since midnight. A new day starts at `dayStartMinute`; night runs from `nightStartMinute` until then. */
  dayStartMinute: number;
  nightStartMinute: number;
}

export const EnvironmentConfig: Readonly<EnvironmentConfigValues> = {
  waterIntervalMs: WATER_INTERVAL_MS,
  rainWeathers: ['rainy', 'stormy'],
  rainWateringRate: 3,
  rainGrowthDays: 3,
  dayStartMinute: 6 * 60,
  nightStartMinute: 18 * 60,
};
