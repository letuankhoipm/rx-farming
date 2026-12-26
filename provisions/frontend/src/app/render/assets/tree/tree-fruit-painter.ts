import { Ripeness } from '@farming/index';
import { lerpColor } from '@core/graphics/color.func';
import { Texture } from 'pixi.js';
import { PixelCanvas, PixelShader } from '../pixel-canvas';
import { PIXEL_OUTLINE } from '../pixel-palette';

/** Builds a pixel-art texture of the given logical size on the tree factory's finer grid. */
export type PixelTexture = (width: number, height: number, build: (px: PixelCanvas, k: number) => void) => Texture;

const FULL_TURN = Math.PI * 2;
export const APPLE_STEM = 0x5a3a1c;
const APPLE_LEAF = 0x3f8a2a;
const APPLE_HIGHLIGHT = 0xffffff;
/** Below this radius a fruit gets a softer outline so the few inner pixels still read as its colour. */
const SMALL_FRUIT_RADIUS = 3;
const FALLEN_FLATTEN = 0.7;
/** Pear sprite height over its width, and its neck lobe relative to the belly radius. */
const PEAR_HEIGHT = 1.35;
const PEAR_NECK_WIDTH = 0.55;
const PEAR_NECK_HEIGHT = 0.72;
/**
 * Mango: sprite width and height (stem included) per fruit size. Its kidney-shaped body is swept along a curved spine
 * from the shoulder under the stem (top right) to the tip (bottom left), bowing out to the right; the spine's start,
 * bend and end are fractions of the sprite's width (`x`) and of its height below the stem (`y`). The body's radius is
 * `MANGO_RADIUS` of the width in the middle, `MANGO_SWELL` less at both ends, and thins toward the tip.
 */
const MANGO_WIDTH = 1.1;
const MANGO_HEIGHT = 1.5;
const MANGO_SPINE = [
  { x: 0.6, y: 0.25 },
  { x: 0.66, y: 0.6 },
  { x: 0.38, y: 0.75 },
];
const MANGO_RADIUS = 0.34;
const MANGO_SWELL = 0.08;
/** The tip is this much thinner than the shoulder. */
const MANGO_TIP = 0.12;
const MANGO_SAMPLES = 24;
const MANGO_LEAF = 0x5a8a3c;
const MANGO_LEAF_DARK = 0x3a6a2e;
/** Durian: hanging height over width, spike length and base width over the fruit width, stalk length in `k`. */
const DURIAN_HEIGHT = 1.3;
const DURIAN_SPIKE = 0.17;
const DURIAN_SPIKE_BASE = 1.1;
const DURIAN_STALK = 2;
const DURIAN_FALLEN_HEIGHT = 0.8;
/**
 * Hairy fruit (rambutan): spine length over the fruit size (in grid px, at least `MIN_HAIR_PX`), how far a spine curls
 * sideways over its length, rim px per spine, the pale yellow-green that tints the spine tips, how much of each spine
 * is tip, and the spacing (in body radii) of the curls seen across the skin.
 */
const HAIRY_LENGTH = 0.24;
const MIN_HAIR_PX = 2;
const HAIRY_CURL = 0.55;
const HAIRY_SPACING = 1.5;
const HAIRY_TIP = 0xd9e07a;
const HAIRY_TIP_SHARE = 0.34;
const HAIRY_CURL_STEP = 0.62;
/** Beaded pod (tamarind): length and width per fruit size; bead radius per pod width; stalk above a hanging pod (px). */
const BEADED_LENGTH = 2.3;
const BEADED_WIDTH = 1;
const BEADED_BEAD = 0.34;
const BEADED_STALK = 2;
const MIN_BEADED_PX = 5;
/** Bead sizes from the stem end to the tip: the tip bead is the smallest. */
const BEADED_SIZES = [1, 0.97, 0.93, 0.85];
/** Each bead's pale middle, as in a tamarind's lumpy shell. */
const BEADED_PALE = 0.25;

