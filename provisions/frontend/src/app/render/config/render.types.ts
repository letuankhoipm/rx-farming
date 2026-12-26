/** Types shared by the render config, the season look and the helpers that read them. */

export type FloodLevel = 'growing' | 'ripe' | 'storm';

export type ViewMode = 'flat' | 'isometric';

export type PrecipitationKind = 'rain' | 'storm' | 'snow';

export type AmbientKind = 'petal' | 'mote' | 'leaf' | 'breath';

export interface WindConfig {
  /** Plant sway compared with calm weather: how wide (times `tree.idleSwayDegrees`) and how fast. */
  swayScale: number;
  swaySpeed: number;
  /** How far plants lean with the wind; negative = to the left, the way the rain falls. Also the way streaks and leaves fly. */
  leanDegrees: number;
  /** Part of the lean a tree's trunk takes; the crown takes all of it. */
  trunkShare: number;
  /** Part of the sway and lean that reaches a plant tied to a post or trellis; its trunk stays on the support. */
  supportedShare: number;
  /** Streaks and flying leaves per 100 × 100 px of the view. */
  streakDensity: number;
  leafDensity: number;
  /** Px per second. */
  streakSpeed: number;
  leafSpeed: number;
  streakAlpha: number;
}

export interface PrecipitationConfig {
  kind: PrecipitationKind;
  /** Particles per 100 × 100 px of the view. */
  density: number;
  /** Px per second. */
  speed: number;
  /** Height above its landing point at which a particle appears. */
  fallPx: number;
  /** Wind: sideways px per px of height. */
  slant: number;
  swayPx: number;
  /** How long the splash stays on the ground; 0 = none. */
  splashMs: number;
  /** Colour laid over the view to dim the light. */
  tint: number;
  tintAlpha: number;
}
