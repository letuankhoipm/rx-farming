import { Ripeness, RootForm } from '@farming/index';
import { PixelCanvas } from '../pixel-canvas';
import { PetalTones } from '../pixel-palette';

/**
 * Pixel-art root of a root crop, in one of two forms: a `taproot` (radish, carrot) standing upright with its shoulder
 * out of the soil, or a `tuber` (potato) lying half out of it. Also the root once it is pulled. Drawn pixel by pixel from
 * formulas, lit from the upper left, with a dark contour. Canvases are in grid px (`k` per logical px).
 */

/** How far each ripeness has come: width of the root and how much of it shows above the ground. */
const ROOT_STAGE: Record<Ripeness, { width: number; rise: number }> = {
  unripe: { width: 0.7, rise: 0.35 },
  ripening: { width: 0.85, rise: 0.65 },
  ripe: { width: 1, rise: 1 },
};

/**
 * Proportions of each form, all over the ripe width: height above the ground; share of the height, from the top, that
 * rounds off; share tinted like the leaves (0 = none); length of a pulled root; and where it starts to taper (1 = never).
 */
const ROOT_FORM: Record<RootForm, { rise: number; crown: number; shoulder: number; pulled: number; taper: number }> = {
  taproot: { rise: 1.3, crown: 0.22, shoulder: 0.32, pulled: 2.4, taper: 0.45 },
  tuber: { rise: 0.72, crown: 1, shoulder: 0, pulled: 1.4, taper: 1 },
};
/** A tuber's body is the top of an ellipse this much taller than the part that shows: most of the oval sits above the soil. */
const TUBER_DEPTH = 1.25;
/** Eyes on a tuber's skin, as (across, down) inside its body. */
const TUBER_EYES: readonly [number, number][] = [[-0.35, 0.35], [0.25, 0.25], [0.45, 0.7], [-0.05, 0.75]];
/** Soil heaped round the foot: half width over the root's, and height over its width. */
const SOIL_SPREAD = 0.8;
const SOIL_HEIGHT = 0.2;
/** Faint rings across a taproot (where its side roots grew), as shares of the height below the shoulder. */
const ROOT_RINGS: readonly number[] = [0.45, 0.68];
const ROOT_MARGIN_PX = 1;
/** Light / shadow borders across the root (-1 lit side .. 1 shaded side). */
const ROOT_LIT = -0.4;
const ROOT_SHADED = 0.4;

export interface RootLook {
  form: RootForm;
  ripeness: Ripeness;
  /** Body tones, from the ripeness colour. */
  body: PetalTones;
  /** Tones of the shoulder, the part nearest the leaves (taproot only). */
  shoulder: PetalTones;
  /** Tones of the soil heaped round its foot. */
  soil: PetalTones;
}

/** Logical size of the root above the ground at a ripeness, for a ripe width of `d` px. */
export function rootSize(form: RootForm, d: number, ripeness: Ripeness): { width: number; height: number } {
  const stage = ROOT_STAGE[ripeness];
  return { width: Math.max(2, Math.round(d * stage.width)), height: Math.max(2, Math.round(d * ROOT_FORM[form].rise * stage.rise)) };
}

/** Logical texture size of a standing root: its foot lands on the centre, so the sprite stands and sways on it. */
export function rootExtent(form: RootForm, d: number, ripeness: Ripeness): { width: number; height: number } {
  const body = rootSize(form, d, ripeness);
  const soil = Math.ceil(body.width * SOIL_SPREAD);
  const half = Math.max(Math.ceil(body.width / 2), soil) + ROOT_MARGIN_PX;
  return { width: half * 2, height: (body.height + ROOT_MARGIN_PX) * 2 };
}

/** Logical texture size of a pulled root lying on its side. */
export function pulledRootSize(form: RootForm, d: number): { width: number; height: number } {
  const across = form === 'tuber' ? Math.round(d / 1.4) : d;
  return { width: Math.round(d * ROOT_FORM[form].pulled) + ROOT_MARGIN_PX * 2, height: across + ROOT_MARGIN_PX * 2 };
}

/** The root standing in the ground with its foot on the canvas centre, and soil heaped in front of it. */
export function paintRoot(px: PixelCanvas, k: number, d: number, look: RootLook): void {
  const form = ROOT_FORM[look.form];
  const body = rootSize(look.form, d, look.ripeness);
  const foot = { x: px.width / 2, y: px.height / 2 };
  const half = (body.width * k) / 2;
  const height = body.height * k;
  const root = new PixelCanvas(px.width, px.height);
  for (let y = Math.floor(foot.y - height); y < foot.y; y++) {
    // v runs from the top of the root (0) down to the ground (1).
    const v = (y + 0.5 - (foot.y - height)) / height;
    const width = half * (look.form === 'tuber' ? _tuberWidth(v) : _crown(v, form.crown));
    for (let x = Math.floor(foot.x - width); x < foot.x + width; x++) {
      const across = (x + 0.5 - foot.x) / width;
      if (Math.abs(across) > 1) continue;
      const tones = v < form.shoulder + Math.abs(across) * 0.08 ? look.shoulder : look.body;
      root.set(x, y, _ring(look.form, k, across, v, height) ? tones.shadow : _side(tones, across - (1 - v) * 0.15));
    }
  }
  if (look.form === 'tuber' && k > 1) _eyes(root, foot, half, height, look.body.shadow);
  root.outline(look.body.rim);
  _over(px, root);
  _soil(px, k, foot, Math.max(half * SOIL_SPREAD * 2, half + k), look.soil, body.width);
}

