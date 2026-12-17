import { Rng } from '../ports/ports';

/** `Rng` only rolls integers: chances are rolled in steps of 1 / CHANCE_STEPS. */
export const CHANCE_STEPS = 10_000;

/** True with probability `p` (0..1). An impossible or certain chance rolls nothing. */
export function chance(rng: Rng, p: number): boolean {
  const steps = Math.round(p * CHANCE_STEPS);
  if (steps <= 0) return false;
  return steps >= CHANCE_STEPS || rng.int(1, CHANCE_STEPS) <= steps;
}

/** Picks a key with a probability in proportion to its weight. */
export function pickWeighted<K extends string>(rng: Rng, weights: Partial<Record<K, number>>): K {
  const entries = Object.entries(weights) as [K, number][];
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = (rng.int(1, CHANCE_STEPS) / CHANCE_STEPS) * total;
  const picked = entries.find(([, weight]) => weight > 0 && (roll -= weight) <= 1e-9);
  return (picked ?? entries[entries.length - 1])[0];
}
