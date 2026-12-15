import { InMemoryCalendar } from '../ports/in-memory';
import { calendarDate } from './calendar-date';

describe('calendarDate', () => {
  it('starts on day 1 of year 1 and counts the days', () => {
    expect(calendarDate(1)).toEqual({ day: 1, year: 1 });
    expect(calendarDate(2)).toEqual({ day: 2, year: 1 });
  });

  it('starts a new year, on day 1, after all four seasons', () => {
    expect(calendarDate(4 * 28)).toEqual({ day: 112, year: 1 });
    expect(calendarDate(4 * 28 + 1)).toEqual({ day: 1, year: 2 });
    expect(calendarDate(9, 2)).toEqual({ day: 1, year: 2 });
  });

  it('turns the year on the same day the calendar returns to spring', () => {
    const calendar = new InMemoryCalendar();
    while (calendarDate(calendar.currentDay).year === 1) {
      calendar.advanceDay();
    }
    expect(calendar.currentSeason).toBe('spring');
    expect(calendar.currentDay).toBe(113);
  });
});
