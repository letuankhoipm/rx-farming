import { RenderConfig } from '@render/config/render.config';
import { FLOOD_JOINTS, FloodJoint, MASK_EAST, MASK_WEST, SOIL_MASK_COUNT } from '@render/assets/autotile.func';
import { BANK_HEIGHT, DECOR_HEIGHT, DECOR_WIDTH, floodJointSize, floodShore, paintBank, paintFloodJoint, paintFloodTile, paintFlower, paintGrassTile, paintPathTile, pathSlabs, PAVING, paintSoilSnow, paintSoilTile, paintTuft, TileFrame, tileTextureSize } from '@render/assets/ground-painter';
import { PixelCanvas } from '@render/assets/pixel-canvas';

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

  it('lays snow on the bed only, on the part asked for, and more snow only adds to less', () => {
    for (const mask of [0, MASK_EAST | MASK_WEST, FULL_MASK]) {
      const bed = pixels(tile(iso, (px) => paintSoilTile(px, k, iso, mask, false)));
      const snow = (cover: number) => pixels(tile(iso, (px) => paintSoilSnow(px, k, iso, mask, cover)));
      const light = snow(0.2);
      const heavy = snow(0.8);
      const lying = (art: number[]) => art.filter((c) => c >= 0).length;
      expect(heavy.every((c, i) => c < 0 || bed[i] >= 0)).withContext(`mask ${mask}`).toBeTrue();
      expect(light.every((c, i) => c < 0 || heavy[i] >= 0)).withContext(`mask ${mask}`).toBeTrue();
      expect(lying(heavy) / lying(light)).toBeCloseTo(4, 1);
      // At least a fifth of the soil stays bare, and the rim of a bed on its own.
      expect(lying(heavy)).toBeLessThanOrEqual(Math.ceil(lying(bed) * 0.8));
      expect(lying(snow(0))).toBe(0);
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

  describe('joints between flooded plots', () => {
    const { cover, alpha } = RenderConfig.flood;
    const joint = (frame: TileFrame, kind: FloodJoint, share = cover.growing, t = 0) => {
      const { width, height } = floodJointSize(frame, kind);
      const px = new PixelCanvas(width * k, height * k);
      paintFloodJoint(px, k, frame, { cover: share, shore: floodShore(frame, share), alpha }, kind, t);
      return px;
    };
    /** Whether a joint is filled at a place on the ground, counted from the corner of the plot it belongs to. */
    const wetAt = (px: PixelCanvas, frame: TileFrame, kind: FloodJoint, u: number, v: number) => {
      const du = (u - FLOOD_JOINTS[kind].u) * frame.size * k;
      const dv = (v - FLOOD_JOINTS[kind].v) * frame.size * k;
      const flatView = frame.mode === 'flat';
      return px.filled(Math.floor(px.width / 2 + (flatView ? du : du - dv)), Math.floor(px.height / 2 + (flatView ? dv : (du + dv) * frame.squash)));
    };

    it('fills the bank on one side up to both pools, but not its ends, where other banks may meet it', () => {
      [iso, flat].forEach((frame) => {
        const east = joint(frame, 'east');
        [0.97, 1, 1.03].forEach((u) => expect(wetAt(east, frame, 'east', u, 0.5)).withContext(`${frame.mode} ${u}`).toBeTrue());
        [0.02, 0.98].forEach((v) => expect(wetAt(east, frame, 'east', 1, v)).withContext(`${frame.mode} ${v}`).toBeFalse());
        expect(wetAt(east, frame, 'east', 0.8, 0.5)).toBeFalse();
        expect(wetAt(joint(frame, 'south'), frame, 'south', 0.5, 1)).toBeTrue();
      });
    });

    it('leaves no soil between four pools once their sides and the corner are under water', () => {
      const parts = (['east', 'south', 'corner'] as const).map((kind) => ({ kind, px: joint(iso, kind) }));
      const pool = tile(iso, (px) => paintFloodTile(px, k, iso, cover.growing, 0));
      // The sides of the plot itself; those of the next plots (right and below) are the same ones moved by one.
      const wet = (u: number, v: number) =>
        filledAt(pool, u % 1, v % 1) || parts.some(({ kind, px }) => wetAt(px, iso, kind, u, v) || (kind === 'east' && wetAt(px, iso, kind, u, v - 1)) || (kind === 'south' && wetAt(px, iso, kind, u - 1, v)));
      for (let u = 0.5; u < 1.5; u += 0.02) for (let v = 0.5; v < 1.5; v += 0.02) expect(wet(u, v)).withContext(`${u.toFixed(2)}, ${v.toFixed(2)}`).toBeTrue();
    });

    it('ripples like the pools, while the shore lines at the ends of a bank are thin', () => {
      (['east', 'south', 'corner'] as const).forEach((kind) => expect(pixels(joint(iso, kind, cover.storm, 0))).not.toEqual(pixels(joint(iso, kind, cover.storm, 0.5))));
      expect(count(joint(iso, 'east_shore'))).toBeGreaterThan(0);
      expect(count(joint(iso, 'east_shore'))).toBeLessThan(count(joint(iso, 'east')) / 4);
    });
  });

  describe('split-stone path', () => {
    const MOSS = 0x00ff00;

    it('lays squared slabs in rows: rectangles along the grid that cover the tile with no gap or overlap', () => {
      for (let variant = 0; variant < 12; variant++) {
        const slabs = pathSlabs(variant);
        const area = slabs.reduce((sum, s) => sum + (s.u1 - s.u0) * (s.v1 - s.v0), 0);
        expect(area).toBeCloseTo(1, 9);
        expect(slabs.every((s) => s.u0 >= 0 && s.v0 >= 0 && s.u1 <= 1 && s.v1 <= 1 && s.u1 - s.u0 >= 0.2 && s.v1 - s.v0 >= 0.2)).toBeTrue();
        // Every slab of a row is exactly as tall as the row, so the rows are straight bands.
        const rows = [...new Set(slabs.map((s) => `${s.v0}:${s.v1}`))].map((band) => slabs.filter((s) => `${s.v0}:${s.v1}` === band));
        rows.forEach((row) => {
          const across = [...row].sort((a, b) => a.u0 - b.u0);
          expect(across[0].u0).toBe(0);
          expect(across[across.length - 1].u1).toBe(1);
          across.slice(1).forEach((slab, i) => expect(slab.u0).toBe(across[i].u1));
        });
      }
    });

    it('uses the travertine of the house forecourt (PAVING) for its slabs and joints', () => {
      const px = tile(flat, (canvas) => paintPathTile(canvas, k, flat, 0, MOSS));
      const colours = new Set(pixels(px));

      pathSlabs(0).forEach((slab) => {
        expect(PAVING.stones).toContain(slab.stone);
        expect(colours.has(slab.stone)).toBeTrue();
      });
      expect(colours.has(PAVING.joint)).toBeTrue();
      expect(colours.has(PAVING.crack)).toBeTrue();
    });

    it('staggers the joints of rows that touch, like laid flagstones', () => {
      let checked = 0;
      for (let variant = 0; variant < 12; variant++) {
        const slabs = pathSlabs(variant);
        const bands = [...new Set(slabs.map((s) => s.v0))].sort((a, b) => a - b);
        for (let r = 1; r < bands.length; r++) {
          const joints = (v0: number) => slabs.filter((s) => s.v0 === v0 && s.u0 > 0).map((s) => s.u0);
          joints(bands[r]).forEach((j) => joints(bands[r - 1]).forEach((a) => {
            expect(Math.abs(a - j)).toBeGreaterThan(0.05);
            checked++;
          }));
        }
      }
      expect(checked).toBeGreaterThan(0);
    });

    it('paves the whole tile, the same for a variant every time and different between variants', () => {
      const a = tile(iso, (px) => paintPathTile(px, k, iso, 0, MOSS));
      [[0.01, 0.01], [0.99, 0.01], [0.01, 0.99], [0.99, 0.99], [0.5, 0.5]].forEach(([u, v]) => expect(filledAt(a, u, v)).toBeTrue());
      expect(a.filled(0, 0)).toBeFalse();
      expect(pixels(tile(iso, (px) => paintPathTile(px, k, iso, 0, MOSS)))).toEqual(pixels(a));
      expect(pixels(tile(iso, (px) => paintPathTile(px, k, iso, 1, MOSS)))).not.toEqual(pixels(a));
    });

    it('is mostly stone in a few tones, with earth and a little of the lawn in the joints and along the edges', () => {
      const px = tile(flat, (canvas) => paintPathTile(canvas, k, flat, 2, MOSS));
      const all = pixels(px).filter((c) => c !== 0);
      const moss = all.filter((c) => c === MOSS).length;
      const tones = new Set(all);

      expect(moss).toBeGreaterThan(0);
      expect(moss).toBeLessThan(all.length * 0.15);
      expect(tones.size).toBeGreaterThan(6);
      // The tile's own edge is a joint: no slab runs on into the next tile.
      const edge = [px.get(px.width / 2, (px.height - flat.size * k) / 2), px.get((px.width - flat.size * k) / 2, px.height / 2)];
      const middle = px.get(px.width / 2, px.height / 2);
      expect(edge.every((c) => c !== middle || c === MOSS)).toBeTrue();
    });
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