/** The fruit sprites of the trees: hanging on the branch and fallen to the ground. */
export class TreeFruitPainter {
  constructor(
    private readonly _pixelTexture: PixelTexture,
    private readonly _detailOf: () => number,
  ) {}

  /** Grid pixels per logical px. */
  private get _detail(): number {
    return this._detailOf();
  }

  /** Round fruit: outlined, shaded from the upper left, a specular glint, stem and (when ripe) a leaf. */
  public apple(color: number, ripeness: Ripeness, d: number): Texture {
    return this._pixelTexture(d, d, (px, k) => {
      const size = px.width;
      const radius = (size - k) / 2;
      this._fruitBody(px, size / 2, k + radius, radius, radius, color, k);
      const stemX = Math.floor(size / 2 - k / 2);
      for (let y = 0; y < k + 1; y++) for (let x = 0; x < Math.max(1, k - 1); x++) px.set(stemX + x, y, APPLE_STEM);
      if (ripeness === 'ripe') for (let x = 1; x <= 2 * k; x++) px.set(stemX + x, Math.min(k - 1, Math.floor(x / k)), APPLE_LEAF);
    });
  }

  public fallenApple(color: number, d: number): Texture {
    const h = Math.max(3, Math.round(d * FALLEN_FLATTEN));
    return this._pixelTexture(d, h, (px, k) => this._fruitBody(px, px.width / 2, px.height / 2, px.width / 2, px.height / 2, color, k));
  }

