import { Season, Weather } from '@farming/index';

/** The sounds of the field; each is made by `AmbienceSynth`, no audio files are needed. */
export type AmbienceSound = 'birds' | 'cicadas' | 'wind' | 'rain';

/** Loudness of each sound, 0..1. */
export type AmbienceMix = Record<AmbienceSound, number>;

export interface AmbienceConfigValues {
  /** Loudness of everything together, 0..1. */
  master: number;
  /** Time in which the sounds move to a new season or weather. */
  fadeMs: number;
  /** What a dry day of the season sounds like, and how heavy its rain is. */
  seasons: Record<Season, AmbienceMix>;
  /** Factor on the sounds of the season in each weather. */
  weather: Record<Weather, AmbienceMix>;
  /** Factor at night. */
  night: AmbienceMix;
  /** Pauses between two bird songs while birds are at full loudness. */
  birdGapMs: { min: number; max: number };
  thunder: number;
}

export const AmbienceConfig: AmbienceConfigValues = {
  master: 0.5,
  fadeMs: 3000,
  seasons: {
    spring: { birds: 0.8, cicadas: 0, wind: 0.08, rain: 0.35 },
    summer: { birds: 0.15, cicadas: 0.55, wind: 0.03, rain: 0.7 },
    autumn: { birds: 0.1, cicadas: 0, wind: 0.45, rain: 0.9 },
    winter: { birds: 0, cicadas: 0, wind: 0.3, rain: 0.5 },
  },
  weather: {
    sunny: { birds: 1, cicadas: 1, wind: 1, rain: 0 },
    cloudy: { birds: 0.7, cicadas: 0.5, wind: 1.2, rain: 0 },
    rainy: { birds: 0.2, cicadas: 0, wind: 1.2, rain: 1 },
    stormy: { birds: 0, cicadas: 0, wind: 2.2, rain: 1.1 },
    snowy: { birds: 0, cicadas: 0, wind: 0.8, rain: 0 },
  },
  night: { birds: 0, cicadas: 0.4, wind: 1, rain: 1 },
  birdGapMs: { min: 900, max: 4500 },
  thunder: 0.9,
};
