import { Point } from './coords.func';
import type { ViewMode } from '../config/render.types';
export type { ViewMode } from '../config/render.types';


/** Pixi `Matrix(a, b, c, d, tx, ty)` components: `x' = a*x + c*y + tx`, `y' = b*x + d*y + ty`. */
export type MatrixTuple = readonly [number, number, number, number, number, number];

export interface Projection {
  readonly mode: ViewMode;
  /** Size of the projected farm; its top-left is the origin. */
  readonly bounds: { width: number; height: number };
  /** Transform applied to the hover / selection overlay; ground art is drawn for the view mode instead. */
  readonly matrix: MatrixTuple;
  /** Flat tile-space px (`tile * tileSize`) → projected px. */
  toScreen(wx: number, wy: number): Point;
  /** Inverse of `toScreen`. */
  toWorld(sx: number, sy: number): Point;
  /** Where an upright sprite (crop, effect) stands for tile `(x, y)`. */
  standPoint(x: number, y: number): Point;
  /** Draw order for upright sprites: larger draws on top. */
  depth(x: number, y: number): number;
}

const IDENTITY: MatrixTuple = [1, 0, 0, 1, 0, 0];

/**
 * `flat`: top-down, identity.
 * `isometric`: 2.5D skew — `sx = wx - wy + ox`, `sy = (wx + wy) * squash`; tiles become diamonds
 * (`squash` 0.5 gives the classic 2:1 ratio). Only the ground plane is skewed; upright sprites are not.
 */
export function createProjection(mode: ViewMode, gridWidth: number, gridHeight: number, tileSize: number, squash: number): Projection {
  if (mode === 'flat') {
    return {
      mode,
      bounds: { width: gridWidth * tileSize, height: gridHeight * tileSize },
      matrix: IDENTITY,
      toScreen: (wx, wy) => ({ x: wx, y: wy }),
      toWorld: (sx, sy) => ({ x: sx, y: sy }),
      standPoint: (x, y) => ({ x: (x + 0.5) * tileSize, y: (y + 1) * tileSize }),
      depth: (_x, y) => y,
    };
  }

  const originX = gridHeight * tileSize;
  const toScreen = (wx: number, wy: number): Point => ({ x: wx - wy + originX, y: (wx + wy) * squash });
  return {
    mode,
    bounds: { width: (gridWidth + gridHeight) * tileSize, height: (gridWidth + gridHeight) * tileSize * squash },
    matrix: [1, squash, -1, squash, originX, 0],
    toScreen,
    toWorld: (sx, sy) => {
      const u = sx - originX;
      const v = sy / squash;
      return { x: (u + v) / 2, y: (v - u) / 2 };
    },
    standPoint: (x, y) => toScreen((x + 0.5) * tileSize, (y + 0.5) * tileSize),
    depth: (x, y) => x + y,
  };
}