  /**
   * Hairy fruit (rambutan): a round body as `_apple` draws it, ringed with soft spines that curl the same way round the
   * fruit, dark on the shaded lower right and fading to pale yellow-green tips, with short curls across the skin. A
   * hanging fruit has no spines under its stem (and a leaf there when ripe); a fallen one lies a little squashed.
   */
  public hairy(color: number, ripeness: Ripeness, d: number, hanging: boolean): Texture {
    const k = this._detail;
    const hair = Math.max(MIN_HAIR_PX, Math.round(d * k * HAIRY_LENGTH));
    const margin = Math.ceil(hair / k);
    const width = d + 2 * margin;
    const height = hanging ? width + 1 : Math.max(3, Math.round(width * (1 + FALLEN_FLATTEN) / 2));
    return this._pixelTexture(width, height, (px) => {
      const rx = (d * k - k) / 2;
      const ry = hanging ? rx : rx * FALLEN_FLATTEN;
      const cx = px.width / 2;
      const cy = px.height - margin * k - ry - (hanging ? 0 : 0.5);
      this._fruitBody(px, cx, cy, rx, ry, color, k);
      const small = Math.min(rx, ry) < SMALL_FRUIT_RADIUS * k;
      const lit = lerpColor(color, APPLE_HIGHLIGHT, 0.2);
      const shaded = lerpColor(color, PIXEL_OUTLINE, small ? 0.3 : 0.45);
      const tip = lerpColor(color, HAIRY_TIP, 0.7);

      // Spines round the rim, each leaving the skin square to it and curling clockwise as it goes out.
      const count = Math.max(10, Math.round((Math.PI * (rx + ry)) / HAIRY_SPACING));
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * FULL_TURN + 0.2;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        if (hanging && dy < -0.85) continue;
        const length = hair * (0.8 + 0.4 * (((i * 7) % 5) / 4));
        const base = -(dx * 0.6 + dy * 0.8) > 0 ? lit : shaded;
        for (let t = 0; t <= length; t += 0.5) {
          const curl = HAIRY_CURL * hair * (t / length) ** 2;
          const x = cx + dx * (rx + 0.5 + t) - dy * curl;
          const y = cy + dy * (ry + 0.5 + t) + dx * curl;
          px.set(Math.floor(x), Math.floor(y), t > length * (1 - HAIRY_TIP_SHARE) ? tip : base);
        }
      }

      // Curls across the skin: a pale hook with a dark tail, on a staggered grid inside the body.
      const step = Math.max(3, Math.round(rx * HAIRY_CURL_STEP));
      for (let gy = -ry, row = 0; gy <= ry; gy += step, row++) {
        for (let gx = -rx + (row % 2) * (step / 2); gx <= rx; gx += step) {
          if ((gx / rx) ** 2 + (gy / ry) ** 2 > 0.5) continue;
          const x = Math.round(cx + gx);
          const y = Math.round(cy + gy);
          px.set(x, y, tip);
          px.set(x + 1, y + 1, shaded);
        }
      }
      px.set(Math.round(cx - rx * 0.4), Math.round(cy - ry * 0.4), lerpColor(color, APPLE_HIGHLIGHT, 0.8));
      if (!hanging) return;
      const stemX = Math.floor(cx - k / 2);
      for (let y = 0; y < cy - ry + 1; y++) for (let x = 0; x < Math.max(1, k - 1); x++) px.set(stemX + x, y, APPLE_STEM);
      if (ripeness === 'ripe') for (let x = 1; x <= 2 * k; x++) px.set(stemX + x, Math.min(k - 1, Math.floor(x / k)), APPLE_LEAF);
    });
  }

  /**
   * Durian: an oval husk studded with big pointed pyramid spikes (each lit on its upper-left face, shaded on the other,
   * with a dark crease at its foot), hanging from a short brown stalk, or lying on its side when fallen.
   */
  public durian(color: number, d: number, hanging: boolean): Texture {
    const height = hanging ? Math.round(d * DURIAN_HEIGHT) : Math.max(6, Math.round(d * DURIAN_FALLEN_HEIGHT));
    return this._pixelTexture(d, height, (px, k) => {
      const spike = Math.max(3, Math.round(px.width * DURIAN_SPIKE));
      const stalk = hanging ? DURIAN_STALK * k : 0;
      const rx = px.width / 2 - spike - 0.5;
      const ry = (px.height - stalk) / 2 - spike - 0.5;
      const cx = px.width / 2;
      const cy = stalk + ry + spike;
      this._fruitBody(px, cx, cy, rx, ry, color, k);
      const crease = lerpColor(color, PIXEL_OUTLINE, 0.6);
      const shadow = lerpColor(color, PIXEL_OUTLINE, 0.35);
      const light = lerpColor(color, APPLE_HIGHLIGHT, 0.45);
      const tip = lerpColor(color, APPLE_HIGHLIGHT, 0.75);
      const baseWidth = spike * DURIAN_SPIKE_BASE;

      // One spike: base centre, outward direction, length. Its two faces are split along its own axis.
      const drawSpike = (bx: number, by: number, dx: number, dy: number, length: number, width: number): void => {
        const facing = -(-dy * 0.6 + dx * 0.8);
        for (let t = 0; t <= length; t += 0.5) {
          const half = (width / 2) * (1 - t / length);
          for (let o = -half; o <= half; o += 0.5) {
            const face = o * facing >= 0 ? light : shadow;
            const tone = t < 1 ? crease : t > length - 1 ? (face === light ? tip : face) : face;
            px.set(Math.floor(bx + dx * t - dy * o), Math.floor(by + dy * t + dx * o), tone);
          }
        }
      };

      // Outer ring, drawn from the back (shaded lower right) to the front so the near spikes overlap their neighbours.
      const count = Math.max(8, Math.round((Math.PI * (rx + ry)) / (baseWidth * 0.7)));
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * FULL_TURN;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        if (hanging && dy < -0.9 && Math.abs(dx) < 0.3) continue;
        const length = spike * (0.9 + 0.25 * (((i * 7) % 5) / 4));
        drawSpike(cx + dx * (rx - 1.5), cy + dy * (ry - 1.5), dx, dy, length + 1.5, baseWidth);
      }

      // Spikes seen head-on across the husk: small three-pixel pyramids on a staggered grid.
      const step = Math.max(4, Math.round(spike * 1.3));
      for (let gy = -ry * 0.7, row = 0; gy <= ry * 0.7; gy += step, row++) {
        for (let gx = -rx * 0.75 + (row % 2) * (step / 2); gx <= rx * 0.75; gx += step) {
          if ((gx / rx) ** 2 + (gy / ry) ** 2 > 0.55) continue;
          const x = Math.round(cx + gx);
          const y = Math.round(cy + gy);
          px.set(x, y, tip);
          px.set(x - 1, y + 1, light);
          px.set(x, y + 1, color);
          px.set(x + 1, y + 1, shadow);
          px.set(x - 1, y + 2, crease);
          px.set(x, y + 2, crease);
          px.set(x + 1, y + 2, crease);
        }
      }
      if (hanging) for (let y = 0; y < cy - ry + 1; y++) for (let x = 0; x < Math.max(2, k); x++) px.set(Math.floor(cx - k / 2) + x, y, APPLE_STEM);
      px.outline(PIXEL_OUTLINE);
    });
  }

  /** Pear: a narrow neck on a round belly, stem leaning right, a glint on the neck and on the belly. */
  public pear(color: number, ripeness: Ripeness, d: number): Texture {
    return this._pixelTexture(d, Math.round(d * PEAR_HEIGHT), (px, k) => {
      const w = px.width;
      const stem = k + 1;
      const belly = (w - k) / 2;
      const bellyY = px.height - belly - 0.5;
      const neck = { cx: w / 2, cy: stem + belly * PEAR_NECK_HEIGHT, rx: belly * PEAR_NECK_WIDTH, ry: belly * PEAR_NECK_HEIGHT };
      this._fruitBody(px, w / 2, bellyY, belly, belly * 0.95, color, k, neck);
      const stemX = Math.floor(w / 2 - k / 2);
      for (let y = 0; y < stem; y++) for (let x = 0; x < Math.max(1, k - 1); x++) px.set(stemX + x + (y < k / 2 ? Math.ceil(k / 2) : 0), y, APPLE_STEM);
      if (ripeness === 'ripe') for (let x = 1; x <= 2 * k; x++) px.set(stemX + Math.ceil(k / 2) + x, Math.min(k - 1, Math.floor(x / k)), APPLE_LEAF);
    });
  }

  /** A fallen pear lies on its side, neck to the left. */
  public fallenPear(color: number, d: number): Texture {
    const h = Math.max(3, Math.round(d * FALLEN_FLATTEN));
    return this._pixelTexture(Math.round(d * PEAR_HEIGHT), h, (px, k) => {
      const ry = px.height / 2;
      const rx = ry / FALLEN_FLATTEN;
      const cx = px.width - rx - 0.5;
      const neck = { cx: rx * PEAR_NECK_HEIGHT + k / 2, cy: ry, rx: rx * PEAR_NECK_HEIGHT, ry: ry * PEAR_NECK_WIDTH };
      this._fruitBody(px, cx, ry, rx, ry, color, k, neck);
    });
  }

  /**
   * Mango: a kidney-shaped body leaning aslant, its shoulder high on the right under a short stem, its tip low on the
   * left, with a long leaf drooping to the right of the stem when ripe. A fallen mango lies on its side, tip to the
   * left, no stem. Every pixel is shaded by the nearest point of the spine, so the body has no seam.
   */
  public mango(color: number, ripeness: Ripeness, d: number, hanging: boolean): Texture {
    const width = Math.max(4, Math.round(d * MANGO_WIDTH));
    const height = Math.round(d * MANGO_HEIGHT);
    const size = hanging ? { w: width, h: height } : { w: height - 1, h: Math.max(3, Math.round(width * FALLEN_FLATTEN)) };
    return this._pixelTexture(size.w, size.h, (px, k) => {
      const stem = hanging ? k + 1 : 0;
      const across = hanging ? px.width : px.height;
      const along = (hanging ? px.height : px.width) - stem;
      // The spine is given for a hanging mango; a fallen one is turned a quarter turn.
      const place = (p: { x: number; y: number }) => (hanging ? { x: p.x * across, y: stem + p.y * along } : { x: (1 - p.y) * along, y: p.x * across });
      const [a, c, b] = MANGO_SPINE.map(place);
      const radius = MANGO_RADIUS * across;
      const spine = Array.from({ length: MANGO_SAMPLES + 1 }, (_, i) => {
        const t = i / MANGO_SAMPLES;
        const s = 1 - t;
        const r = radius * (1 - MANGO_SWELL * (1 - Math.sin(Math.PI * t))) * (1 - MANGO_TIP * t);
        return { x: s * s * a.x + 2 * s * t * c.x + t * t * b.x, y: s * s * a.y + 2 * s * t * c.y + t * t * b.y, r };
      });
      const small = radius < SMALL_FRUIT_RADIUS * k;
      const shade = this._fruitShader(color, small);
      for (let y = 0; y < px.height; y++) {
        for (let x = 0; x < px.width; x++) {
          let best = { distance: Infinity, nx: 0, ny: 0 };
          for (const point of spine) {
            const nx = (x + 0.5 - point.x) / point.r;
            const ny = (y + 0.5 - point.y) / point.r;
            const distance = nx * nx + ny * ny;
            if (distance < best.distance) best = { distance, nx, ny };
          }
          if (best.distance <= 1) px.set(x, y, shade(best.nx, best.ny));
        }
      }
      this._fruitRim(px, color, small, spine[MANGO_SAMPLES / 2], radius * 0.3);
      // A pale streak on the upper left of the shoulder, slanting down to the left as the fruit leans, glint on top.
      const shoulder = spine[Math.round(MANGO_SAMPLES * 0.25)];
      const hx = Math.round(shoulder.x - shoulder.r * 0.35);
      const hy = Math.round(shoulder.y - shoulder.r * 0.5);
      const pale = lerpColor(color, APPLE_HIGHLIGHT, 0.5);
      for (let row = 0; row < 2 * k; row++) {
        const from = hx - Math.floor(row / 2) * (hanging ? 1 : 0);
        for (let dx = 0; dx < k + 1; dx++) if (px.filled(from + dx, hy + row)) px.set(from + dx, hy + row, pale);
      }
      px.set(hx + 1, hy, lerpColor(color, APPLE_HIGHLIGHT, 0.8));
      if (!hanging) return;
      const stemX = Math.floor(a.x);
      for (let y = 0; y < stem; y++) for (let x = 0; x < Math.max(1, k - 1); x++) px.set(stemX + x + (y < k / 2 ? Math.ceil(k / 2) : 0), y, APPLE_STEM);
      if (ripeness !== 'ripe') return;
      // A long leaf droops from the stem to the right, widest in its middle, lit along its top and dark below.
      const leaf = 3 * k;
      for (let i = 0; i <= leaf; i++) {
        const x = stemX + k + i;
        const mid = 1 + i * 0.55;
        const half = Math.max(0.5, k * 0.8 * Math.sin((Math.PI * (i + 1)) / (leaf + 2)));
        for (let y = Math.round(mid - half); y < Math.round(mid + half); y++) px.set(x, y, y < mid ? MANGO_LEAF : MANGO_LEAF_DARK);
      }
    });
  }

  /**
   * Beaded pod (tamarind): round beads pinched into a chain that bulges gently to one side, each with a dark seam where
   * it overlaps the next and a pale middle. A hanging pod hangs from a short stalk (with a leaf when ripe); a fallen one
   * lies on its side, stem end to the right.
   */
  public beadedPod(color: number, ripeness: Ripeness, d: number, hanging: boolean): Texture {
    const stalk = hanging ? BEADED_STALK : 0;
    const across = Math.max(MIN_BEADED_PX, Math.round(d * BEADED_WIDTH));
    const along = Math.round(d * BEADED_LENGTH) + stalk;
    return this._pixelTexture(hanging ? across : along, hanging ? along : across, (px, k) => {
      const cross = hanging ? px.width : px.height;
      const length = (hanging ? px.height : px.width) - stalk * k;
      const radius = cross * BEADED_BEAD;
      const bulge = Math.max(0, cross / 2 - radius - 0.5);
      const last = BEADED_SIZES.length - 1;
      const step = (length - 2 * radius) / last;
      const bead = (i: number) => {
        const a = stalk * k + radius + step * i;
        const c = cross / 2 + bulge * Math.sin((Math.PI * i) / last);
        return hanging ? { x: c, y: a, r: radius * BEADED_SIZES[i] } : { x: px.width - a, y: c, r: radius * BEADED_SIZES[i] };
      };
      // Each bead goes over the one drawn before it, up and to the left of it, so its seam falls on its shaded side.
      const order = BEADED_SIZES.map((_, i) => (hanging ? last - i : i));
      order.forEach((i) => {
        const { x, y, r } = bead(i);
        const small = r < SMALL_FRUIT_RADIUS * k;
        px.fillEllipse(x, y, r + 1, r + 1, lerpColor(color, PIXEL_OUTLINE, small ? 0.5 : 0.7));
        this._fruitBody(px, x, y, r, r, color, k);
        if (r >= 2 * k) px.fillEllipse(x - r * 0.1, y - r * 0.1, r * 0.45, r * 0.45, lerpColor(color, APPLE_HIGHLIGHT, BEADED_PALE));
        px.set(Math.round(x - r * 0.4), Math.round(y - r * 0.4), lerpColor(color, APPLE_HIGHLIGHT, 0.8));
      });
      if (!hanging) return;
      const top = bead(0);
      const stemX = Math.floor(top.x - k / 2);
      for (let y = 0; y < top.y - top.r + 1; y++) for (let x = 0; x < Math.max(1, k - 1); x++) px.set(stemX + x, y, APPLE_STEM);
      if (ripeness === 'ripe') for (let x = 1; x <= 2 * k; x++) px.set(stemX + x, Math.min(k - 1, Math.floor(x / k)), APPLE_LEAF);
    });
  }

  /** `neck` adds a second, smaller lobe (pear); it is shaded and outlined together with the body. */
  private _fruitBody(px: PixelCanvas, cx: number, cy: number, rx: number, ry: number, color: number, k: number, neck?: FruitLobe): void {
    const small = Math.min(rx, ry) < SMALL_FRUIT_RADIUS * k;
    const shade = this._fruitShader(color, small);
    if (neck) px.fillEllipse(neck.cx, neck.cy, neck.rx, neck.ry, shade);
    px.fillEllipse(cx, cy, rx, ry, shade);
    const centre = neck ? { x: (cx + neck.cx) / 2, y: (cy + neck.cy) / 2 } : { x: cx, y: cy };
    this._fruitRim(px, color, small, centre, neck ? Math.min(rx, ry) * 0.1 : Math.min(rx, ry) * 0.3);
    const glint = lerpColor(color, APPLE_HIGHLIGHT, 0.8);
    px.set(Math.round(cx - rx * 0.4), Math.round(cy - ry * 0.4), glint);
    if (neck) px.set(Math.round(neck.cx - neck.rx * 0.3), Math.round(neck.cy - neck.ry * 0.2), glint);
  }

  /** Fruit skin lit from the upper left: shadow on the lower right, a light band on the upper left (`nx`, `ny` in -1..1). */
  private _fruitShader(color: number, small: boolean): PixelShader {
    const shadow = lerpColor(color, PIXEL_OUTLINE, small ? 0.25 : 0.35);
    const light = lerpColor(color, APPLE_HIGHLIGHT, 0.35);
    return (nx, ny) => {
      const lit = -(nx * 0.6 + ny * 0.8);
      return lit < -0.3 ? shadow : lit > 0.55 ? light : color;
    };
  }

  /**
   * Outlines the fruit, keeping the dark rim on its shaded lower right only: past `reach` px up and left of `centre`,
   * the lit edge stays the fruit colour.
   */
  private _fruitRim(px: PixelCanvas, color: number, small: boolean, centre: { x: number; y: number }, reach: number): void {
    const rim = lerpColor(color, PIXEL_OUTLINE, small ? 0.5 : 0.7);
    px.outline(rim);
    for (let y = 0; y < px.height; y++) {
      for (let x = 0; x < px.width; x++) {
        if (px.get(x, y) === rim && x + 0.5 - centre.x + (y + 0.5 - centre.y) < -reach) px.set(x, y, color);
      }
    }
  }
}

interface FruitLobe {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}
