import { BROAD_LEAF_WIDTH, BROAD_PAIRS, fruitGroups, paintBroadLeaf, paintLeafSpray, sprayLeaves } from '@render/assets/tree/broadleaf-painter';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { leafTones } from '@render/assets/pixel-palette';
import { countPixels, spanOf } from '@render/tests/kits/climbing-test-kit';

describe('broadleaf-painter', () => {
  const leaves = leafTones(0x4f9d3a);
  const TWIG = 0x7a4a21;

  it('grows opposite pairs of leaves along a twig and one at its end, the lowest drawn first', () => {
    const spray = { x: 20, y: 40, angle: -Math.PI / 2, length: 20, leaf: 12 };
    const drawn = sprayLeaves(spray);

    expect(drawn.length).toBe(BROAD_PAIRS.length * 2 + 1);
    BROAD_PAIRS.forEach((t) => {
      const pair = drawn.filter((l) => Math.abs(l.y - (spray.y - spray.length * t)) < 1e-6);
      expect(pair.length).withContext(`pair at ${t}`).toBe(2);
      expect(Math.cos(pair[0].angle) * Math.cos(pair[1].angle)).withContext(`pair at ${t}`).toBeLessThan(0);
    });
    const tip = drawn.find((l) => Math.abs(l.y - (spray.y - spray.length)) < 1e-6)!;
    expect(tip.length).toBeLessThan(spray.leaf);
    drawn.slice(1).forEach((l, i) => expect(Math.sin(l.angle)).toBeLessThanOrEqual(Math.sin(drawn[i].angle)));
  });

  it('paints an oval leaf about twice as long as wide, with a dark rim and a pale midrib', () => {
    const px = new PixelCanvas(40, 20);
    paintBroadLeaf(px, { x: 4, y: 10, angle: 0, length: 30 }, leaves, 7, 0);

    expect(spanOf(px, { row: 10 })).toBeGreaterThanOrEqual(29);
    expect(spanOf(px, { column: 19 })).toBeCloseTo(2 * 30 * BROAD_LEAF_WIDTH, -1);
    expect(spanOf(px, { column: 19 })).toBeLessThan(spanOf(px, { row: 10 }) / 1.6);
    // The edge is dark all round, the midrib lighter than the blade beside it.
    const top = Array.from({ length: 20 }, (_, y) => y).find((y) => px.filled(19, y))!;
    expect(px.get(19, top)).toBe(leaves.deep);
    expect([leaves.light, leaves.spec]).toContain(px.get(16, 9));
    expect([leaves.dark, leaves.mid]).toContain(px.get(16, 7));
    // The half facing the ground is darker.
    expect(px.get(16, 12)).toBe(leaves.dark);
  });

  it('shows side veins on a large leaf only', () => {
    // Shaded down to the dark tone, the blade off the midrib is lighter only where a vein runs.
    const large = new PixelCanvas(40, 20);
    paintBroadLeaf(large, { x: 4, y: 10, angle: 0, length: 30 }, leaves, 7, 0.6);
    expect(countPixels(large, (c, _x, y) => y <= 8 && c === leaves.mid)).toBeGreaterThan(0);

    const small = new PixelCanvas(12, 8);
    paintBroadLeaf(small, { x: 1, y: 4, angle: 0, length: 9 }, leaves, 7, 0.6);
    expect(countPixels(small)).toBeGreaterThan(0);
    expect(countPixels(small, (c, _x, y) => y <= 2 && c === leaves.mid)).toBe(0);
  });

  it('paints a twig under its leaves', () => {
    const px = new PixelCanvas(40, 50);
    paintLeafSpray(px, { x: 20, y: 46, angle: -Math.PI / 2, length: 30, leaf: 12 }, leaves, TWIG, 2, 3, 0);

    expect(px.get(20, 45)).toBe(TWIG);
    expect(countPixels(px, (c) => c === leaves.deep)).toBeGreaterThan(0);
    expect(spanOf(px, { row: 46 - 30 * BROAD_PAIRS[0] })).toBeGreaterThan(12);
  });

  it('groups fruit slots that hang close together, chaining neighbours, and keeps lone fruit alone', () => {
    const groups = fruitGroups(
      [
        { x: 0, y: 0 },
        { x: 0.3, y: 0 },
        { x: 0.6, y: 0 },
        { x: 2, y: 2 },
      ],
      0.45,
    );

    expect(groups).toEqual([
      { x: 0.3, y: 0, size: 3 },
      { x: 2, y: 2, size: 1 },
    ]);
    expect(fruitGroups([], 0.45)).toEqual([]);
  });
});
