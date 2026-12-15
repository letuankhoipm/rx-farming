import { Season, Weather } from '../model/types';

/** Real time between two automatic waterings. */
export const WATER_INTERVAL_MS = 60_000;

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
  /** In-game minutes between two weather rolls; a new day also rolls. */
  weatherChangeMinutes: number;
  /** Relative chance of each weather; a weather that is left out never happens in that season. */
  weatherBySeason: Record<Season, Partial<Record<Weather, number>>>;
}

export const EnvironmentConfig: Readonly<EnvironmentConfigValues> = {
  waterIntervalMs: WATER_INTERVAL_MS,
  rainWeathers: ['rainy', 'stormy'],
  rainWateringRate: 3,
  rainGrowthDays: 3,
  dayStartMinute: 6 * 60,
  nightStartMinute: 18 * 60,
  weatherChangeMinutes: 6 * 60,
  weatherBySeason: {
    spring: { sunny: 5, cloudy: 3, rainy: 3, stormy: 1 },
    summer: { sunny: 7, cloudy: 2, rainy: 1, stormy: 2 },
    autumn: { sunny: 3, cloudy: 5, rainy: 3, stormy: 1 },
    winter: { sunny: 3, cloudy: 4, snowy: 5 },
  },
};
