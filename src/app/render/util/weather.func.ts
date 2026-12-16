/** Falling shapes: a light rain streak, a long storm streak, a snow flake. */
export type PrecipitationKind = 'rain' | 'storm' | 'snow';

export function precipitationKey(kind: PrecipitationKind): string {
  return `fx_${kind}`;
}

export const WIND_STREAK_KEY = 'fx_wind_streak';
export const WIND_LEAF_COUNT = 2;

export function windLeafKey(index: number): string {
  return `fx_wind_leaf_${index % WIND_LEAF_COUNT}`;
}

/** Brightness (0..1) of a lightning flash at moment `t` (0..1): a short first blink, then the main one that dies away. */
export function flashLevel(t: number): number {
  if (t < 0 || t >= 1) return 0;
  if (t < 0.12) return 0.6;
  if (t < 0.24) return 0.2;
  return Math.pow(1 - (t - 0.24) / 0.76, 2);
}

/** A level run of pixels, in bolt cells. */
export interface BoltRun {
  x: number;
  y: number;
  width: number;
}

/** A jagged bolt from `(0, 0)` down `rows` rows, with two side branches that end higher up. Rows go down, x is sideways. */
export function boltRuns(rows: number, rand: () => number): BoltRun[] {
  const runs: BoltRun[] = [];
  const trace = (x: number, y: number, length: number, drift: number): number[] => {
    const path: number[] = [];
    let heading = drift;
    let turn = 0;
    for (let i = 0; i < length; i++) {
      if (turn-- <= 0) {
        heading = drift + (rand() - 0.5) * 3;
        turn = 2 + Math.floor(rand() * 5);
      }
      const next = Math.round(x + heading);
      runs.push({ x: Math.min(x, next), y: y + i, width: Math.abs(next - x) + 1 });
      path.push(x);
      x = next;
    }
    return path;
  };
  const trunk = trace(0, 0, rows, 0);
  [0.3, 0.55].forEach((at, i) => {
    const row = Math.floor(rows * at);
    if (trunk.length) trace(trunk[row], row, Math.floor(rows * 0.25), i === 0 ? 1.2 : -1.2);
  });
  return runs;
}
