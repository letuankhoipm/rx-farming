import { SeasonBlend, Weather } from '@farming/index';
import { AmbienceConfigValues, AmbienceMix, AmbienceSound } from './ambience.config';

export const AMBIENCE_SOUNDS: readonly AmbienceSound[] = ['birds', 'cicadas', 'wind', 'rain', 'downpour'];

/** How loud each sound is now: season (mixed in a transition) × weather × night, at most 1. */
export function ambienceMix(config: AmbienceConfigValues, { from, to, t }: SeasonBlend, weather: Weather, isNight: boolean): AmbienceMix {
  const mix = {} as AmbienceMix;
  for (const sound of AMBIENCE_SOUNDS) {
    const season = config.seasons[from][sound] * (1 - t) + config.seasons[to][sound] * t;
    mix[sound] = Math.min(1, season * config.weather[weather][sound] * (isNight ? config.night[sound] : 1));
  }
  return mix;
}
