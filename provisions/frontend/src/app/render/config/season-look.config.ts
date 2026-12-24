import { Season, Weather } from '@farming/index';
import { AmbientKind } from '../util/season-look.func';
import type { PrecipitationConfig, WindConfig } from './render.config';

/** Small things drifting through the air of a season, in screen space. */
export interface AmbientConfig {
  kind: AmbientKind;
  /** Particles per 100 × 100 px of the view. */
  density: number;
  /** Px per second; negative = left / up. */
  driftX: number;
  driftY: number;
  swayPx: number;
  /** Turns per second. */
  spin: number;
  /** Size when it appears and when it has faded. */
  scale: { from: number; to: number };
  alpha: number;
  lifeMs: number;
}

export interface SeasonLook {
  ground: {
    grass: number;
    /** Snow-covered: `grass` is the colour of the snow. */
    snow: boolean;
    flowers: boolean;
    /** Part of each tilled bed under snow (0..1) on a day of this season, and in the weathers that change it. */
    soilSnow?: { cover: number; weather?: Partial<Record<Weather, number>> };
  };
  light: {
    /** Multiplied with the colours of the whole field: 0xffffff = daylight. */
    tint: number;
    /** Added on top, for glare. */
    glow: number;
    glowAlpha: number;
  };
  /** Tree shadows compared with `tree.shadowAlpha`: above 1 for a hard sun. */
  shadow: number;
  ambient: AmbientConfig;
  /** Wind on days whose weather has none of its own. */
  breeze?: WindConfig;
  /** Hot air: how far (px) it bends the picture on a day of `hazeWeathers`; 0 = none. */
  hazePx: number;
  hazeWeathers: readonly Weather[];
  /** What this season changes about the look of a weather (not `kind` or `slant`: the streaks are drawn once). */
  precipitation: Partial<Record<Weather, Partial<Omit<PrecipitationConfig, 'kind' | 'slant'>>>>;
}

export interface SeasonRenderConfig {
  /** Time in which light, ground and air move to a new day's mix of seasons. */
  fadeMs: number;
  /** Weathers in which nothing drifts through the air. */
  ambientPausedBy: readonly Weather[];
  /** Savings on touch devices: share of all particles, and whether the hot air is drawn. */
  touch: { particles: number; haze: boolean };
  /** Time for snow to settle on the beds as it starts to snow, and to melt away. */
  soilSnow: { settleMs: number; meltMs: number };
  looks: Record<Season, SeasonLook>;
}

export const SeasonLookConfig: SeasonRenderConfig = {
  fadeMs: 4000,
  ambientPausedBy: ['rainy', 'stormy', 'snowy'],
  touch: { particles: 0.5, haze: false },
  soilSnow: { settleMs: 14_000, meltMs: 8000 },
  looks: {
    // Warm light, fresh green, drizzle, petals in the air.
    spring: {
      ground: { grass: 0x64ad3e, snow: false, flowers: true },
      light: { tint: 0xfffaf0, glow: 0xffe2b0, glowAlpha: 0.05 },
      shadow: 1,
      ambient: { kind: 'petal', density: 0.12, driftX: -22, driftY: 26, swayPx: 14, spin: 0.15, scale: { from: 1, to: 1 }, alpha: 0.9, lifeMs: 9000 },
      hazePx: 0,
      hazeWeathers: [],
      precipitation: { rainy: { density: 2, speed: 430, fallPx: 180, splashMs: 90, tint: 0x3a5a78, tintAlpha: 0.08 } },
    },
    // Glaring, yellowed, hard shadows, hot air.
    summer: {
      ground: { grass: 0xa5b03c, snow: false, flowers: true },
      light: { tint: 0xfff2cc, glow: 0xffdf80, glowAlpha: 0.13 },
      shadow: 2,
      ambient: { kind: 'mote', density: 0.08, driftX: 6, driftY: -10, swayPx: 8, spin: 0, scale: { from: 1, to: 1 }, alpha: 0.7, lifeMs: 5000 },
      hazePx: 3,
      hazeWeathers: ['sunny'],
      precipitation: {},
    },
    // Grey, windy, red and yellow leaves, heavy rain.
    autumn: {
      ground: { grass: 0xb39a3e, snow: false, flowers: false },
      light: { tint: 0xe2dedd, glow: 0xffffff, glowAlpha: 0 },
      shadow: 0.5,
      ambient: { kind: 'leaf', density: 0.22, driftX: -46, driftY: 44, swayPx: 22, spin: 0.35, scale: { from: 1, to: 1 }, alpha: 1, lifeMs: 9000 },
      breeze: { swayScale: 2, swaySpeed: 1.3, leanDegrees: -1.5, trunkShare: 0.4, supportedShare: 0.35, streakDensity: 0.02, leafDensity: 0.03, streakSpeed: 520, leafSpeed: 240, streakAlpha: 0.35 },
      hazePx: 0,
      hazeWeathers: [],
      precipitation: { rainy: { density: 5.5, speed: 780, fallPx: 300, tint: 0x1e2c48, tintAlpha: 0.2 } },
    },
    // Pale blue light over snow, puffs of cold breath.
    winter: {
      // A little snow left in the furrows; a snowy day covers most of the beds, rain washes it away.
      ground: { grass: 0xf1f5f9, snow: true, flowers: false, soilSnow: { cover: 0.2, weather: { snowy: 0.8, rainy: 0 } } },
      light: { tint: 0xe3edfb, glow: 0xcfe4ff, glowAlpha: 0.04 },
      shadow: 0.6,
      ambient: { kind: 'breath', density: 0.05, driftX: -8, driftY: -12, swayPx: 4, spin: 0, scale: { from: 0.5, to: 2.2 }, alpha: 0.5, lifeMs: 3600 },
      hazePx: 0,
      hazeWeathers: [],
      precipitation: { rainy: { density: 2.5, tint: 0x3c5878, tintAlpha: 0.18 }, snowy: { density: 2.4, speed: 52, swayPx: 6 } },
    },
  },
};
