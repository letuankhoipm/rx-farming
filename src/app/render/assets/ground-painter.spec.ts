import { RenderConfig } from '../config/render.config';
import { MASK_EAST, MASK_WEST, SOIL_MASK_COUNT } from '../util/autotile.func';
import { BANK_HEIGHT, DECOR_HEIGHT, DECOR_WIDTH, paintBank, paintFloodTile, paintFlower, paintGrassTile, paintSoilTile, paintTuft, TileFrame, tileTextureSize } from './ground-painter';
import { PixelCanvas } from './pixel-canvas';

describe('ground painter', () => {
  const k = RenderConfig.tree.pixelDetail;
  const iso: TileFrame = { mode: 'isometric', size: RenderConfig.tileSize, squash: RenderConfig.isoSquash };
  const flat: TileFrame = { ...iso, mode: 'flat' };
  const FULL_MASK = SOIL_MASK_COUNT - 1;

  function tile(frame: TileFrame, paint: (px: PixelCanvas) => void): PixelCanvas {
    const { width, height } = tileTextureSize(frame);
    const px = new PixelCanvas(width * k, height * k);
    paint(px);
    return px;
  }
  /** Whether the canvas is filled at a position inside the isometric tile (0..1 along each grid axis). */
  function filledAt(px: PixelCanvas, u: number, v: number): boolean {
    const x = px.width / 2 + (u - v) * iso.size * k;
    const y = px.height / 2 + (u + v - 1) * iso.size * iso.squash * k;
    return px.filled(Math.floor(x), Math.floor(y));
  }
  function count(px: PixelCanvas): number {
    let n = 0;
    for (let y = 0; y < px.height; y++) for (let x = 0; x < px.width; x++) if (px.filled(x, y)) n++;
    return n;
  }
  const pixels = (px: PixelCanvas) => Array.from({ length: px.width * px.height }, (_, i) => px.get(i % px.width, Math.floor(i / px.width)));

  it('fills the whole tile with grass: a diamond in the isometric view, a square from the top', () => {
    const diamond = tile(iso, (px) => paintGrassTile(px, k, iso, 0));
    [[0.01, 0.01], [0.99, 0.01], [0.01, 0.99], [0.99, 0.99], [0.5, 0.5]].forEach(([u, v]) => expect(filledAt(diamond, u, v)).toBeTrue());
    expect(diamond.filled(0, 0)).toBeFalse();

    const square = tile(flat, (px) => paintGrassTile(px, k, flat, 0));
    expect(count(square)).toBeGreaterThanOrEqual((flat.size * k) ** 2);
  });

  it('is deterministic and differs between grass variants', () => {
    const draw = (variant: number) => pixels(tile(iso, (px) => paintGrassTile(px, k, iso, variant)));
    expect(draw(1)).toEqual(draw(1));
    expect(draw(1)).not.toEqual(draw(2));
  });

  it('leaves grass showing on open soil sides only, so joined beds have no gap', () => {
    const joined = tile(iso, (px) => paintSoilTile(px, k, iso, FULL_MASK, false));
    const alone = tile(iso, (px) => paintSoilTile(px, k, iso, 0, false));
    const row = tile(iso, (px) => paintSoilTile(px, k, iso, MASK_EAST | MASK_WEST, false));

    [[0.005, 0.5], [0.995, 0.5], [0.5, 0.005]].forEach(([u, v]) => expect(filledAt(joined, u, v)).toBeTrue());
    expect(filledAt(alone, 0.005, 0.5)).toBeFalse();
    expect(filledAt(alone, 0.5, 0.005)).toBeFalse();
    expect(filledAt(row, 0.005, 0.5)).toBeTrue();
    expect(filledAt(row, 0.5, 0.005)).toBeFalse();
  });

  it('wet soil covers exactly the dry bed for every mask, in other colours', () => {
    for (let mask = 0; mask < SOIL_MASK_COUNT; mask++) {
      const dry = pixels(tile(iso, (px) => paintSoilTile(px, k, iso, mask, false)));
      const wet = pixels(tile(iso, (px) => paintSoilTile(px, k, iso, mask, true)));
      expect(wet.map((c) => c < 0)).toEqual(dry.map((c) => c < 0));
      expect(wet).not.toEqual(dry);
    }
  });

  it('floods three quarters of the tile while the crop grows and a tenth once it is ripe, from the middle, with soil all round', () => {
    const { cover } = RenderConfig.flood;
    const flood = (frame: TileFrame, share: number) => tile(frame, (px) => paintFloodTile(px, k, frame, share, 0));

    expect(cover).toEqual({ growing: 0.75, ripe: 0.1, storm: 0.92 });
    [iso, flat].forEach((frame) => {
      const ground = (frame.size * k) ** 2 * (frame.mode === 'isometric' ? 2 * frame.squash : 1);
      [cover.growing, cover.ripe, cover.storm].forEach((share) => expect(count(flood(frame, share)) / ground).withContext(`${frame.mode} ${share}`).toBeCloseTo(share, 2));
    });
    const bare = (px: PixelCanvas, edge: number) => [[edge, 0.5], [1 - edge, 0.5], [0.5, edge], [0.5, 1 - edge]].forEach(([u, v]) => expect(filledAt(px, u, v)).toBeFalse());
    bare(flood(iso, cover.growing), 0.02);
    bare(flood(iso, cover.ripe), 0.3);
    expect(filledAt(flood(iso, cover.ripe), 0.5, 0.5)).toBeTrue();
    expect(count(flood(iso, 0))).toBe(0);
  });

  it('ripples inside an unmoving shore and loops without a jump', () => {
    const at = (t: number) => pixels(tile(iso, (px) => paintFloodTile(px, k, iso, RenderConfig.flood.cover.growing, t)));
    const changed = (a: number[], b: number[]) => a.filter((c, i) => c !== b[i]).length;
    const { frames } = RenderConfig.flood;
    const steps = Array.from({ length: frames }, (_, i) => at(i / frames));

    steps.forEach((step) => expect(step.map((c) => c < 0)).toEqual(steps[0].map((c) => c < 0)));
    const moves = steps.map((step, i) => changed(step, steps[(i + 1) % frames]));
    expect(Math.min(...moves)).toBeGreaterThan(0);
    expect(moves[frames - 1]).toBeLessThan(Math.max(...moves.slice(0, -1)) * 1.3);
  });

  it('spreads rain rings over a stormy plot without moving the shore', () => {
    const { storm } = RenderConfig.flood.cover;
    const at = (rain: number) => pixels(tile(iso, (px) => paintFloodTile(px, k, iso, storm, 0.2, rain)));
    expect(at(9).map((c) => c < 0)).toEqual(at(0).map((c) => c < 0));
    expect(at(9)).not.toEqual(at(0));
  });

  it('draws the bank along the slope of the front edge', () => {
    const bank = (left: boolean) => {
      const px = new PixelCanvas(iso.size * k, (iso.size * iso.squash + BANK_HEIGHT) * k);
      paintBank(px, k, iso, left);
      return px;
    };
    const left = bank(true);
    expect(left.filled(0, 0)).toBeTrue();
    expect(left.filled(left.width - 1, 0)).toBeFalse();
    const right = bank(false);
    expect(right.filled(0, 0)).toBeFalse();
    expect(right.filled(right.width - 1, 0)).toBeTrue();
  });

  it('stands tufts and flowers on the bottom of their texture', () => {
    [paintTuft, paintFlower].forEach((paint) => {
      for (let variant = 0; variant < 3; variant++) {
        const px = new PixelCanvas(DECOR_WIDTH * k, DECOR_HEIGHT * k);
        paint(px, k, variant);
        expect(Array.from({ length: px.width }, (_, x) => px.filled(x, px.height - 2)).some(Boolean)).toBeTrue();
      }
    });
  });
});
