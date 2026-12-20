import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { RenderConfig } from '@render/index';
import { layoutCropSamples } from './crop-samples';

describe('layoutCropSamples', () => {
  const crops = new CropRegistry([...DEFAULT_CROPS]).all();
  const { samples, labels, size } = layoutCropSamples(crops, { width: 1440, height: 900 });

  it('shows every crop at every stage, and withered', () => {
    for (const crop of crops) {
      const own = samples.filter((s) => s.cropId === crop.id);
      expect(own.filter((s) => !s.withered).map((s) => s.stageIndex)).toEqual([...crop.stages.keys()]);
      expect(own.filter((s) => s.withered).length).toBe(1);
    }
  });

  it('puts each crop on its own level row, with its name on the left', () => {
    const rows = crops.map((crop, i) => {
      const own = samples.filter((s) => s.cropId === crop.id);
      const levels = new Set([...own, labels[i]].map((s) => s.x + s.y));
      expect(levels.size).toBe(1);
      expect(labels[i].x - labels[i].y).toBeLessThan(Math.min(...own.map((s) => s.x - s.y)));
      return `${own[0].x},${own[0].y}`;
    });
    expect(new Set(rows).size).toBe(crops.length);
  });

  it('keeps every sample on a whole tile inside the grid, with free ground around it', () => {
    for (const { x, y } of samples) {
      expect(Number.isInteger(x) && Number.isInteger(y)).toBeTrue();
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
      expect(Math.max(x, y)).toBeLessThan(size);
      expect(samples.filter((s) => Math.abs(s.x - x) + Math.abs(s.y - y) < 2).length).toBe(1);
    }
  });

  it('still fits every row on a laptop screen with twice as many crops', () => {
    const many = [...crops, ...crops.map((crop) => ({ ...crop, id: `${crop.id}_2` }))];
    const view = { width: 1440, height: 900 };
    const layout = layoutCropSamples(many, view);
    const { tileSize, isoSquash } = RenderConfig;
    const span = (values: number[]) => Math.max(...values) - Math.min(...values);
    const tiles = [...layout.samples, ...layout.labels];

    expect(layout.samples.length).toBe(samples.length * 2);
    expect(span(tiles.map((t) => t.x - t.y)) * tileSize * layout.zoom).toBeLessThan(view.width);
    expect(span(tiles.map((t) => t.x + t.y)) * tileSize * isoSquash * layout.zoom).toBeLessThan(view.height);
  });

  it('zooms out to fit a smaller window, and grows the field for a larger one', () => {
    const large = { width: 3440, height: 1440 };
    const small = layoutCropSamples(crops, { width: 1440, height: 900 }, large).zoom;
    expect(small).toBeLessThan(1);
    expect(layoutCropSamples(crops, large).zoom).toBeGreaterThan(small);
    expect(layoutCropSamples(crops.slice(0, 6), large).zoom).toBe(1);
    expect(layoutCropSamples(crops, { width: 1440, height: 900 }, large).size).toBeGreaterThan(size);
  });
});
