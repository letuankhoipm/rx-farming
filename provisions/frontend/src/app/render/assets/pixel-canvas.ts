import { Graphics } from 'pixi.js';

const EMPTY = -1;

/** Colour of one pixel from the position inside a shape, `nx`/`ny` in -1..1 (negative = left / top). */
export type PixelShader = (nx: number, ny: number) => number;

/**
 * Tiny pixel-snapped canvas used for the pixel-art tree textures: shapes are stamped into a grid, edges are shaded
 * and outlined per pixel, then the grid is painted as horizontal runs of 1px-high rects (so the result is crisp
 * at any renderer antialias setting).
 */
export class PixelCanvas {
  private readonly _px: Int32Array;

  constructor(
    public readonly width: number,
    public readonly height: number,
  ) {
    this._px = new Int32Array(width * height).fill(EMPTY);
  }

  public get(x: number, y: number): number {
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? EMPTY : this._px[y * this.width + x];
  }

  public filled(x: number, y: number): boolean {
    return this.get(x, y) !== EMPTY;
  }

  public set(x: number, y: number, color: number): void {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) this._px[y * this.width + x] = color;
  }

  public fillEllipse(cx: number, cy: number, rx: number, ry: number, color: number | PixelShader): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) this.set(x, y, typeof color === 'number' ? color : color(nx, ny));
      }
    }
  }

  /** Square-stamped line whose thickness runs from `from` to `to` px. */
  public line(x0: number, y0: number, x1: number, y1: number, from: number, to: number, color: number): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const thick = Math.max(1, Math.round(from + (to - from) * t));
      const x = Math.round(x0 + (x1 - x0) * t - thick / 2 + 0.5);
      const y = Math.round(y0 + (y1 - y0) * t - thick / 2 + 0.5);
      for (let dy = 0; dy < thick; dy++) for (let dx = 0; dx < thick; dx++) this.set(x + dx, y + dy, color);
    }
  }

  /** Re-colours `mid` pixels: a free left edge becomes `light`, a free right edge `shadow` (upper-left light source). */
  public shadeEdges(mid: number, light: number, shadow: number): void {
    const next = this._px.slice();
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.get(x, y) !== mid) continue;
        const left = this.filled(x - 1, y);
        const right = this.filled(x + 1, y);
        if (!left && right) next[y * this.width + x] = light;
        else if (left && !right) next[y * this.width + x] = shadow;
      }
    }
    this._px.set(next);
  }

  /**
   * Turns every filled pixel that touches empty space (or the border) into the contour colour. With `openBottom`
   * the bottom border counts as filled, for a part that continues into another sprite below it.
   */
  public outline(color: number, openBottom = false): void {
    const edge: number[] = [];
    const below = (x: number, y: number) => this.filled(x, y + 1) || (openBottom && y === this.height - 1);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (!this.filled(x, y)) continue;
        if (!this.filled(x - 1, y) || !this.filled(x + 1, y) || !this.filled(x, y - 1) || !below(x, y)) edge.push(y * this.width + x);
      }
    }
    edge.forEach((i) => (this._px[i] = color));
  }

  /** Fills this canvas's empty pixels from `below` (same size), as if `below` were drawn first. */
  public underlay(below: PixelCanvas): void {
    for (let i = 0; i < this._px.length; i++) if (this._px[i] === EMPTY) this._px[i] = below._px[i];
  }

  /** Paints the grid; `scale` is the size of one grid pixel in the texture's logical px (1 / resolution). */
  public paint(g: Graphics, scale = 1): void {
    for (let y = 0; y < this.height; y++) {
      let x = 0;
      while (x < this.width) {
        const color = this._px[y * this.width + x];
        if (color === EMPTY) {
          x++;
          continue;
        }
        let end = x + 1;
        while (end < this.width && this._px[y * this.width + end] === color) end++;
        g.rect(x * scale, y * scale, (end - x) * scale, scale).fill(color);
        x = end;
      }
    }
  }
}
