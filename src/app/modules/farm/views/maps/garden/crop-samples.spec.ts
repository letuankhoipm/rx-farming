import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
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

  it('zooms out to fit a smaller window, and grows the field for a larger one', () => {
    const large = { width: 3440, height: 1440 };
    expect(layoutCropSamples(crops, large).zoom).toBe(1);
    expect(layoutCropSamples(crops, { width: 1440, height: 900 }, large).zoom).toBeLessThan(1);
    expect(layoutCropSamples(crops, { width: 1440, height: 900 }, large).size).toBeGreaterThan(size);
  });
});
