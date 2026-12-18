import { Weather } from '@farming/index';
import { FloodLevel } from '../util/autotile.func';
import { ViewMode } from '../util/projection.func';
import { PrecipitationKind } from '../util/weather.func';
import { SeasonLookConfig, SeasonRenderConfig } from './season-look.config';

export interface RenderConfigValues {
  /** `isometric` skews the ground plane for a 2.5D look (RXF-003 follow-up); `flat` is top-down. */
  viewMode: ViewMode;
  /** Vertical squash of the isometric ground plane; 0.5 is the classic 2:1 diamond. */
  isoSquash: number;
  /** Logical px per tile at zoom 1. */
  tileSize: number;
  gridWidth: number;
  gridHeight: number;
  minZoom: number;
  maxZoom: number;
  defaultZoom: number;
  /** Nearest-neighbour scaling + roundPixels. */
  pixelArt: boolean;
  /** Seed for grass/decor variation. TODO(spec): persist with the save (RXF-003 Q3). */
  worldSeed: number;
  grassVariants: number;
  /** Layouts of split-stone slabs for the paths between blocks. */
  pathVariants: number;
  tuftVariants: number;
  flowerVariants: number;
  /** Fraction of tiles that get a tuft / a flower. */
  tuftChance: number;
  flowerChance: number;
  gridBorder: boolean;
  cropSpriteAnchor: { x: number; y: number };
  hoverColor: number;
  hoverAlpha: number;
  witheredTint: number;
  showDryWarning: boolean;
  animationsEnabled: boolean;
  /** Pointer travel (px) below which a press counts as a click, not a drag. */
  dragThresholdPx: number;
  /** Reach of the sickle around the pointer, in world px: every tile within it is cut. */
  sickleRadiusPx: number;
  /** Wheel zoom multiplier per notch. */
  zoomStep: number;
  maxEffectSprites: number;
  /** Drops that fall on a plot each time it is watered. */
  waterDropsPerPlot: number;
  harvestSparkleMin: number;
  harvestSparkleMax: number;
  /** Mature idle bob amplitude (fraction of scale) and period. */
  matureBobAmplitude: number;
  matureBobMs: number;
  /** Minimum farm area (fraction of the viewport) that must stay visible when panning. */
  cameraVisibleFraction: number;
  /** How locked land looks (`LandRenderer`), and the dev tile grid. */
  land: LandLook;
  maxResolution: number;
  animation: {
    plantPopMs: number;
    stagePulseMs: number;
    stagePulseScale: number;
    harvestPopMs: number;
    harvestRisePx: number;
    witherFadeMs: number;
    waterFadeMs: number;
    waterDropMs: number;
    waterDropStaggerMs: number;
    clearFadeMs: number;
    tillMs: number;
    tillStartScale: number;
    dayEndFadeMs: number;
  };
  wetOverlayAlpha: number;
  flood: FloodRenderConfig;
  weather: WeatherRenderConfig;
  season: SeasonRenderConfig;
  tree: TreeRenderConfig;
}

/** Standing water on the plots of crops with `visual.flooded`, and on all soil in a storm. */
export interface FloodRenderConfig {
  /** Fraction of the tile's area under water while the crop grows, once it can be harvested and in a storm; the rest is mud bank. */
  cover: Record<FloodLevel, number>;
  /** Ripple frames in the loop, and how long each stays. */
  frames: number;
  frameMs: number;
  /** Below 1 the furrows show through the water. */
  alpha: number;
  /** Time for the water to spread, recede or drain, and the size (over its full one) at which it appears and vanishes. */
  fillMs: number;
  /** The same for the water of a storm, which rises and drains slowly. */
  stormFillMs: number;
  startScale: number;
}

export interface WeatherRenderConfig {
  /** Time for one weather to fade out, and for the next to fade in. */
  fadeMs: number;
  maxParticles: number;
  /** Look of each weather in which something falls from the sky; the others are dry. */
  precipitation: Partial<Record<Weather, PrecipitationConfig>>;
  /** Time for the wind to rise and to settle. */
  windFadeMs: number;
  /** Weathers with a strong wind; the others are calm. */
  wind: Partial<Record<Weather, WindConfig>>;
  /** Weathers with lightning. */
  lightning: Partial<Record<Weather, LightningConfig>>;
  /** Weathers that put every tilled or planted plot under water, once it has rained hard for `floodDelayMs`. */
  floods: readonly Weather[];
  floodDelayMs: number;
}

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

