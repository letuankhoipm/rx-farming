/**
 * A number in [0, 1) from the save's seed and some whole numbers (tick, plot, storm...). Stateless: the same inputs always
 * give the same number, so a save replayed to a later time rolls exactly what a game that stayed open rolled.
 */
export function hashRandom(seed: number, ...values: number[]): number {
  let h = seed | 0;
  for (const value of values) {
    h ^= Math.imul(value | 0, 0xcc9e2d51);
    h = (h << 13) | (h >>> 19);
    h = (Math.imul(h, 5) + 0xe6546b64) | 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
