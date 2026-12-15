import { FruitSetDefinition, Season, Weather } from '../model/types';
import { Rng } from '../ports/ports';

/** Largest number of clusters one season or one weather may add or remove. */
export const MAX_FRUIT_SET_SHIFT = 3;

/**
 * Clusters a crop sets on ripening: a roll in [min, max] plus the season's and the weather's shift, clamped to
 * [min, max]. Without a weather source only the season counts.
 */
export function rollFruitSet(fruitSet: FruitSetDefinition, season: Season, weather: Weather | undefined, rng: Rng): number {
  const shift = (fruitSet.season?.[season] ?? 0) + (weather === undefined ? 0 : (fruitSet.weather?.[weather] ?? 0));
  return Math.min(fruitSet.max, Math.max(fruitSet.min, rng.int(fruitSet.min, fruitSet.max) + shift));
}
