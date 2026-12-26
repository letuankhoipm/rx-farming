import { RenderConfig } from '@render/config/render.config';
import { Point } from '@render/core/coords.func';
import { createProjection } from '@render/core/projection.func';

/** Half the width of a tile, in css px at zoom 1: tiles are 152 × 76 px diamonds, as the grid showed them before. */
export const SEA_TILE = 76;
/** Tiles of open sea round the cages on every side. */
export const SEA_MARGIN = 5;
/** The beach covers the first columns of the world (its upper-left side), where sand farming will go. */
export const BEACH_TILES = 3;

/** Where the beach is: what tile a point of the world lies on, and the column the sand reaches to. */
export interface SeaShore {
  /** Tile coordinates (fractional) of a point of the world, in css px at zoom 1. */
  toTile(wx: number, wy: number): Point;
  /** Tiles of the world whose x is below this (give or take the wobble of the shore line) are sand. */
  beachTiles: number;
}

/**
 * The Sea bay as a world the camera moves over, in css px at zoom 1: an isometric field of sea tiles, the cage grid in
 * the middle of it with `SEA_MARGIN` tiles of open sea round it, and a beach along its upper-left side.
 */
export interface SeaWorld extends SeaShore {
  width: number;
  height: number;
  /** The box of the cage grid in the world. */
  grid: { left: number; top: number; width: number; height: number };
  /** Where the camera opens: the middle of the cage grid. */
  focus: Point;
}

/** The world of a cage grid of `cols` × `rows` tiles. */
export function seaWorld(cols: number, rows: number, tile: number = SEA_TILE, margin: number = SEA_MARGIN): SeaWorld {
  const squash = RenderConfig.isoSquash;
  const worldCols = cols + 2 * margin;
  const worldRows = rows + 2 * margin;
  const projection = createProjection('isometric', worldCols, worldRows, tile, squash);
  const left = projection.toScreen(margin * tile, (margin + rows) * tile).x;
  const top = projection.toScreen(margin * tile, margin * tile).y;
  const width = (cols + rows) * tile;
  const height = width * squash;
  return {
    width: projection.bounds.width,
    height: projection.bounds.height,
    grid: { left, top, width, height },
    focus: { x: left + width / 2, y: top + height / 2 },
    beachTiles: BEACH_TILES,
    toTile: (wx, wy) => {
      const world = projection.toWorld(wx, wy);
      return { x: world.x / tile, y: world.y / tile };
    },
  };
}
