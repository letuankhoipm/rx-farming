import { lerpColor } from '@core/graphics/color.func';

/** Shared colours and tone ramps of the pixel-art plant textures (light from the upper left). */
export const PIXEL_OUTLINE = 0x141824;
export const PIXEL_LEAF_LIGHT = 0xffe97a;
export const PIXEL_LEAF_SHADOW = 0x0a2a30;
export const PIXEL_TRUNK_LIGHT = 0xe0a070;
export const PIXEL_TRUNK_SHADOW = 0x2a1420;
export const BARK_PALE = 0xf2e2c4;
/** Grass blades at trunk feet and bed edges: root, middle, tip. */
export const GRASS_BLADE_TONES = [0x3f7f2e, 0x5fa33a, 0x9cc858];

export interface LeafTones {
  deep: number;
  dark: number;
  mid: number;
  light: number;
  spec: number;
}

export interface BarkTones {
  pale: number;
  crevice: number;
  shadow: number;
  mid: number;
  light: number;
}

/** Four stepped foliage tones plus a specular accent, all derived from the species' canopy colour. */
export function leafTones(base: number): LeafTones {
  return {
    deep: lerpColor(base, PIXEL_LEAF_SHADOW, 0.62),
    dark: lerpColor(base, PIXEL_LEAF_SHADOW, 0.3),
    mid: base,
    light: lerpColor(base, PIXEL_LEAF_LIGHT, 0.4),
    spec: lerpColor(base, PIXEL_LEAF_LIGHT, 0.7),
  };
}

export interface PetalTones {
  light: number;
  mid: number;
  shadow: number;
  rim: number;
}

/** Four petal tones, all derived from the flower's one colour. */
export function petalTones(color: number): PetalTones {
  return {
    light: lerpColor(color, 0xffffff, 0.35),
    mid: color,
    shadow: lerpColor(color, PIXEL_OUTLINE, 0.3),
    rim: lerpColor(color, PIXEL_OUTLINE, 0.68),
  };
}

/** Leaves of a dead flower plant. */
export const FADED_LEAF = 0xc9a343;

/** Soil heaped round the foot of a root crop's root. */
export const ROOT_SOIL = 0x8a5a34;

/** Leaves turning in autumn: each leaf takes one of these as its base colour. */
export const AUTUMN_LEAF_COLORS: readonly number[] = [0xe8b83a, 0xe89a30, 0xdc6a2a, 0xc2452a];

/** Warm pale light used on soft, living stems (works for green and brown stems alike). */
export const PIXEL_STEM_LIGHT = 0xf4f0b0;

/**
 * Tone ramp of a soft herbaceous stem, derived from `trunk.color` alone: lit toward a warm pale yellow, shaded toward
 * the foliage shadow. A green colour gives a green pseudo-stem, a brown one a dry brown stem.
 */
export function stemTones(color: number): BarkTones {
  return {
    pale: lerpColor(color, PIXEL_STEM_LIGHT, 0.55),
    crevice: lerpColor(color, PIXEL_OUTLINE, 0.55),
    shadow: lerpColor(color, PIXEL_LEAF_SHADOW, 0.35),
    mid: color,
    light: lerpColor(color, PIXEL_STEM_LIGHT, 0.28),
  };
}

/** Neutral tone ramp of a plant support (concrete, wood, metal), all derived from its one colour. */
export function woodTones(color: number): BarkTones {
  return {
    pale: lerpColor(color, 0xffffff, 0.4),
    crevice: lerpColor(color, PIXEL_OUTLINE, 0.6),
    shadow: lerpColor(color, PIXEL_OUTLINE, 0.3),
    mid: color,
    light: lerpColor(color, 0xffffff, 0.2),
  };
}

export function barkTones(color: number): BarkTones {
  return {
    pale: lerpColor(color, BARK_PALE, 0.72),
    crevice: lerpColor(color, PIXEL_OUTLINE, 0.65),
    shadow: lerpColor(color, PIXEL_TRUNK_SHADOW, 0.55),
    mid: color,
    light: lerpColor(color, PIXEL_TRUNK_LIGHT, 0.45),
  };
}
