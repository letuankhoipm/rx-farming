import { NetPenKind, netPenImage, paintNetPen, PEN_ART, PEN_CLEAR, PEN_WATER_ALPHA } from './net-pen-painter';

describe('paintNetPen', () => {
  const { w, h } = PEN_ART;
  const at = (x: number, y: number) => y * w + x;
  const centre = at(w / 2, h / 2);
  /** A pixel on the walkway of the near (bottom-right) edge, between the posts. */
  const walkway = at(Math.round(w * 0.7), Math.round(h * 0.7));

  it('paints inside the diamond only, leaving the corners of the image clear', () => {
    const pen = paintNetPen('empty');
    expect(pen.color[at(0, 0)]).toBe(PEN_CLEAR);
    expect(pen.color[at(w - 1, h - 1)]).toBe(PEN_CLEAR);
    expect(pen.color[centre]).not.toBe(PEN_CLEAR);
  });

  it('lets the waves show through the water, fainter, under a solid frame', () => {
    const pen = paintNetPen('empty');
    expect(pen.alpha[centre]).toBeGreaterThan(0);
    expect(pen.alpha[centre]).toBeLessThan(1);
    expect(pen.alpha[walkway]).toBe(1);
    // The open sea between the frame and the edge of the tile, just inside the far (top) corner.
    expect(pen.alpha[at(w / 2, 1)]).toBeCloseTo(PEN_WATER_ALPHA.sea, 5);
  });

  it('shows a slot without a frame: only see-through sea and four marker floats', () => {
    const slot = paintNetPen('slot');
    expect(slot.alpha[walkway]).toBeLessThan(1);
    expect(slot.alpha[centre]).toBeCloseTo(PEN_WATER_ALPHA.slot, 5);
  });

  it('shows fish in a stocked pen and greener water in a dirty one', () => {
    const empty = paintNetPen('empty');
    const stocked = paintNetPen('stocked');
    const dirty = paintNetPen('dirty');
    const changed = stocked.color.filter((color, i) => color !== empty.color[i]).length;
    expect(changed).toBeGreaterThan(10);
    const green = (color: number) => ((color >> 8) & 255) - (color & 255);
    expect(green(dirty.color[centre])).toBeGreaterThan(green(empty.color[centre]));
  });

  it('paints the same pixels every time', () => {
    for (const kind of ['slot', 'empty', 'stocked', 'dirty'] as NetPenKind[]) expect(paintNetPen(kind).color).toEqual(paintNetPen(kind).color);
  });

  it('gives each kind an image address, painted once', () => {
    const url = netPenImage('stocked');
    expect(url).toMatch(/^data:image\/png/);
    expect(netPenImage('stocked')).toBe(url);
    expect(netPenImage('slot')).not.toBe(url);
  });
});
