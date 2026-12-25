import { PaintedSprite } from '@game-core/structures/house-painter';
import { PenGround } from '@livestock/model/livestock.types';
import { Graphics } from 'pixi.js';
import { PixelCanvas } from '../assets/pixel-canvas';
import { PIXEL_OUTLINE } from '../assets/pixel-palette';
import { lerpColor } from '../util/color.func';
import { Point } from '../util/coords.func';
import { hashUnit } from '../util/seeded-random.func';
import { parseColor } from './animal-painter';
import { PenView } from './pen-view';

/** The building at the back of a pen, chosen from its ground and width. */
export type ShelterStyle = 'coop' | 'barn' | 'sty' | 'hut';

/** Texels of a shelter per tile of the pen's width. */
const SHELTER_TEXELS_PER_COL = 21;

const GROUND: Readonly<Record<PenGround, { base: number; spot: number; light: number }>> = {
  straw: { base: 0xd8b45a, spot: 0xb8913c, light: 0xf0d27c },
  mud: { base: 0x7a5534, spot: 0x5e3f25, light: 0x946a44 },
  grass: { base: 0x7fae4f, spot: 0x5f8f38, light: 0x9cc858 },
  water: { base: 0x5aa6c8, spot: 0x4a8fb0, light: 0xbfe6f2 },
};
const BANK = 0xb89a62;
const BANK_EDGE = 0x8a6f42;
const POST = 0x8a5a34;
const POST_DARK = 0x5e3a20;
const RAIL = 0xb07a46;

export function shelterStyle(pen: Pick<PenView, 'ground' | 'cols'>): ShelterStyle {
  if (pen.ground === 'water') return 'hut';
  if (pen.ground === 'mud') return 'sty';
  return pen.cols >= 4 ? 'barn' : 'coop';
}

/** The key a shelter's texture is cached under: everything that changes how it looks. */
export function shelterKey(pen: Pick<PenView, 'ground' | 'cols' | 'look' | 'level'>): string {
  const { wall, roof, trim } = pen.look;
  return `livestock:shelter:${shelterStyle(pen)}:${pen.cols}:${wall}:${roof}:${trim}:${Math.min(3, Math.max(1, pen.level))}`;
}

/**
 * The floor of a pen, flat in the ground plane (flat px of tile space, so it is skewed with the ground in the isometric
 * view): straw, mud, grass, or a pond with a sandy bank. Details are hashed from the tile, so a pen looks the same each time.
 */
export function drawPenGround(g: Graphics, pen: Pick<PenView, 'x' | 'y' | 'cols' | 'rows' | 'ground'>, size: number): void {
  const colors = GROUND[pen.ground] ?? GROUND.straw;
  const x0 = pen.x * size;
  const y0 = pen.y * size;
  const w = pen.cols * size;
  const h = pen.rows * size;
  g.rect(x0 - 3, y0 - 3, w + 6, h + 6).fill({ color: 0x10200c, alpha: 0.18 });
  if (pen.ground === 'water') {
    const rim = size * 0.28;
    g.rect(x0, y0, w, h).fill(BANK);
    g.roundRect(x0 + rim, y0 + size * 0.9, w - rim * 2, h - size * 0.9 - rim, size * 0.35).fill(BANK_EDGE);
    g.roundRect(x0 + rim + 2, y0 + size * 0.9 + 2, w - rim * 2 - 4, h - size * 0.9 - rim - 4, size * 0.32).fill(colors.base);
  } else {
    g.rect(x0, y0, w, h).fill(colors.base);
  }
  for (let ty = 0; ty < pen.rows; ty++) {
    for (let tx = 0; tx < pen.cols; tx++) {
      const wx = pen.x + tx;
      const wy = pen.y + ty;
      for (let i = 0; i < 5; i++) {
        const px = x0 + (tx + 0.1 + 0.8 * hashUnit(wx, wy, i, 1)) * size;
        const py = y0 + (ty + 0.1 + 0.8 * hashUnit(wx, wy, i, 2)) * size;
        const inWater = pen.ground === 'water' && ty > 0 && tx > 0 && tx < pen.cols - 1 && ty < pen.rows - 1;
        if (pen.ground === 'straw') {
          const len = 6 + 6 * hashUnit(wx, wy, i, 3);
          g.moveTo(px, py).lineTo(px + len, py + (hashUnit(wx, wy, i, 4) - 0.5) * 6).stroke({ width: 2, color: i % 2 ? colors.spot : colors.light });
        } else if (pen.ground === 'mud') {
          g.ellipse(px, py, 4 + 5 * hashUnit(wx, wy, i, 3), 2 + 3 * hashUnit(wx, wy, i, 4)).fill(i % 3 ? colors.spot : colors.light);
        } else if (pen.ground === 'grass') {
          g.moveTo(px, py).lineTo(px - 2, py - 6).moveTo(px + 2, py).lineTo(px + 3, py - 5).stroke({ width: 2, color: i % 2 ? colors.spot : colors.light });
        } else if (inWater) {
          g.moveTo(px, py).lineTo(px + 8, py).stroke({ width: 2, color: colors.light, alpha: 0.7 });
        } else {
          g.circle(px, py, 1.5).fill(BANK_EDGE);
        }
      }
    }
  }
}