export interface LightningConfig {
  /** Pause between two strikes. Keep the minimum far above a second: fast flashing can trigger seizures. */
  gapMs: { min: number; max: number };
  flashMs: number;
  /** Opacity of the flash of the nearest strike. */
  flashAlpha: number;
  flashColor: number;
  /** Thunder follows the nearest strike after `min`, the farthest after `max`. */
  thunderDelayMs: { min: number; max: number };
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

export interface TreeRenderConfig {
  treeStagePulseMs: number;
  /** Peak scale of the stage-change pulse. */
  stagePulseScale: number;
  appleStaggerMs: number;
  applePopMs: number;
  /** Pop-in overshoot (scale 0 → this → 1). */
  applePopOvershoot: number;
  applePickMs: number;
  applePickLiftPx: number;
  appleFallMs: number;
  idleSwayDegrees: number;
  idleSwayPeriodMs: number;
  /** Trees moved in one frame. With more of them on the farm they take turns, so all keep swaying at a bounded cost. */
  maxSwayedTreesPerFrame: number;
  enableAppleFall: boolean;
  enableSeasonalVisuals: boolean;
  /** Alpha of the flat ground shadow. */
  shadowAlpha: number;
  /** Per-apple slot jitter in tile units. */
  slotJitter: number;
  /** Apple texture size per ripeness, in tile fractions. */
  appleSizeByRipeness: { unripe: number; ripening: number; ripe: number };
  /** Used when a tree's `fruit.slots` is empty (§7.2); offsets from the canopy centre in tile units. */
  defaultFruitSlots: { x: number; y: number }[];
  /** Blossom decals shown on a spring canopy and the number of texture variants. */
  blossomCount: number;
  blossomVariants: number;
  /** Texture texels per logical px for the pixel-art trees and fruit: 2 doubles their detail at the same on-screen size. */
  pixelDetail: number;
  /**
   * Px per tile-fraction in the tree data (canopy/trunk sizes, fruit slots, fruit size). Independent of `tileSize` so
   * bigger tiles give trees more room instead of scaling them up.
   */
  unitPx: number;
  /**
   * Shape variants drawn per species (canopy size, hanging-bough layout); each tree picks one when planted. Variant 0
   * is the species' own shape; 1 turns the variation off.
   */
  shapeVariants: number;
  /** How far a variant's canopy size and bough positions stray from the species' shape (0.15 = ±15%). */
  shapeJitter: number;
  seasonTintMs: number;
  /** Alpha the tree starts from when a stage change swaps its look (fades up to 1). */
  stageFadeFrom: number;
}

export interface LandLook {
  /** Veil over grass that can never be used. */
  lockedColor: number;
  lockedAlpha: number;
  /** Veil over a block waiting to be unlocked: lighter, so it reads as land that will come. */
  purchasableColor: number;
  purchasableAlpha: number;
  /** Frame inside the edge of a block waiting to be unlocked (flat px, before the projection). */
  borderColor: number;
  borderAlpha: number;
  borderWidth: number;
  /** Whole-number scale of the 16 px lock icon, so its texels stay square. */
  lockScale: number;
  /** A click on locked land: the lock shakes, or the tile flashes. */
  nudgeMs: number;
  nudgePx: number;
  flashColor: number;
  flashAlpha: number;
  /** Dev tile grid. */
  gridColor: number;
  gridAlpha: number;
  gridWidth: number;
}

export const RenderConfig: RenderConfigValues = {
  viewMode: 'isometric',
  isoSquash: 0.5,
  tileSize: 64,
  gridWidth: 24,
  gridHeight: 16,
  minZoom: 0.5,
  maxZoom: 3,
  defaultZoom: 1,
  pixelArt: true,
  worldSeed: 1337,
  grassVariants: 8,
  pathVariants: 4,
  tuftVariants: 3,
  flowerVariants: 3,
  tuftChance: 0.08,
  flowerChance: 0.02,
  gridBorder: false,
  cropSpriteAnchor: { x: 0.5, y: 1 },
  hoverColor: 0xffffff,
  hoverAlpha: 0.25,
  witheredTint: 0x8a7a5a,
  showDryWarning: false,
  animationsEnabled: true,
  dragThresholdPx: 5,
  sickleRadiusPx: 12,
  zoomStep: 1.1,
  // Room for `waterDropsPerPlot` on every plot of a full 24 × 16 field.
  maxEffectSprites: 1600,
  waterDropsPerPlot: 4,
  harvestSparkleMin: 3,
  harvestSparkleMax: 5,
  matureBobAmplitude: 0.02,
  matureBobMs: 1200,
  cameraVisibleFraction: 0.25,
  land: {
    lockedColor: 0x10200c,
    lockedAlpha: 0.32,
    purchasableColor: 0x2a0f24,
    purchasableAlpha: 0.16,
    borderColor: 0xf6e7c1,
    borderAlpha: 0.85,
    borderWidth: 4,
    lockScale: 3,
    nudgeMs: 320,
    nudgePx: 4,
    flashColor: 0xd4262c,
    flashAlpha: 0.35,
    gridColor: 0xffffff,
    gridAlpha: 0.35,
    gridWidth: 1,
  },
  maxResolution: 2,
  wetOverlayAlpha: 1,
  animation: {
    plantPopMs: 180,
    stagePulseMs: 220,
    stagePulseScale: 1.12,
    harvestPopMs: 260,
    harvestRisePx: 8,
    witherFadeMs: 400,
    waterFadeMs: 150,
    waterDropMs: 650,
    waterDropStaggerMs: 180,
    clearFadeMs: 150,
    tillMs: 120,
    tillStartScale: 0.9,
    dayEndFadeMs: 200,
  },
  flood: { cover: { growing: 0.75, ripe: 0.1, storm: 0.92 }, frames: 12, frameMs: 130, alpha: 0.88, fillMs: 900, stormFillMs: 8000, startScale: 0.5 },
  weather: {
    fadeMs: 1000,
    maxParticles: 2000,
    precipitation: {
      rainy: { kind: 'rain', density: 3.5, speed: 620, fallPx: 260, slant: 0.2, swayPx: 0, splashMs: 140, tint: 0x24406a, tintAlpha: 0.16 },
      stormy: { kind: 'storm', density: 8, speed: 950, fallPx: 340, slant: 0.5, swayPx: 0, splashMs: 110, tint: 0x141c3c, tintAlpha: 0.36 },
      snowy: { kind: 'snow', density: 1.6, speed: 60, fallPx: 160, slant: 0.15, swayPx: 4, splashMs: 0, tint: 0xc8dcf0, tintAlpha: 0.14 },
    },
    windFadeMs: 2500,
    wind: {
      stormy: { swayScale: 4.5, swaySpeed: 2.4, leanDegrees: -5, trunkShare: 0.4, supportedShare: 0.35, streakDensity: 0.07, leafDensity: 0.13, streakSpeed: 1100, leafSpeed: 520, streakAlpha: 0.6 },
    },
    lightning: {
      stormy: { gapMs: { min: 4000, max: 11_000 }, flashMs: 480, flashAlpha: 0.5, flashColor: 0xdfe8ff, thunderDelayMs: { min: 200, max: 2500 } },
    },
    floods: ['stormy'],
    floodDelayMs: 10_000,
  },
  season: SeasonLookConfig,
  tree: {
    treeStagePulseMs: 220,
    stagePulseScale: 1.08,
    appleStaggerMs: 60,
    applePopMs: 160,
    applePopOvershoot: 1.2,
    applePickMs: 180,
    applePickLiftPx: 6,
    appleFallMs: 350,
    idleSwayDegrees: 1,
    idleSwayPeriodMs: 3000,
    maxSwayedTreesPerFrame: 400,
    enableAppleFall: false,
    enableSeasonalVisuals: true,
    shadowAlpha: 0.25,
    slotJitter: 0.04,
    appleSizeByRipeness: { unripe: 0.1875, ripening: 0.21875, ripe: 0.25 },
    defaultFruitSlots: [
      { x: -0.35, y: -0.05 },
      { x: 0.1, y: -0.3 },
      { x: 0.3, y: 0.05 },
      { x: -0.1, y: 0.2 },
      { x: 0.4, y: -0.2 },
      { x: -0.3, y: -0.35 },
      { x: 0, y: 0 },
      { x: 0.2, y: 0.3 },
    ],
    blossomCount: 6,
    blossomVariants: 2,
    pixelDetail: 2,
    unitPx: 32,
    shapeVariants: 6,
    shapeJitter: 0.15,
    seasonTintMs: 600,
    stageFadeFrom: 0.4,
  },
};

export function createRenderConfig(overrides: Partial<RenderConfigValues> = {}): RenderConfigValues {
  return {
    ...RenderConfig,
    ...overrides,
    animation: { ...RenderConfig.animation, ...overrides.animation },
    flood: { ...RenderConfig.flood, ...overrides.flood },
    weather: { ...RenderConfig.weather, ...overrides.weather },
    season: { ...RenderConfig.season, ...overrides.season },
    tree: { ...RenderConfig.tree, ...overrides.tree },
    land: { ...RenderConfig.land, ...overrides.land },
  };
}
