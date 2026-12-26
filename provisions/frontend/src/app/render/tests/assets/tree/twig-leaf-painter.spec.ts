import { paintTwigSpray, twigPath } from '@render/assets/tree/twig-leaf-painter';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { leafTones } from '@render/assets/pixel-palette';
import { countPixels } from '@render/tests/kits/climbing-test-kit';

describe('twig-leaf-painter', () => {
  const leaves = leafTones(0x4f9d3a);
  const TWIG = 0x7a4a21;

  it('bends a twig toward the ground by its tip, never past straight down', () => {
    const level = twigPath({ x: 10, y: 20, angle: 0, length: 40, leaf: 8, bend: 0.5 });
    const tip = level[level.length - 1];

    expect(tip.angle).toBeCloseTo(0.5, 5);
    expect(tip.y).toBeGreaterThan(20);
    expect(Math.hypot(tip.x - 10, tip.y - 20)).toBeLessThanOrEqual(40);
    // A twig already hanging nearly straight down turns only as far as straight down.
    const hanging = twigPath({ x: 10, y: 0, angle: Math.PI / 2 - 0.1, length: 30, leaf: 8, bend: 0.5 });
    expect(hanging[hanging.length - 1].angle).toBeCloseTo(Math.PI / 2, 5);
  });

  it('paints a long twig lined with many small leaves that leave the twig showing between them', () => {
    const px = new PixelCanvas(80, 60);
    paintTwigSpray(px, { x: 6, y: 30, angle: 0, length: 60, leaf: 8, bend: 0.3 }, leaves, TWIG, 2, 11, 0);

    expect(countPixels(px, (c) => c === TWIG)).toBeGreaterThan(0);
    expect(countPixels(px, (c) => c === leaves.deep)).toBeGreaterThan(0);
    const green = [leaves.dark, leaves.mid, leaves.light, leaves.spec].reduce((n, tone) => n + countPixels(px, (c) => c === tone), 0);
    expect(green).toBeGreaterThan(countPixels(px, (c) => c === TWIG));
    // The leaves run the length of the twig, on both sides of it.
    const filledAbove = Array.from({ length: 30 }, (_, y) => y).some((y) => px.filled(30, y));
    const filledBelow = Array.from({ length: 30 }, (_, y) => 31 + y).some((y) => px.filled(30, y));
    expect(filledAbove).toBeTrue();
    expect(filledBelow).toBeTrue();
  });

  it('paints the same spray the same way for the same seed', () => {
    const paint = (seed: number) => {
      const px = new PixelCanvas(60, 50);
      paintTwigSpray(px, { x: 30, y: 40, angle: -Math.PI / 2, length: 35, leaf: 7, bend: 0.5 }, leaves, TWIG, 2, seed, 0.3);
      return Array.from({ length: 50 * 60 }, (_, i) => px.get(i % 60, Math.floor(i / 60)));
    };

    expect(paint(5)).toEqual(paint(5));
    expect(paint(5)).not.toEqual(paint(6));
  });
});
