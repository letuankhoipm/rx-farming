import { Season, Weather } from '@farming/index';
import type { SeasonLook } from '../config/season-look.config';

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
/** Texture of the snow lying on a bed of autotile `mask`, at `cover` (0..1), in a season. */
export function soilSnowKey(mask: number, cover: number, season: Season): string {
  return seasonKey(`soil_snow_${Math.round(cover * 100)}_${mask}`, season);
}

/** Part of each bed under snow in a season and weather: 0 = bare soil. */
export function soilSnowCover(look: SeasonLook, weather: Weather): number {
  const snow = look.ground.soilSnow;
  return snow ? (snow.weather?.[weather] ?? snow.cover) : 0;
}

/** Every amount of snow a season can lay on the beds, to paint once. */
export function soilSnowCovers(look: SeasonLook): number[] {
  const snow = look.ground.soilSnow;
  if (!snow) return [];
  return [...new Set([snow.cover, ...Object.values(snow.weather ?? {})])].filter((cover): cover is number => cover !== undefined && cover > 0);
}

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
