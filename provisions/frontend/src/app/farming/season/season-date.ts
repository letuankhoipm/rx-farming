import { SEASONS, Season, Weather } from '../model/types';
import { SeasonConfigValues, SeasonProfile } from '../config/season.config';

/** A place in the round of seasons. */
export interface SeasonDate {
  season: Season;
  /** 1-based. */
  dayInSeason: number;
}

/** How far a season has turned into the next one: `t` is 0 until its last days, then rises, and never reaches 1. */
export interface SeasonBlend {
  from: Season;
  to: Season;
  t: number;
}

export function nextSeason(season: Season): Season {
  return SEASONS[(SEASONS.indexOf(season) + 1) % SEASONS.length];
}

export function nextDate({ season, dayInSeason }: SeasonDate, daysPerSeason: number): SeasonDate {
  return dayInSeason < daysPerSeason ? { season, dayInSeason: dayInSeason + 1 } : { season: nextSeason(season), dayInSeason: 1 };
}

/** With 2 transition days the last day but one is 1/3 of the way and the last day 2/3; the next day is the new season. */
export function seasonBlend({ season, dayInSeason }: SeasonDate, daysPerSeason: number, transitionDays: number): SeasonBlend {
  const step = dayInSeason - (daysPerSeason - transitionDays);
  return { from: season, to: nextSeason(season), t: Math.max(0, step) / (transitionDays + 1) };
}

export interface WeatherOdds {
  /** Chance (0..1) of a storm. */
  storm: number;
  /** Relative chances of all other weathers, for a day without a storm. */
  others: Partial<Record<Weather, number>>;
}

/**
 * Weather chances of a day. During a transition the weathers of both seasons mix, except for storms: those keep to
 * their own season.
 */
export function weatherOdds({ from, to, t }: SeasonBlend, config: SeasonConfigValues, stormWeather: Weather): WeatherOdds {
  const others: Partial<Record<Weather, number>> = {};
  const mix = ({ weatherChances, calmWeather }: SeasonProfile, share: number) => {
    const storm = weatherChances[stormWeather] ?? 0;
    const chances = (Object.entries(weatherChances) as [Weather, number][]).filter(([weather]) => weather !== stormWeather);
    const listed = chances.reduce((sum, [, chance]) => sum + chance, 0);
    const calm = Math.max(0, 1 - storm - listed);
    // In a season of nothing but storms the calm weather is all that is left for a day without one.
    const total = listed + calm || 1;
    for (const [weather, chance] of [...chances, [calmWeather, total - listed] as const]) {
      others[weather] = (others[weather] ?? 0) + (chance / total) * share;
    }
  };
  mix(config.seasons[from], 1 - t);
  mix(config.seasons[to], t);
  return { storm: config.seasons[from].weatherChances[stormWeather] ?? 0, others };
}
