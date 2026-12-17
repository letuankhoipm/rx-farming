import { Season } from '@farming/index';

/** What drifts through the air: spring petals, summer glints, autumn leaves, winter breath. */
export type AmbientKind = 'petal' | 'mote' | 'leaf' | 'breath';

const AMBIENT_VARIANTS: Readonly<Record<AmbientKind, number>> = { petal: 2, mote: 1, leaf: 3, breath: 1 };

export function ambientVariants(kind: AmbientKind): number {
  return AMBIENT_VARIANTS[kind];
}

export function ambientKey(kind: AmbientKind, index: number): string {
  return `fx_${kind}_${index % AMBIENT_VARIANTS[kind]}`;
}

/** Ground art of a season. Spring is the art without a season in its key, which atlases may replace. */
export function seasonKey(key: string, season: Season): string {
  return season === 'spring' ? key : `${key}_${season}`;
}

/** Savings apply to devices that are used with a finger. */
export function isTouchDevice(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

export function mix(from: number, to: number, t: number): number {
  // Exact at both ends, so a finished fade lands on the configured value.
  return from * (1 - t) + to * t;
}
