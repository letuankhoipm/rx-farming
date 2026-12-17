import { Season, Weather } from '../model/types';

/** A dry heat: crops need more water than usual, or they grow more slowly that day. */
export interface HeatConfig {
  /** Weathers of this season that are scorching. */
  weathers: readonly Weather[];
  /** Watering rounds the field needs on such a day. */
  wateringsNeeded: number;
  /** Growth factor of the day when it got fewer. */
  dryGrowthRate: number;
}

export interface SeasonProfile {
  /** Chance per day (0..1) of each weather; whatever is left up to 1 is `calmWeather`. */
  weatherChances: Partial<Record<Weather, number>>;
  calmWeather: Weather;
  /** Growth factor of every crop; multiplied with the factor of the day's weather. */
  growthRate: number;
  /** Factor on `PestConfig.spawnChance`; 0 = no pests at all, and those still around disappear. */
  pestRate: number;
  heat?: HeatConfig;
}

export interface SeasonConfigValues {
  /** In-game days per season. */
  daysPerSeason: number;
  /** Last days of a season in which light, colours and weather already move toward the next one; 0 = a hard change. */
  transitionDays: number;
  /** Growth factor of a crop in a season that it survives but does not prefer (`preferredSeasons`). */
  offSeasonGrowthRate: number;
  seasons: Record<Season, SeasonProfile>;
}

/** All season numbers of the game rules. The look of each season is `RenderConfig.season`, its sound `AmbienceConfig`. */
export const SeasonConfig: Readonly<SeasonConfigValues> = {
  daysPerSeason: 15,
  transitionDays: 2,
  offSeasonGrowthRate: 0.8,
  seasons: {
    spring: { weatherChances: { rainy: 0.4 }, calmWeather: 'sunny', growthRate: 1.3, pestRate: 0.3 },
    summer: {
      weatherChances: { rainy: 0.1 },
      calmWeather: 'sunny',
      growthRate: 1,
      pestRate: 2,
      heat: { weathers: ['sunny'], wateringsNeeded: 2, dryGrowthRate: 0.6 },
    },
    autumn: { weatherChances: { rainy: 0.6, stormy: 0.15 }, calmWeather: 'cloudy', growthRate: 0.9, pestRate: 0.3 },
    winter: { weatherChances: { snowy: 0.5, rainy: 0.15 }, calmWeather: 'cloudy', growthRate: 0.4, pestRate: 0 },
  },
};
