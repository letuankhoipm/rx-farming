export interface Point {
  x: number;
  y: number;
}

/** World transform: `world.position = (x, y)`, `world.scale = zoom`. */
export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export function tileToWorld(x: number, y: number, tileSize: number): Point {
  return { x: x * tileSize, y: y * tileSize };
}

/** Tile containing the world point (floor, so negatives map to negative tiles). */
export function worldToTile(wx: number, wy: number, tileSize: number): Point {
  return { x: Math.floor(wx / tileSize), y: Math.floor(wy / tileSize) };
}

/** Inverse of the camera transform: screen px → world px. */
export function screenToWorld(sx: number, sy: number, camera: CameraState): Point {
  return { x: (sx - camera.x) / camera.zoom, y: (sy - camera.y) / camera.zoom };
}

export function worldToScreen(wx: number, wy: number, camera: CameraState): Point {
  return { x: wx * camera.zoom + camera.x, y: wy * camera.zoom + camera.y };
}

export function isInBounds(x: number, y: number, width: number, height: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < width && y < height;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Camera after zooming to `newZoom` while keeping the world point under `(sx, sy)` fixed. */
export function zoomAround(camera: CameraState, newZoom: number, sx: number, sy: number): CameraState {
  const world = screenToWorld(sx, sy, camera);
  return { zoom: newZoom, x: sx - world.x * newZoom, y: sy - world.y * newZoom };
}

/**
 * Keeps at least `visibleFraction` of the farm (per axis) inside the viewport so it never leaves entirely.
 */
export function clampCamera(
  camera: CameraState,
  worldWidth: number,
  worldHeight: number,
  viewWidth: number,
  viewHeight: number,
  visibleFraction: number,
): CameraState {
  const w = worldWidth * camera.zoom;
  const h = worldHeight * camera.zoom;
  const minVisibleX = Math.min(w, viewWidth) * visibleFraction;
  const minVisibleY = Math.min(h, viewHeight) * visibleFraction;
  return {
    zoom: camera.zoom,
    x: clamp(camera.x, minVisibleX - w, viewWidth - minVisibleX),
    y: clamp(camera.y, minVisibleY - h, viewHeight - minVisibleY),
  };
}

/** Camera that centres the point `(px, py)` (world/projected px) in the viewport. */
export function focusOnPoint(px: number, py: number, zoom: number, viewWidth: number, viewHeight: number): CameraState {
  return { zoom, x: viewWidth / 2 - px * zoom, y: viewHeight / 2 - py * zoom };
}

/** Camera that centres tile `(tx, ty)` in the viewport (flat view). */
export function focusOnTile(
  tx: number,
  ty: number,
  tileSize: number,
  zoom: number,
  viewWidth: number,
  viewHeight: number,
): CameraState {
  return focusOnPoint((tx + 0.5) * tileSize, (ty + 0.5) * tileSize, zoom, viewWidth, viewHeight);
}
