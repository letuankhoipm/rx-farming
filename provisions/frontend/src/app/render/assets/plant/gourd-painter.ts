import { lerpColor } from '@core/graphics/color.func';
import { BunchPose, bunchExtent } from './herbaceous-painter';
import { PixelCanvas } from '../pixel-canvas';
import { PIXEL_OUTLINE } from '../pixel-palette';

/** Pixel-art bottle gourd: a large lower bulb and a small upper one joined by a narrow waist, under a waxy bloom. */

/** Gourd height, stalk not counted, over its width. */
const GOURD_HEIGHT = 1.7;
/** Upper bulb width over the lower one's, and waist width over the upper bulb's. */
const GOURD_UPPER = 0.7;
const GOURD_WAIST = 0.6;
/** Half-heights of the two bulbs, each over its own half-width. */
const GOURD_LOWER_RISE = 0.98;
const GOURD_UPPER_RISE = 1.08;
const GOURD_SHADOW = 0.26;
const GOURD_LIGHT = 0.32;
const GOURD_BLOOM = 0.75;
const GOURD_RIM = 0.7;
/** Where across a bulb (-1 left .. 1 right) the bloom lies, and how far up and down it. */
const BLOOM_FROM = -0.62;
const BLOOM_HEIGHT = 0.45;
const GOURD_STALK = 0x6b7a36;
const STALK_WIDTH_PX = 1;

/** Upright gourd of width `size` on a stalk of `stalk` px, in logical px. */
export function gourdSize(size: number, stalk: number): { width: number; height: number } {
  return { width: Math.round(size / 2) * 2, height: Math.round(size * GOURD_HEIGHT) + stalk };
}

/** Texture size that holds the gourd leaning by `tilt` degrees about its centre. */
export function gourdExtent(size: number, stalk: number, tilt: number): { width: number; height: number } {
  const { width, height } = gourdSize(size, stalk);
  return tilt === 0 ? { width, height } : bunchExtent(width, height, { tilt, bend: 0 } satisfies BunchPose);
}

/**
 * Paints a gourd of `size` logical px, its centre on the canvas centre and leaning `tilt` degrees clockwise (90 = lying
 * down). Every pixel is mapped back to the upright fruit, so the edge stays crisp at any angle.
 */
export function paintGourd(px: PixelCanvas, k: number, color: number, size: number, stalk: number, tilt = 0): void {
  const upright = gourdSize(size, stalk);
  const height = upright.height * k;
  const top = stalk * k;
  const lower = { half: (upright.width * k) / 2, y: 0 };
  const upper = { half: lower.half * GOURD_UPPER, y: 0 };
  lower.y = height - lower.half * GOURD_LOWER_RISE;
  upper.y = top + upper.half * GOURD_UPPER_RISE;
  const waist = upper.half * GOURD_WAIST;
  const shadow = lerpColor(color, PIXEL_OUTLINE, GOURD_SHADOW);
  const light = lerpColor(color, 0xffffff, GOURD_LIGHT);
  const bloom = lerpColor(color, 0xffffff, GOURD_BLOOM);

  const bulbAt = (y: number, bulb: { half: number; y: number }, rise: number): number => {
    const ny = (y - bulb.y) / (bulb.half * rise);
    return Math.abs(ny) >= 1 ? 0 : bulb.half * Math.sqrt(1 - ny * ny);
  };
  const angle = (tilt * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const stem = new PixelCanvas(px.width, px.height);
  for (let cy = 0; cy < px.height; cy++) {
    for (let cx = 0; cx < px.width; cx++) {
      const dx = cx + 0.5 - px.width / 2;
      const dy = cy + 0.5 - px.height / 2;
      const x = dx * cos + dy * sin;
      const y = dy * cos - dx * sin + height / 2;
      if (y >= 0 && y < top + k && Math.abs(x) <= (STALK_WIDTH_PX * k) / 2) stem.set(cx, cy, GOURD_STALK);

      const low = bulbAt(y, lower, GOURD_LOWER_RISE);
      const high = bulbAt(y, upper, GOURD_UPPER_RISE);
      const half = Math.max(low, high, y > upper.y && y < lower.y ? waist : 0);
      if (Math.abs(x) >= half) continue;
      const bulb = low >= high ? lower : upper;
      const nx = x / bulb.half;
      const ny = (y - bulb.y) / bulb.half;
      const lit = -(nx * 0.75 + ny * 0.5);
      const onBloom = x >= bulb.half * BLOOM_FROM && x < bulb.half * BLOOM_FROM + k && Math.abs(ny + 0.1) < BLOOM_HEIGHT;
      px.set(cx, cy, onBloom ? bloom : lit > 0.3 ? light : lit < -0.35 ? shadow : color);
    }
  }
  px.outline(lerpColor(color, PIXEL_OUTLINE, GOURD_RIM));
  px.underlay(stem);
}
