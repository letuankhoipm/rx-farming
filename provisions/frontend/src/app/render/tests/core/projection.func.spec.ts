import { worldToTile } from '@render/core/coords.func';
import { createProjection } from '@render/core/projection.func';

describe('projection', () => {
  const T = 32;

  it('flat is the identity with top-down bounds and bottom-centre stand point', () => {
    const p = createProjection('flat', 24, 16, T, 0.5);
    expect(p.bounds).toEqual({ width: 768, height: 512 });
    expect(p.toScreen(10, 20)).toEqual({ x: 10, y: 20 });
    expect(p.toWorld(10, 20)).toEqual({ x: 10, y: 20 });
    expect(p.standPoint(1, 2)).toEqual({ x: 48, y: 96 });
    expect(p.depth(5, 3)).toBe(3);
  });

  it('isometric bounds are (w+h)*tile wide and half that tall at 2:1', () => {
    const p = createProjection('isometric', 24, 16, T, 0.5);
    expect(p.bounds).toEqual({ width: 40 * T, height: 20 * T });
  });

  it('isometric projects every grid corner inside the bounds', () => {
    const p = createProjection('isometric', 24, 16, T, 0.5);
    for (const [x, y] of [[0, 0], [24, 0], [0, 16], [24, 16]]) {
      const s = p.toScreen(x * T, y * T);
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(p.bounds.width);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(p.bounds.height);
    }
  });

  it('isometric round-trips world → screen → world for every tile centre', () => {
    const p = createProjection('isometric', 24, 16, T, 0.5);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 24; x++) {
        const s = p.toScreen((x + 0.5) * T, (y + 0.5) * T);
        const w = p.toWorld(s.x, s.y);
        expect(worldToTile(w.x, w.y, T)).toEqual({ x, y });
      }
    }
  });

  it('isometric matrix agrees with toScreen', () => {
    const p = createProjection('isometric', 8, 6, T, 0.5);
    const [a, b, c, d, tx, ty] = p.matrix;
    const s = p.toScreen(70, 40);
    expect(a * 70 + c * 40 + tx).toBeCloseTo(s.x);
    expect(b * 70 + d * 40 + ty).toBeCloseTo(s.y);
  });

  it('isometric depth grows toward the viewer (larger x + y draws on top)', () => {
    const p = createProjection('isometric', 8, 8, T, 0.5);
    expect(p.depth(3, 4)).toBeGreaterThan(p.depth(2, 4));
    expect(p.depth(3, 4)).toBeGreaterThan(p.depth(3, 3));
  });

  it('isometric stand point is the projected tile centre', () => {
    const p = createProjection('isometric', 8, 8, T, 0.5);
    expect(p.standPoint(0, 0)).toEqual(p.toScreen(T / 2, T / 2));
  });
});
