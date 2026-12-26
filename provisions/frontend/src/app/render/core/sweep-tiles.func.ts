import { Point, worldToTile } from './coords.func';

/**
 * Tiles touched by a sickle that moved from `from` to `to` (world px) and reaches `radius` around its path.
 * The path is sampled finer than a tile, so a fast drag cannot skip one. Ordered along the path, each tile once;
 * tiles outside the grid are the caller's to drop.
 */
export function sweepTiles(from: Point, to: Point, radius: number, tileSize: number): Point[] {
  const step = tileSize / 4;
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / step));
  const reach = radius > 0 ? [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]] : [[0, 0]];
  const seen = new Set<string>();
  const tiles: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    for (const [dx, dy] of reach) {
      const tile = worldToTile(x + dx, y + dy, tileSize);
      const key = `${tile.x},${tile.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      tiles.push(tile);
    }
  }
  return tiles;
}
