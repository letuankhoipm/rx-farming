import { SeasonConfig } from '../config/season.config';
import { Season, SEASONS } from '../model/types';
import { Calendar } from '../ports/ports';
import { nextDate } from './season-date';

export interface InMemoryCalendarOptions {
  day?: number;
  season?: Season;
  /** 1-based position inside the current season. */
  dayInSeason?: number;
  daysPerSeason?: number;
}

export class InMemoryCalendar implements Calendar {
  public currentDay: number;
  public currentSeason: Season;
  public dayInSeason: number;
  public readonly daysPerSeason: number;

  constructor(options: InMemoryCalendarOptions = {}) {
    this.currentDay = options.day ?? 1;
    this.currentSeason = options.season ?? SEASONS[0];
    this.dayInSeason = options.dayInSeason ?? 1;
    this.daysPerSeason = options.daysPerSeason ?? SeasonConfig.daysPerSeason;
  }

  public advanceDay(): void {
    this.currentDay++;
    const next = nextDate({ season: this.currentSeason, dayInSeason: this.dayInSeason }, this.daysPerSeason);
    this.currentSeason = next.season;
    this.dayInSeason = next.dayInSeason;
  }
}
