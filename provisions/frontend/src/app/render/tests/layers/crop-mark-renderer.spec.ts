import { CropMarkRenderer } from '@render/layers/crop-mark-renderer';
import { createLayerKit } from '@render/tests/kits/layers-test-kit';

describe('CropMarkRenderer', () => {
  function setup(animations = true) {
    const kit = createLayerKit({ width: 4, height: 4, animations });
    const layer = kit.layer();
    const marks = new CropMarkRenderer(layer, kit.ctx);
    kit.farm.inventory.add('carrot_seed', 5);
    const plant = (x: number, y: number) => {
      kit.farm.planting.till(x, y);
      kit.farm.planting.plant(x, y, 'carrot_seed');
      return kit.farm.grid.get(x, y)!.crop!;
    };
    return { ...kit, layer, marks, plant };
  }

  it('a healthy crop in the open has no marks', () => {
    const t = setup();
    t.plant(0, 0);
    t.marks.syncAll();
    expect(t.layer.children.length).toBe(0);
  });

  it('shows pests and a net, and takes each away on its own', () => {
    const t = setup();
    const crop = t.plant(1, 1);
    crop.pestDays = 0;
    crop.covered = true;
    t.marks.syncAll();
    t.marks.syncAll();
    expect(t.marks.counts).toEqual({ pests: 1, nets: 1 });
    const all = t.layer.children.length;
    delete crop.covered;
    t.marks.reconcile(1, 1);
    expect(t.layer.children.length).toBe(all - 1);
    delete crop.pestDays;
    t.marks.reconcile(1, 1);
    expect(t.layer.children.length).toBe(0);
  });

  it('a withered crop has no pests on it any more', () => {
    const t = setup();
    const crop = t.plant(1, 1);
    crop.pestDays = 2;
    t.marks.reconcile(1, 1);
    crop.withered = true;
    t.marks.reconcile(1, 1);
    expect(t.marks.counts.pests).toBe(0);
  });

  it('the pests crawl, but stand still while animations are off', () => {
    [true, false].forEach((animations) => {
      const t = setup(animations);
      t.plant(1, 1).pestDays = 0;
      t.marks.syncAll();
      const at = () => t.layer.children.map(({ x, y }) => `${x},${y}`).join(' ');
      const before = at();
      t.marks.update(900);
      expect(at() !== before).toBe(animations);
      t.marks.destroy();
      expect(t.layer.children.length).toBe(0);
    });
  });
});
