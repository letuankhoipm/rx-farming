export const MASK_NORTH = 1;
export const MASK_EAST = 2;
export const MASK_SOUTH = 4;
export const MASK_WEST = 8;
export const SOIL_MASK_COUNT = 16;

/**
 * 4-bit mask of neighbours that are tilled or planted: N=1, E=2, S=4, W=8.
 * `isSoil` is queried for in-bounds and out-of-bounds coordinates; out-of-bounds counts as 0.
 */
export function computeSoilMask(
  x: number,
  y: number,
  width: number,
  height: number,
  isSoil: (x: number, y: number) => boolean,
): number {
  const has = (nx: number, ny: number): boolean => nx >= 0 && ny >= 0 && nx < width && ny < height && isSoil(nx, ny);
  return (
    (has(x, y - 1) ? MASK_NORTH : 0) |
    (has(x + 1, y) ? MASK_EAST : 0) |
    (has(x, y + 1) ? MASK_SOUTH : 0) |
    (has(x - 1, y) ? MASK_WEST : 0)
  );
}

export function soilTextureKey(mask: number): string {
  return `soil_tilled_${mask}`;
}

/** The watered look of the same bed, drawn over it (faded in and out). */
export function wetSoilTextureKey(mask: number): string {
  return `soil_wet_${mask}`;
}

/** How much water stands on a flooded plot: deep while the crop grows, a puddle once it can be harvested, nearly all of it in a storm. */
export type FloodLevel = 'growing' | 'ripe' | 'storm';
export const FLOOD_LEVELS: readonly FloodLevel[] = ['growing', 'ripe', 'storm'];

/** One frame of the rippling water on a flooded plot (`RenderConfig.flood.frames` of them loop). */
export function floodTextureKey(level: FloodLevel, frame: number): string {
  return `water_flood_${level}_${frame}`;
}

/** The tile itself plus its in-bounds orthogonal neighbours: the only tiles a state change can affect. */
export function affectedTiles(x: number, y: number, width: number, height: number): { x: number; y: number }[] {
  return [
    [x, y],
    [x, y - 1],
    [x + 1, y],
    [x, y + 1],
    [x - 1, y],
  ]
    .filter(([tx, ty]) => tx >= 0 && ty >= 0 && tx < width && ty < height)
    .map(([tx, ty]) => ({ x: tx, y: ty }));
}
