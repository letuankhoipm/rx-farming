import { PlantingConfig } from '../config/planting.config';
import { SEASONS } from '../model/types';

export interface CalendarDate {
  /** 1-based; starts over every year. */
  day: number;
  /** 1-based: the game starts in year 1. */
  year: number;
}

/** Date of a `Calendar.currentDay` (day 1 = first day of year 1); a year is one round of all seasons. */
export function calendarDate(currentDay: number, daysPerSeason: number = PlantingConfig.daysPerSeason): CalendarDate {
  const daysPerYear = daysPerSeason * SEASONS.length;
  const elapsed = Math.max(0, currentDay - 1);
  return { day: (elapsed % daysPerYear) + 1, year: Math.floor(elapsed / daysPerYear) + 1 };
}
