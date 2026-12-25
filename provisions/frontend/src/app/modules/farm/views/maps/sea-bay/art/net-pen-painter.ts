/**
 * The net pens (cages) of the Sea bay as pixel art, one diamond per tile in the farm's isometric squash (2:1): open sea
 * around a floating frame, a plank walkway on HDPE float pipes, the net hanging down inside (its far walls and its
 * meshed floor, deeper in the middle), posts and a hand rail, and a float at the left and right corners. A tile not
 * built yet is only a slot of sea marked by four small floats. The water parts are see-through, so the waves of the
 * sea surface show under the pen, fainter: the open sea only lightly washed, the net darker.
 */
export type NetPenKind = 'slot' | 'empty' | 'stocked' | 'dirty';

/** Art pixels of a pen image; the tile shows it scaled up, pixelated. */
export const PEN_ART = { w: 96, h: 48 } as const;

/** No colour: the pixel stays clear. */
export const PEN_CLEAR = -1;

/** A painted pen: a colour (`PEN_CLEAR` or 0xRRGGBB) and an opacity (0..1) per pixel, row by row. */
export interface PenPixels {
  color: Int32Array;
  alpha: Float32Array;
}

/** Opacity of the water parts: the sea round the pen, the slot, the floor and the walls of the net. */
export const PEN_WATER_ALPHA = { sea: 0.3, slot: 0.35, floor: 0.4, wall: 0.6 } as const;

const C = {
  sea: 0x3f9cc4,
  seaDark: 0x2c7fac,
  slot: 0x1f6790,
  slotLight: 0x2f7fab,
  marker: 0xf2c94c,
  markerDark: 0xa57a22,
  deep: 0x0f3a5c,
  deepMid: 0x1d5f88,
  wall: 0x2a6f98,
  net: 0xe0d6b0,
  wood: 0xc28d52,
  woodLight: 0xdcae72,
  woodDark: 0x7f5130,
  seam: 0x5a3820,
  outline: 0x2a0f24,
  pipe: 0x262a31,
  pipeLight: 0x5d6873,
  post: 0x6f7a84,
  postLight: 0xd3dbe0,
  rail: 0xaeb9c1,
  buoy: 0xe8622c,
  buoyLight: 0xffab72,
  buoyDark: 0x983113,
  white: 0xf4f1e6,
  murky: 0x4d7a4e,
  algae: 0x5d8a3a,
  algaeLight: 0x8fb65a,
  fish: 0x08263c,
} as const;

/** Square coordinates (s, t) of the diamond, each -1..1, where the frame runs. */
const FRAME_OUT = 0.74;
const FRAME_IN = 0.58;
/** The posts stand in the middle of the walkway, `POST_H` art pixels tall. */
const POST_AT = 0.66;
const POST_H = 5;

/** Fish under the water of a stocked pen, in square coordinates, with their length in art pixels. */
const FISH: readonly { s: number; t: number; len: number; dir: 1 | -1 }[] = [
  { s: -0.12, t: -0.28, len: 6, dir: 1 },
  { s: 0.22, t: 0.02, len: 5, dir: -1 },
  { s: -0.3, t: 0.18, len: 5, dir: 1 },
  { s: 0.1, t: 0.32, len: 4, dir: -1 },
  { s: 0.34, t: -0.3, len: 4, dir: 1 },
];

