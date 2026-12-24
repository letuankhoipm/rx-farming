/** Deterministic 32-bit hash of a seed and tile coordinates (no Math.random). */
export function hash(seed: number, x: number, y: number): number {
  let h = (seed | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (x | 0), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13) ^ (y | 0), 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 15;
  return h >>> 0;
}

/** Hash of a string (e.g. a crop id), stable across loads. */
export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

/** Float in [0, 1) derived from `(seed, x, y, salt)`. */
export function hashUnit(seed: number, x: number, y: number, salt = 0): number {
  return hash(seed + salt * 7919, x, y) / 0x100000000;
}

/** Small seeded generator (mulberry32) for placeholder texture detail. */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

export function grassVariant(seed: number, x: number, y: number, variants: number): number {
  return hash(seed, x, y) % variants;
}
