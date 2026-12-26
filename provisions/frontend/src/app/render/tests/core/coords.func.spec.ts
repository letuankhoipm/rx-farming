import {
  CameraState,
  clamp,
  clampCamera,
  focusOnTile,
  isInBounds,
  screenToWorld,
  tileToWorld,
  worldToScreen,
  worldToTile,
  zoomAround,
} from '@render/core/coords.func';

describe('coords', () => {
  const T = 32;

  it('round-trips tile → world → tile', () => {
    for (const [x, y] of [[0, 0], [3, 7], [23, 15]]) {
      const w = tileToWorld(x, y, T);
      expect(worldToTile(w.x, w.y, T)).toEqual({ x, y });
      expect(worldToTile(w.x + T - 1, w.y + T - 1, T)).toEqual({ x, y });
    }
  });

  it('maps negative world coordinates to negative tiles', () => {
    expect(worldToTile(-1, -1, T)).toEqual({ x: -1, y: -1 });
    expect(worldToTile(-T, -T - 1, T)).toEqual({ x: -1, y: -2 });
  });

  it('checks bounds at the edges and rejects non-integers', () => {
    expect(isInBounds(0, 0, 4, 3)).toBeTrue();
    expect(isInBounds(3, 2, 4, 3)).toBeTrue();
    expect(isInBounds(4, 2, 4, 3)).toBeFalse();
    expect(isInBounds(3, 3, 4, 3)).toBeFalse();
    expect(isInBounds(-1, 0, 4, 3)).toBeFalse();
    expect(isInBounds(1.5, 0, 4, 3)).toBeFalse();
  });

  it('screenToWorld inverts the camera pan and zoom', () => {
    const cam: CameraState = { x: 100, y: -50, zoom: 2 };
    const w = screenToWorld(300, 150, cam);
    expect(w).toEqual({ x: 100, y: 100 });
    expect(worldToScreen(w.x, w.y, cam)).toEqual({ x: 300, y: 150 });
  });

  it('zoomAround keeps the world point under the cursor fixed', () => {
    const cam: CameraState = { x: 20, y: 30, zoom: 1 };
    const before = screenToWorld(200, 120, cam);
    const next = zoomAround(cam, 3, 200, 120);
    const after = screenToWorld(200, 120, next);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(next.zoom).toBe(3);
  });

  it('clamp limits values to the range (zoom limits)', () => {
    expect(clamp(5, 0.5, 3)).toBe(3);
    expect(clamp(0.1, 0.5, 3)).toBe(0.5);
    expect(clamp(1, 0.5, 3)).toBe(1);
  });

  it('clampCamera keeps part of the farm visible on every side', () => {
    const far = clampCamera({ x: 99999, y: -99999, zoom: 1 }, 768, 512, 800, 600, 0.25);
    expect(far.x).toBeLessThan(800);
    expect(far.y + 512).toBeGreaterThan(0);
    const unchanged = clampCamera({ x: 10, y: 10, zoom: 1 }, 768, 512, 800, 600, 0.25);
    expect(unchanged).toEqual({ x: 10, y: 10, zoom: 1 });
  });

  it('focusOnTile centres the tile in the viewport', () => {
    const cam = focusOnTile(4, 2, T, 2, 800, 600);
    const centre = worldToScreen(4.5 * T, 2.5 * T, cam);
    expect(centre).toEqual({ x: 400, y: 300 });
  });
});