function mix(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const r = ((a >> 16) & 255) + ((((b >> 16) & 255) - ((a >> 16) & 255)) * k);
  const g = ((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * k);
  const bl = (a & 255) + (((b & 255) - (a & 255)) * k);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

/** A stable 0..1 number per pixel: specks of algae and glints of the water. */
function hash(x: number, y: number): number {
  let h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/**
 * The pen, pixel by pixel (`PEN_CLEAR` outside the diamond). Pure: the same kind and size always paint the same pixels.
 */
export function paintNetPen(kind: NetPenKind, w: number = PEN_ART.w, h: number = PEN_ART.h): PenPixels {
  const out = new Int32Array(w * h).fill(PEN_CLEAR);
  const alpha = new Float32Array(w * h);
  const toScreen = (s: number, t: number) => ({ x: Math.round(((s - t) / 2 + 1) * (w / 2) - 0.5), y: Math.round(((s + t) / 2 + 1) * (h / 2) - 0.5) });
  const inside = (x: number, y: number) => {
    const u = (x + 0.5 - w / 2) / (w / 2);
    const v = (y + 0.5 - h / 2) / (h / 2);
    return Math.abs(u) + Math.abs(v) <= 1;
  };
  const set = (x: number, y: number, color: number, a = 1) => {
    if (x < 0 || y < 0 || x >= w || y >= h || !inside(x, y)) return;
    out[y * w + x] = color;
    alpha[y * w + x] = a;
  };
  const dirty = kind === 'dirty';
  // Art pixels of the square coordinates: one row down moves s and t by 2/h each.
  const rowStep = 2 / h;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5 - w / 2) / (w / 2);
      const v = (y + 0.5 - h / 2) / (h / 2);
      const s = u + v;
      const t = v - u;
      const r = Math.max(Math.abs(s), Math.abs(t));
      if (r > 1) continue;
      // The edge a pixel is nearest: an s edge (top-left / bottom-right) or a t edge; near ones face the viewer.
      const onS = Math.abs(s) >= Math.abs(t);
      const near = (onS ? s : t) > 0;
      let color: number;
      let a = 1;
      if (kind === 'slot') {
        color = C.slot;
        a = PEN_WATER_ALPHA.slot;
        // A dashed line where a pen can be built.
        if (Math.abs(r - FRAME_OUT) < rowStep * 0.6 && mod(onS ? x - 2 * y : x + 2 * y, 8) < 4) {
          color = C.slotLight;
          a = 0.85;
        }
      } else if (r > FRAME_OUT) {
        const out = r - FRAME_OUT;
        if (near && out <= rowStep * 2) {
          // The side of the walkway, then the float pipe under it, on the near edges.
          color = out <= rowStep ? C.woodDark : C.seam;
        } else if (near && out <= rowStep * 4) {
          color = out <= rowStep * 3 ? C.pipeLight : C.pipe;
        } else if (near && out <= rowStep * 5) {
          color = C.seaDark;
          a = 0.6;
        } else {
          color = C.sea;
          a = PEN_WATER_ALPHA.sea;
        }
      } else if (r > FRAME_IN) {
        // The walkway: planks across it, a dark rim on both sides, lighter on the far edges where the light falls.
        const seam = mod(onS ? x - 2 * y : x + 2 * y, 10) < 2;
        color = seam ? C.seam : near ? C.wood : mix(C.wood, C.woodLight, 0.5);
        if (r > FRAME_OUT - rowStep * 0.9 || r < FRAME_IN + rowStep * 0.9) color = C.outline;
        if (dirty && hash(x, y) < 0.1) color = C.algae;
      } else if (!near && r > FRAME_IN - rowStep * 5) {
        // The far walls of the net, hanging down into the water, meshed.
        color = r > FRAME_IN - rowStep ? C.deep : C.wall;
        a = r > FRAME_IN - rowStep ? 0.9 : PEN_WATER_ALPHA.wall;
        const mesh = x % 4 === 0 || mod(onS ? x + 2 * y : x - 2 * y, 6) === 0;
        if (mesh && r <= FRAME_IN - rowStep) {
          color = mix(color, C.net, 0.45);
          a = 0.8;
        }
        if (dirty) color = mix(color, C.murky, 0.45);
        if (dirty && hash(x, y) < 0.12) {
          color = C.algaeLight;
          a = 1;
        }
      } else {
        // The floor of the net, deeper in the middle, its mesh fading into the depth.
        color = mix(C.deepMid, C.deep, 1 - r / FRAME_IN);
        a = PEN_WATER_ALPHA.floor + 0.15 * (1 - r / FRAME_IN);
        if (mod(x - 2 * y, 8) < 2 || mod(x + 2 * y, 8) < 2) {
          color = mix(color, C.net, 0.25 + 0.3 * (r / FRAME_IN));
          a = Math.min(1, a + 0.15);
        }
        // The shade of the walkway on the water just inside the near edges.
        if (near && r > FRAME_IN - rowStep * 1.5) {
          color = C.deep;
          a = 0.9;
        }
        if (dirty) {
          color = mix(color, C.murky, 0.5);
          a = Math.min(1, a + 0.15);
        }
      }
      out[y * w + x] = color;
      alpha[y * w + x] = a;
    }
  }

  if (kind === 'slot') {
    for (const [s, t] of [
      [-FRAME_OUT, -FRAME_OUT],
      [FRAME_OUT, -FRAME_OUT],
      [FRAME_OUT, FRAME_OUT],
      [-FRAME_OUT, FRAME_OUT],
    ]) {
      const p = toScreen(s, t);
      set(p.x, p.y - 1, C.marker);
      set(p.x + 1, p.y - 1, C.marker);
      set(p.x, p.y, C.markerDark);
      set(p.x + 1, p.y, C.markerDark);
    }
    return { color: out, alpha };
  }

  if (kind === 'stocked') {
    for (const fish of FISH) {
      const p = toScreen(fish.s, fish.t);
      for (let i = 0; i < fish.len; i++) {
        const x = p.x + i * fish.dir;
        const body = i > 0 && i < fish.len - 1;
        set(x, p.y, mix(C.fish, C.deep, 0.15), 0.85);
        if (body) set(x, p.y + 1, mix(C.fish, C.deep, 0.35), 0.8);
      }
      // The tail, and a glint on the back.
      const tail = p.x + fish.len * fish.dir;
      set(tail, p.y - 1, C.fish);
      set(tail, p.y + 1, C.fish);
      set(p.x + fish.dir, p.y - 1, mix(C.deepMid, C.white, 0.35));
    }
  }

  // Posts round the walkway, joined by a rail; farther ones first, so the near rail passes in front of them.
  const ring = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
  ].map(([s, t]) => toScreen(s * POST_AT, t * POST_AT));
  const rail = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(a.x + ((b.x - a.x) * i) / steps);
      const y = Math.round(a.y + ((b.y - a.y) * i) / steps) - POST_H;
      set(x, y, C.rail);
      set(x, y + 1, mix(C.rail, C.outline, 0.55));
    }
  };
  const post = (p: { x: number; y: number }) => {
    for (let i = 1; i < POST_H; i++) set(p.x, p.y - i, C.post);
    set(p.x, p.y - POST_H, C.postLight);
    set(p.x + 1, p.y, C.outline);
  };
  const order = ring.map((p, i) => ({ p, i })).sort((a, b) => a.p.y - b.p.y);
  const seen = new Set<number>();
  for (const { p, i } of order) {
    post(p);
    seen.add(i);
    for (const j of [(i + 7) % 8, (i + 1) % 8]) if (seen.has(j)) rail(ring[j], p);
  }

  // A float at the left and right corners, moored to the frame.
  for (const side of [-1, 1]) {
    const cx = Math.round(w / 2 + side * (w / 2) * 0.84 - 0.5);
    const cy = Math.round(h / 2 - 1);
    for (let dy = -2; dy <= 2; dy++) {
      const half = dy === -2 || dy === 2 ? 1 : 2;
      for (let dx = -half; dx <= half; dx++) {
        let color: number = dy < 0 ? C.buoyLight : dy === 0 ? C.white : C.buoy;
        if (dy === 2 || Math.abs(dx) === half) color = dy >= 0 ? C.buoyDark : C.buoy;
        set(cx + dx, cy + dy, color);
      }
    }
    for (const dx of [-1, 0, 1]) set(cx + dx, cy + 3, C.seaDark, 0.6);
  }
  return { color: out, alpha };
}

const IMAGES = new Map<NetPenKind, string>();

/** A pen as an image address (PNG data URL), painted once per kind. */
export function netPenImage(kind: NetPenKind): string {
  let url = IMAGES.get(kind);
  if (url) return url;
  const { w, h } = PEN_ART;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const image = ctx.createImageData(w, h);
  const pen = paintNetPen(kind, w, h);
  pen.color.forEach((color, i) => {
    if (color === PEN_CLEAR) return;
    image.data[i * 4] = (color >> 16) & 255;
    image.data[i * 4 + 1] = (color >> 8) & 255;
    image.data[i * 4 + 2] = color & 255;
    image.data[i * 4 + 3] = Math.round(pen.alpha[i] * 255);
  });
  ctx.putImageData(image, 0, 0);
  url = canvas.toDataURL();
  IMAGES.set(kind, url);
  return url;
}