/** Height of a fence post above the ground, in screen px; the two rails sit at these heights. */
export const FENCE_POST_HEIGHT = 18;
const RAIL_HEIGHTS = [6, 13];

/** One run of fence between two points on the ground (screen px), with a post at each end. */
export function drawFenceRun(g: Graphics, from: Point, to: Point, rail = RAIL): void {
  for (const h of RAIL_HEIGHTS) {
    g.moveTo(from.x, from.y - h).lineTo(to.x, to.y - h).stroke({ width: 4, color: PIXEL_OUTLINE });
    g.moveTo(from.x, from.y - h).lineTo(to.x, to.y - h).stroke({ width: 2, color: rail });
  }
  for (const p of [from, to]) {
    g.rect(p.x - 3, p.y - FENCE_POST_HEIGHT, 6, FENCE_POST_HEIGHT).fill(PIXEL_OUTLINE);
    g.rect(p.x - 2, p.y - FENCE_POST_HEIGHT + 1, 4, FENCE_POST_HEIGHT - 2).fill(POST);
    g.rect(p.x + 1, p.y - FENCE_POST_HEIGHT + 1, 1, FENCE_POST_HEIGHT - 2).fill(POST_DARK);
  }
}

function fillRect(canvas: PixelCanvas, x: number, y: number, w: number, h: number, color: number): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) canvas.set(Math.round(x) + i, Math.round(y) + j, color);
}

/** Wall of upright planks, lit from the left. */
function planks(canvas: PixelCanvas, x: number, y: number, w: number, h: number, wall: number): void {
  const light = lerpColor(wall, 0xffffff, 0.18);
  const dark = lerpColor(wall, 0x000000, 0.2);
  for (let i = 0; i < w; i++) {
    const color = i % 5 === 4 ? dark : i < w * 0.3 ? light : wall;
    for (let j = 0; j < h; j++) canvas.set(x + i, y + j, color);
  }
}

/** A gable from `x0..x1` at its eaves (`y`) up to `peak` rows high, in shingle rows. */
function gable(canvas: PixelCanvas, x0: number, x1: number, y: number, peak: number, roof: number): void {
  const mid = (x0 + x1) / 2;
  const light = lerpColor(roof, 0xffffff, 0.2);
  const dark = lerpColor(roof, 0x000000, 0.25);
  for (let r = 0; r < peak; r++) {
    const half = ((x1 - x0) / 2) * (1 - r / peak);
    for (let x = Math.round(mid - half); x <= Math.round(mid + half); x++) {
      const row = r % 3 === 0 ? dark : x < mid ? light : roof;
      canvas.set(x, y - r, row);
    }
  }
}

/** A door: trim frame, dark opening, open at the bottom. */
function door(canvas: PixelCanvas, cx: number, bottom: number, w: number, h: number, trim: number, inside = 0x2a1c14): void {
  const x = Math.round(cx - w / 2);
  fillRect(canvas, x - 1, bottom - h - 1, w + 2, h + 1, trim);
  fillRect(canvas, x, bottom - h, w, h, inside);
}

function windowAt(canvas: PixelCanvas, cx: number, cy: number, trim: number): void {
  fillRect(canvas, cx - 2, cy - 2, 5, 5, trim);
  fillRect(canvas, cx - 1, cy - 1, 3, 3, 0x2e4a5c);
  canvas.set(cx - 1, cy - 1, 0x8fc4dc);
}

/**
 * The shelter at the back row of a pen, in pixel art lit from the upper left: a chicken coop, a barn, a low pig sty or a
 * hut on stilts by the pond, coloured from the pen type's `look` and as wide as the pen. A pen of level 2 gets a vent on
 * the roof, of level 3 a flag. The anchor is the middle of its front, at the ground.
 */
