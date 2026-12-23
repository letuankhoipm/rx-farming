import { Season, Weather } from '@farming/index';

/**
 * The sounds of the field; each is made by `AmbienceSynth`, no audio files are needed. `rain` is drops falling one by one
 * (a shower), `downpour` the roar of a heavy one (a storm).
 */
export type AmbienceSound = 'birds' | 'cicadas' | 'wind' | 'rain' | 'downpour';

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
  /** How long cicadas buzz at a time, and how long they keep quiet in between. */
  cicadaBurstMs: { min: number; max: number };
  cicadaGapMs: { min: number; max: number };
  /** How many drops a second fall while `rain` is at full loudness. */
  dropsPerSecond: number;
  /** Loudness of the background music file against the synthesized sounds. */
  musicLevel: number;
  /** Loudness of the thunder of the nearest strike (above 1: it must ring out over the storm); a near one also cracks first. */
  thunder: number;
}

export const AmbienceConfig: AmbienceConfigValues = {
  master: 0.15,
  musicLevel: 2.5,
  fadeMs: 3000,
  seasons: {
    spring: { birds: 0.8, cicadas: 0, wind: 0.08, rain: 0.45, downpour: 0.3 },
    summer: { birds: 0.15, cicadas: 0.35, wind: 0.03, rain: 0.6, downpour: 0.7 },
    autumn: { birds: 0.1, cicadas: 0, wind: 0.45, rain: 0.75, downpour: 0.9 },
    winter: { birds: 0, cicadas: 0, wind: 0.3, rain: 0.5, downpour: 0.5 },
  },
  weather: {
    sunny: { birds: 1, cicadas: 1, wind: 1, rain: 0, downpour: 0 },
    cloudy: { birds: 0.7, cicadas: 0.5, wind: 1.2, rain: 0, downpour: 0 },
    // A shower: drops here and there over a soft hiss.
    rainy: { birds: 0.2, cicadas: 0, wind: 1.2, rain: 1, downpour: 0.2 },
    // A storm: a roaring downpour that buries single drops, a howling wind and thunder.
    stormy: { birds: 0, cicadas: 0, wind: 2.2, rain: 0.5, downpour: 1.2 },
    snowy: { birds: 0, cicadas: 0, wind: 0.8, rain: 0, downpour: 0 },
  },
  night: { birds: 0, cicadas: 0.4, wind: 1, rain: 1, downpour: 1 },
  birdGapMs: { min: 900, max: 4500 },
  cicadaBurstMs: { min: 2500, max: 6000 },
  cicadaGapMs: { min: 9000, max: 24000 },
  dropsPerSecond: 34,
  thunder: 2.2,
};
