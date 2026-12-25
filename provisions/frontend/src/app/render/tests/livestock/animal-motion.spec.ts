import { advanceWander, shelterSpot, startWander, WanderState, yardOf } from '@render/livestock/animal-motion.func';

const PEN = { x: 10, y: 4, cols: 3, rows: 3 };

function walk(id: number, steps: number, dtMs = 100): WanderState[] {
  const yard = yardOf(PEN);
  const states = [startWander(yard, id)];
  for (let i = 0; i < steps; i++) states.push(advanceWander(states[states.length - 1], yard, id, dtMs, true));
  return states;
}

describe('animal motion', () => {
  it('keeps the yard off the back row, where the shelter stands', () => {
    const yard = yardOf(PEN);
    expect(yard.y0).toBeGreaterThan(PEN.y + 1);
    expect(yard.x0).toBeGreaterThan(PEN.x);
    expect(yard.x1).toBeLessThan(PEN.x + PEN.cols);
    expect(yard.y1).toBeLessThan(PEN.y + PEN.rows);
  });

  it('stays inside the yard however long it walks', () => {
    const yard = yardOf(PEN);
    for (const id of [1, 2, 7, 42]) {
      for (const s of walk(id, 600, 160)) {
        expect(s.x).toBeGreaterThanOrEqual(yard.x0 - 1e-9);
        expect(s.x).toBeLessThanOrEqual(yard.x1 + 1e-9);
        expect(s.y).toBeGreaterThanOrEqual(yard.y0 - 1e-9);
        expect(s.y).toBeLessThanOrEqual(yard.y1 + 1e-9);
      }
    }
  });

  it('is deterministic: the same animal takes the same path', () => {
    expect(walk(5, 200)).toEqual(walk(5, 200));
  });

  it('gives different animals different paths', () => {
    expect(walk(5, 50)[50]).not.toEqual(walk(6, 50)[50]);
  });

  it('moves and turns to face the way it walks', () => {
    const states = walk(3, 300);
    expect(states.some((s, i) => i > 0 && (s.x !== states[i - 1].x || s.y !== states[i - 1].y))).toBeTrue();
    for (let i = 1; i < states.length; i++) {
      const dx = states[i].x - states[i - 1].x;
      if (Math.abs(dx) > 0.02) expect(states[i].facing).toBe(dx < 0 ? -1 : 1);
    }
    expect(states[states.length - 1].leg).toBeGreaterThan(1);
  });

  it('stands still when it is not walking', () => {
    const yard = yardOf(PEN);
    const start = startWander(yard, 9);
    expect(advanceWander(start, yard, 9, 1000, false)).toBe(start);
    expect(advanceWander(start, yard, 9, 0, true)).toBe(start);
  });

  it('is brought back inside when the pen moves', () => {
    const start = startWander(yardOf(PEN), 9);
    const moved = yardOf({ ...PEN, x: 30 });
    const s = advanceWander(start, moved, 9, 100, false);
    expect(s.x).toBeGreaterThanOrEqual(moved.x0);
    expect(s.x).toBeLessThanOrEqual(moved.x1);
  });

  it('lines sheltered animals up along the front of the shelter, inside the pen', () => {
    const spots = [0, 1, 2, 3].map((i) => shelterSpot(PEN, i, 4));
    for (const spot of spots) {
      expect(spot.x).toBeGreaterThan(PEN.x);
      expect(spot.x).toBeLessThan(PEN.x + PEN.cols);
      expect(spot.y).toBeCloseTo(PEN.y + 1.15, 5);
    }
    expect(new Set(spots.map((s) => s.x)).size).toBe(4);
  });
});
