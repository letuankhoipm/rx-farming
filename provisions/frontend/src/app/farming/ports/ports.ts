import { Season, Weather } from '../model/types';

export type { EventBus } from '../events/planting-events';

export interface Inventory {
  count(itemId: string): number;
  remove(itemId: string, n: number): void;
  canAdd(itemId: string, n: number): boolean;
  add(itemId: string, n: number): void;
}

export interface PlayerStats {
  readonly energy: number;
  spendEnergy(n: number): void;
  readonly farmingLevel: number;
  addFarmingXp(n: number): void;
}

export interface Calendar {
  readonly currentDay: number;
  readonly currentSeason: Season;
  /** 1-based position inside the current season. */
  readonly dayInSeason: number;
  readonly daysPerSeason: number;
  /** Moves to the next day, rolling the season when the season length is reached. */
  advanceDay(): void;
}

/** Current weather (`EnvironmentService` provides it). */
export interface WeatherSource {
  readonly weather: Weather;
  /** Days of growth a watered crop gains when this day ends, season and weather included; 1 when left out. */
  readonly growthDays?: number;
}

export interface Rng {
  /** Integer in [minInclusive, maxInclusive]. */
  int(minInclusive: number, maxInclusive: number): number;
}

/** Real-time clock for continuous growth. 1 game day = 1 hour real-time. */
export interface GameClock {
  /** Current timestamp in ms (performance.now()). */
  readonly now: number;
  /** Milliseconds per game day (the real game: 20 minutes = 1200000ms). */
  readonly msPerGameDay: number;
}
