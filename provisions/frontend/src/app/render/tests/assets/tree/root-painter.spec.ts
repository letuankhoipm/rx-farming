import { RIPENESS_LEVELS, Ripeness, RootForm } from '@farming/index';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { petalTones } from '@render/assets/pixel-palette';
import { paintPulledRoot, paintRoot, pulledRootSize, RootLook, rootExtent, rootLeafLift, rootSize, ROOT_LEAF_SINK } from '@render/assets/tree/root-painter';
import { countPixels, spanOf } from '@render/tests/kits/climbing-test-kit';

describe('root painter', () => {
  const body = petalTones(0xf7f6ee);
  const shoulder = petalTones(0xb8d890);
  const soil = petalTones(0x8a5a34);
  const d = 11;
  const k = 2;
  const look = (ripeness: Ripeness, form: RootForm = 'taproot'): RootLook => ({ form, ripeness, body, shoulder, soil });
  const isBody = (color: number) => [body.light, body.mid, body.shadow].includes(color);
  const isShoulder = (color: number) => [shoulder.light, shoulder.mid, shoulder.shadow].includes(color);
  const isSoil = (color: number) => Object.values(soil).includes(color);

  const standing = (ripeness: Ripeness = 'ripe', form: RootForm = 'taproot'): PixelCanvas => {
    const size = rootExtent(form, d, ripeness);
    const px = new PixelCanvas(size.width * k, size.height * k);
    paintRoot(px, k, d, look(ripeness, form));
    return px;
  };

  const rows = (px: PixelCanvas, pick: (color: number) => boolean): number[] =>
    Array.from({ length: px.height }, (_, y) => y).filter((y) => countPixels(px, (color, _x, row) => row === y && pick(color)) > 0);

  it('stands the root on the canvas centre: nothing but soil below its foot', () => {
    const px = standing();
    const foot = px.height / 2;

    expect(Math.max(...rows(px, isBody))).toBeLessThan(foot);
    expect(rows(px, isSoil).some((y) => y >= foot)).toBeTrue();
    expect(rows(px, () => true).every((y) => y < foot + px.height / 4)).toBeTrue();
  });

  it('shows more of the root above the ground, and a wider one, as it ripens', () => {
    const sizes = RIPENESS_LEVELS.map((level) => rootSize('taproot', d, level));
    const area = RIPENESS_LEVELS.map((level) => countPixels(standing(level), isBody));

    expect(sizes[0].height).toBeLessThan(sizes[1].height);
    expect(sizes[1].height).toBeLessThan(sizes[2].height);
    expect(sizes[0].width).toBeLessThan(sizes[2].width);
    expect(area[0]).toBeLessThan(area[2]);
    expect(rootSize('taproot', d, 'ripe')).toEqual({ width: d, height: Math.round(d * 1.3) });
  });

  it('tints the shoulder toward the leaves above the white body, lit from the left', () => {
    const px = standing();
    const shoulderRows = rows(px, isShoulder);
    const bodyRows = rows(px, (color) => isBody(color));

    expect(shoulderRows.length).toBeGreaterThan(0);
    expect(Math.min(...shoulderRows)).toBeLessThan(Math.min(...bodyRows));
    const row = Math.round(px.height / 2 - (rootSize('taproot', d, 'ripe').height * k) / 3);
    const left = Array.from({ length: px.width }, (_, x) => x).find((x) => isBody(px.get(x, row)))!;
    const right = Array.from({ length: px.width }, (_, x) => px.width - 1 - x).find((x) => isBody(px.get(x, row)))!;
    expect(px.get(left, row)).toBe(body.light);
    expect(px.get(right, row)).toBe(body.shadow);
  });

  it('outlines the root and heaps soil wider than the root round its foot', () => {
    const px = standing();
    const foot = px.height / 2;

    expect(countPixels(px, (color) => color === body.rim)).toBeGreaterThan(0);
    expect(spanOf(px, { row: Math.floor(foot) })).toBeGreaterThan(d * k);
  });

  it('lays a pulled root on its side, longer than wide, the tail thinner than the crown', () => {
    const size = pulledRootSize('taproot', d);
    const px = new PixelCanvas(size.width * k, size.height * k);
    paintPulledRoot(px, k, d, { form: 'taproot', body, shoulder });

    expect(size.width).toBeGreaterThan(size.height * 2);
    expect(spanOf(px, { column: Math.round(px.width * 0.25) })).toBeGreaterThan(spanOf(px, { column: Math.round(px.width * 0.9) }));
    expect(countPixels(px, isShoulder)).toBeGreaterThan(0);
    expect(countPixels(px, isSoil)).toBe(0);
  });

  it('lays a tuber mostly out of the soil: a wide oval, no shoulder tint, with dark eyes on its skin', () => {
    const px = standing('ripe', 'tuber');
    const size = rootSize('tuber', d, 'ripe');
    const foot = px.height / 2;

    expect(size.width).toBeGreaterThan(size.height * 1.2);
    expect(size.height).toBeGreaterThan(size.width * 0.6);
    expect(Math.max(...rows(px, isBody))).toBeLessThan(foot);
    expect(countPixels(px, isShoulder)).toBe(0);
    expect(countPixels(px, isSoil)).toBeGreaterThan(0);
    const top = Math.min(...rows(px, isBody));
    expect(spanOf(px, { row: top })).toBeLessThan(spanOf(px, { row: Math.floor(foot) - 2 }));
    expect(countPixels(standing('unripe', 'tuber'), isBody)).toBeLessThan(countPixels(px, isBody));
  });

  it('draws a pulled tuber as a whole oval, about 1.4 times as long as wide', () => {
    const size = pulledRootSize('tuber', d);
    const px = new PixelCanvas(size.width * k, size.height * k);
    paintPulledRoot(px, k, d, { form: 'tuber', body, shoulder });
    const middle = spanOf(px, { column: Math.round(px.width / 2) });

    expect(size.width / size.height).toBeGreaterThan(1.2);
    expect(middle).toBeGreaterThan(spanOf(px, { column: Math.round(px.width * 0.15) }));
    expect(countPixels(px, isShoulder)).toBe(0);
    expect(countPixels(px, (color) => color === body.shadow)).toBeGreaterThan(0);
  });
  it('lifts the leaves to just under the crown of a standing root, never below the ground', () => {
    const ripe = rootExtent('taproot', d, 'ripe').height;
    const young = rootExtent('taproot', d, 'unripe').height;

    expect(rootLeafLift(ripe)).toBe(rootSize('taproot', d, 'ripe').height - ROOT_LEAF_SINK);
    expect(rootLeafLift(ripe)).toBeGreaterThan(rootLeafLift(young));
    expect(rootLeafLift(4)).toBe(0);
  });
});