/** A pulled root lying on its side: a taproot's crown on the left tapering to a thin tail, or a whole oval tuber. */
export function paintPulledRoot(px: PixelCanvas, k: number, d: number, look: Omit<RootLook, 'ripeness' | 'soil'>): void {
  const form = ROOT_FORM[look.form];
  const left = ROOT_MARGIN_PX * k;
  const length = px.width - left * 2;
  const mid = px.height / 2;
  const half = (px.height - left * 2) / 2;
  const layer = new PixelCanvas(px.width, px.height);
  for (let x = Math.floor(left); x < left + length; x++) {
    const t = (x + 0.5 - left) / length;
    const width = half * (look.form === 'tuber' ? Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)) : t < form.crown / 2 ? _crown(t * 2, form.crown) : t < form.taper ? 1 : Math.max(0.12, 1 - ((t - form.taper) / (1 - form.taper)) ** 0.8));
    for (let y = Math.floor(mid - width); y < mid + width; y++) {
      const across = (y + 0.5 - mid) / width;
      layer.set(x, y, _side(t < form.shoulder / 2 ? look.shoulder : look.body, across));
    }
  }
  if (look.form === 'tuber' && k > 1) TUBER_EYES.forEach(([u, v]) => _dot(layer, left + length * (0.5 + u * 0.4), mid + half * (v - 0.5), look.body.shadow));
  layer.outline(look.body.rim);
  _over(px, layer);
}

/** Half width of a taproot down its height (0 = top of the crown): a rounded crown on a straight body. */
function _crown(v: number, crown: number): number {
  if (v >= crown) return 1;
  const t = 1 - v / crown;
  return Math.max(0.35, Math.sqrt(1 - t * t));
}

/** Half width of a tuber down the part that shows: the top of a flat ellipse, cut by the ground. */
function _tuberWidth(v: number): number {
  const e = 1 - (v / TUBER_DEPTH) * 2;
  return Math.max(0.3, Math.sqrt(Math.max(0, 1 - e * e)));
}

/** Faint rings across a taproot, away from its lit edge. */
function _ring(form: RootForm, k: number, across: number, v: number, height: number): boolean {
  if (form !== 'taproot' || k <= 1 || across <= -0.2 || across >= 0.6) return false;
  const shoulder = ROOT_FORM.taproot.shoulder;
  return ROOT_RINGS.some((r) => Math.abs(v - (shoulder + (1 - shoulder) * r)) * height < 0.5);
}

/** A few dark eyes on a tuber's skin, only where the body is. */
function _eyes(root: PixelCanvas, foot: { x: number; y: number }, half: number, height: number, color: number): void {
  TUBER_EYES.forEach(([u, v]) => _dot(root, foot.x + u * half, foot.y - height + v * height, color));
}

function _dot(layer: PixelCanvas, x: number, y: number, color: number): void {
  const at = { x: Math.floor(x), y: Math.floor(y) };
  if (at.x >= 0 && at.y >= 0 && at.x < layer.width && at.y < layer.height && layer.filled(at.x, at.y)) layer.set(at.x, at.y, color);
}

/** Soil heaped round the foot, in front of the root: the near half of a flat mound. */
function _soil(px: PixelCanvas, k: number, foot: { x: number; y: number }, half: number, tones: PetalTones, width: number): void {
  const layer = new PixelCanvas(px.width, px.height);
  const ry = Math.max(k, width * SOIL_HEIGHT * k);
  for (let y = Math.floor(foot.y - ry); y < foot.y + ry; y++) {
    for (let x = Math.floor(foot.x - half); x < foot.x + half; x++) {
      const u = (x + 0.5 - foot.x) / half;
      const w = (y + 0.5 - foot.y) / ry;
      if (u * u + w * w > 1) continue;
      // Only the front lip covers the root; the back half is hidden behind it in the ground.
      if (w < -0.35 + u * u * 0.35) continue;
      layer.set(x, y, w < 0 ? tones.light : u > 0.45 ? tones.shadow : tones.mid);
    }
  }
  layer.outline(tones.rim);
  _over(px, layer);
}

function _side(tones: PetalTones, across: number): number {
  return across < ROOT_LIT ? tones.light : across < ROOT_SHADED ? tones.mid : tones.shadow;
}

/** Copies every filled pixel of `top` over `base` (same size). */
function _over(base: PixelCanvas, top: PixelCanvas): void {
  for (let y = 0; y < top.height; y++) for (let x = 0; x < top.width; x++) if (top.filled(x, y)) base.set(x, y, top.get(x, y));
}

/** How far (px) the foot of a leaf rosette hides below the crown of the root it grows from. */
export const ROOT_LEAF_SINK = 3;

/**
 * Height (px) to raise the leaves of a root crop so they grow from the crown of a standing root whose texture is
 * `textureHeight` px tall (`rootExtent`: the foot is on the texture centre); 0 when the root barely shows.
 */
export function rootLeafLift(textureHeight: number): number {
  return Math.max(0, Math.round(textureHeight / 2) - ROOT_MARGIN_PX - ROOT_LEAF_SINK);
}