export function paintShelter(pen: Pick<PenView, 'ground' | 'cols' | 'look' | 'level'>): PaintedSprite {
  const style = shelterStyle(pen);
  const wall = parseColor(pen.look.wall, 0xc98d4f);
  const roof = parseColor(pen.look.roof, 0xb5452f);
  const trim = parseColor(pen.look.trim, 0xf2e3c2);
  const cols = Math.max(1, pen.cols);
  const fullW = Math.round(cols * SHELTER_TEXELS_PER_COL);
  const W = style === 'hut' ? Math.round(fullW * 0.62) : style === 'coop' ? Math.round(fullW * 0.78) : fullW;
  const wallH = { coop: 15, barn: 20, sty: 10, hut: 11 }[style];
  const roofH = { coop: Math.round(W * 0.28), barn: Math.round(W * 0.3), sty: 7, hut: Math.round(W * 0.36) }[style];
  const stilts = style === 'hut' ? 6 : 0;
  const extra = pen.level >= 3 ? 9 : pen.level >= 2 ? 4 : 0;
  const H = wallH + roofH + stilts + extra + 4;
  const canvas = new PixelCanvas(W + 4, H);
  const left = 2;
  const ground = H - 1;
  const wallBottom = ground - stilts;
  const wallTop = wallBottom - wallH + 1;
  const eaves = wallTop - 1;
  const cx = left + W / 2;

  if (stilts > 0) {
    for (const sx of [left + 3, left + W - 5, Math.round(cx) - 1]) fillRect(canvas, sx, wallBottom, 2, stilts, lerpColor(wall, 0x000000, 0.35));
    fillRect(canvas, left - 1, wallBottom, W + 2, 2, lerpColor(wall, 0x000000, 0.15));
  }
  planks(canvas, left + 2, wallTop, W - 4, wallH, wall);

  if (style === 'sty') {
    // Lean-to: a roof sloping down to the front over an open front.
    for (let r = 0; r < roofH; r++) {
      const color = r % 3 === 0 ? lerpColor(roof, 0x000000, 0.25) : r > roofH / 2 ? lerpColor(roof, 0xffffff, 0.15) : roof;
      for (let x = left; x < left + W; x++) canvas.set(x, eaves - r, color);
    }
    fillRect(canvas, left + 5, wallTop + 2, W - 10, wallH - 2, 0x3a2618);
  } else if (style === 'barn') {
    // Gambrel roof: a steep lower slope and a flatter top.
    const lower = Math.round(roofH * 0.55);
    for (let r = 0; r < lower; r++) {
      const inset = Math.round(r * 0.45);
      for (let x = left + inset; x < left + W - inset; x++) {
        canvas.set(x, eaves - r, r % 3 === 0 ? lerpColor(roof, 0x000000, 0.25) : x < cx ? lerpColor(roof, 0xffffff, 0.18) : roof);
      }
    }
    const inset = Math.round(lower * 0.45);
    gable(canvas, left + inset, left + W - 1 - inset, eaves - lower, roofH - lower, roof);
    door(canvas, cx, wallBottom + 1, Math.round(W * 0.3), Math.round(wallH * 0.75), trim, 0x4a2c1c);
    const dw = Math.round(W * 0.3);
    const dh = Math.round(wallH * 0.75);
    const dx = Math.round(cx - dw / 2);
    for (let i = 0; i < dw; i++) {
      canvas.set(dx + i, wallBottom - Math.round((i / dw) * dh), trim);
      canvas.set(dx + i, wallBottom - dh + 1 + Math.round((i / dw) * dh), trim);
    }
    windowAt(canvas, Math.round(cx), eaves - lower + 2, trim);
  } else {
    gable(canvas, left, left + W - 1, eaves, roofH, roof);
    if (style === 'coop') {
      door(canvas, cx + W * 0.15, wallBottom + 1, 6, 8, trim);
      windowAt(canvas, Math.round(left + W * 0.25), wallTop + 5, trim);
      // A ramp down from the door.
      canvas.line(cx + W * 0.15 - 3, wallBottom, cx + W * 0.15 + 4, ground, 1, 1, lerpColor(wall, 0x000000, 0.3));
    } else {
      door(canvas, cx, wallBottom + 1, 6, 7, trim);
    }
  }
  fillRect(canvas, left + 2, eaves + 1, W - 4, 1, trim);
  canvas.outline(PIXEL_OUTLINE);

  const ridge = eaves - roofH + 1;
  if (pen.level >= 2) {
    fillRect(canvas, Math.round(cx) + 3, ridge - 3, 3, 4, lerpColor(roof, 0x000000, 0.4));
    fillRect(canvas, Math.round(cx) + 2, ridge - 4, 5, 1, PIXEL_OUTLINE);
  }
  if (pen.level >= 3) {
    const fx = Math.round(cx) - 1;
    for (let y = ridge - 8; y < ridge; y++) canvas.set(fx, y, PIXEL_OUTLINE);
    fillRect(canvas, fx + 1, ridge - 8, 4, 3, 0xd4262c);
    canvas.set(fx + 1, ridge - 8, 0xf06a5c);
  }
  return { canvas, anchor: { x: cx, y: ground } };
}
