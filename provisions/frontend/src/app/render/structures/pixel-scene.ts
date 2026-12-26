import { PixelCanvas } from '@render/assets/pixel-canvas';
import { lerpColor } from '@core/graphics/color.func';

/**
 * A tiny 2.5D painter for pixel-art buildings: surfaces are placed in the world of the isometric view (`x` along the
 * columns, `y` along the rows, `z` up, one unit = one texel) and every screen pixel asks its surface for a colour. The ground
 * is skewed 2:1 like the tiles, so every edge steps cleanly. No Pixi in here: the result is a `PixelCanvas`.
 */

export type V3 = readonly [number, number, number];
/** Colour of a point of a surface, or `undefined` to leave it empty. `s`, `t` run 0..1 over a quad; `w` is the world point. */
export type Shader = (s: number, t: number, w: V3) => number | undefined;

export const DARK = 0x1a1020;

export const hash = (a: number, b: number): number => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export const darken = (color: number, amount: number): number => lerpColor(color, DARK, amount);
export const lighten = (color: number, amount: number): number => lerpColor(color, 0xffffff, amount);
export const flat = (color: number): Shader => () => color;

export interface Faces {
  south: Shader;
  east: Shader;
  top: Shader;
}

/** Faces of a box from one colour ramp: lit south side, shaded east side, light top. */
export function solid(base: number, light: number, shade: number): Faces {
  return { south: flat(base), east: flat(shade), top: flat(light) };
}

export class Scene {
  public readonly canvas: PixelCanvas;

  constructor(
    public readonly width: number,
    public readonly height: number,
    public readonly ox: number,
    public readonly oy: number,
  ) {
    this.canvas = new PixelCanvas(width, height);
  }

  public project(x: number, y: number, z: number): [number, number] {
    return [x - y + this.ox, (x + y) / 2 - z + this.oy];
  }

  /** A parallelogram `p0 + s*u + t*v`; each pixel of it gets the colour of `shader`. `edge` rims it with that colour. */
  public quad(p0: V3, u: V3, v: V3, shader: Shader, edge?: number): void {
    const [x0, y0] = this.project(...p0);
    const ax = u[0] - u[1];
    const ay = (u[0] + u[1]) / 2 - u[2];
    const bx = v[0] - v[1];
    const by = (v[0] + v[1]) / 2 - v[2];
    const det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-6) return;
    const at = (px: number, py: number): [number, number] => {
      const dx = px + 0.5 - x0;
      const dy = py + 0.5 - y0;
      return [(dx * by - dy * bx) / det, (ax * dy - ay * dx) / det];
    };
    const inside = (px: number, py: number): boolean => {
      const [s, t] = at(px, py);
      return s >= 0 && s < 1 && t >= 0 && t < 1;
    };
    const xs = [0, ax, bx, ax + bx].map((d) => x0 + d);
    const ys = [0, ay, by, ay + by].map((d) => y0 + d);
    this._scan(xs, ys, (px, py) => {
      const [s, t] = at(px, py);
      if (s < 0 || s >= 1 || t < 0 || t >= 1) return;
      const w: V3 = [p0[0] + s * u[0] + t * v[0], p0[1] + s * u[1] + t * v[1], p0[2] + s * u[2] + t * v[2]];
      const color = shader(s, t, w);
      if (color === undefined) return;
      const rim = edge !== undefined && (!inside(px - 1, py) || !inside(px + 1, py) || !inside(px, py - 1) || !inside(px, py + 1));
      this.canvas.set(px, py, rim ? edge! : color);
    });
  }

  /**
   * A sloping surface `z = a + bx * x + by * y` cut to a convex polygon of the ground plan (`poly`, clockwise or not).
   * The colour comes from `shader` by world point. Used for roofs, whose edges are not parallel.
   */
  public plane(a: number, bx: number, by: number, poly: readonly (readonly [number, number])[], shader: Shader, edge?: number): void {
    const denominator = 1 - bx - by;
    if (Math.abs(denominator) < 1e-6) return;
    const solve = (px: number, py: number): [number, number] => {
      const A = px + 0.5 - this.ox;
      const B = py + 0.5 - this.oy + a;
      const y = (B - (0.5 - bx) * A) / denominator;
      return [y + A, y];
    };
    const sign = (x: number, y: number, p: readonly [number, number], q: readonly [number, number]): number => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    const contains = (x: number, y: number): boolean => {
      let pos = false;
      let neg = false;
      for (let i = 0; i < poly.length; i++) {
        const d = sign(x, y, poly[i], poly[(i + 1) % poly.length]);
        if (d < 0) neg = true;
        else if (d > 0) pos = true;
      }
      return !(pos && neg);
    };
    const inside = (px: number, py: number): boolean => contains(...solve(px, py));
    const pts = poly.map(([x, y]) => this.project(x, y, a + bx * x + by * y));
    this._scan(
      pts.map((p) => p[0]),
      pts.map((p) => p[1]),
      (px, py) => {
        const [x, y] = solve(px, py);
        if (!contains(x, y)) return;
        const color = shader(0, 0, [x, y, a + bx * x + by * y]);
        if (color === undefined) return;
        const rim = edge !== undefined && (!inside(px - 1, py) || !inside(px + 1, py) || !inside(px, py - 1) || !inside(px, py + 1));
        this.canvas.set(px, py, rim ? edge! : color);
      },
    );
  }

  /** The three faces of a box that the view sees: south (`y1`), east (`x1`) and the top. */
  public box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, faces: Faces, edge?: number): void {
    this.quad([x0, y1, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], faces.south, edge);
    this.quad([x1, y0, z0], [0, y1 - y0, 0], [0, 0, z1 - z0], faces.east, edge);
    this.quad([x0, y0, z1], [x1 - x0, 0, 0], [0, y1 - y0, 0], faces.top, edge);
  }

  /** A line between two world points, `thick` texels wide. */
  public line(a: V3, b: V3, thick: number, color: number): void {
    const [x0, y0] = this.project(...a);
    const [x1, y1] = this.project(...b);
    this.canvas.line(x0, y0, x1, y1, thick, thick, color);
  }

  public dot(x: number, y: number, z: number, color: number): void {
    const [px, py] = this.project(x, y, z);
    this.canvas.set(Math.round(px), Math.round(py), color);
  }

  private _scan(xs: number[], ys: number[], visit: (px: number, py: number) => void): void {
    const minX = Math.max(0, Math.floor(Math.min(...xs)));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(...xs)));
    const minY = Math.max(0, Math.floor(Math.min(...ys)));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(...ys)));
    for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) visit(px, py);
  }
}
