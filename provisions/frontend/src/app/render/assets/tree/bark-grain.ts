import { hashUnit } from '@core/graphics/seeded-random.func';
import { BarkTones } from '../pixel-palette';

/** Lit band and shaded band across bark (u from the lit edge 0 to the shaded edge 1). */
const BARK_LIT = 0.28;
const BARK_SHADE = 0.64;
const BARK_RIDGE_CHANCE = 0.3;
const BARK_GRAIN_CHANCE = 0.2;
/** Length of one ridge or grain streak, in logical px. */
const BARK_RUN_PX = 4;
/** Pale, weathered bark patches on the lit side (noise threshold, higher = fewer). */
const PALE_BARK_THRESHOLD = 0.45;

/**
 * Tone of one bark pixel, shared by trunks and limbs so their grain matches: `u` runs across the wood from its lit edge
 * (0) to its shaded edge (1), `column` is the pixel's column across it and `along` its position along the grain (both
 * in grid px). Dark ridges and lit grain run in broken streaks along each column; `pale` adds weathered patches.
 */
export function barkTone(bark: BarkTones, k: number, seed: number, u: number, column: number, along: number, pale = false): number {
  let tone = u < BARK_LIT ? bark.light : u < BARK_SHADE ? bark.mid : bark.shadow;
  const kind = hashUnit(seed, column, 0);
  const run = hashUnit(seed, column, Math.floor((along + kind * 9) / (BARK_RUN_PX * k))) < 0.8;
  if (run && kind < BARK_RIDGE_CHANCE && u > 0.15 && u < 0.9) tone = tone === bark.light ? bark.mid : bark.crevice;
  else if (run && kind > 1 - BARK_GRAIN_CHANCE && tone === bark.mid) tone = bark.light;
  if (pale && u > 0.1 && u < 0.42 && hashUnit(seed + 5, Math.floor(column / (2 * k)), Math.floor(along / (3 * k))) > PALE_BARK_THRESHOLD) {
    tone = u < 0.3 ? bark.pale : bark.light;
  }
  return tone;
}
