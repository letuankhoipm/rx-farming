import { plantAt } from '@farming/testing/farming-test-kit';
import { CropInstance } from '@farming/index';
import { Container } from 'pixi.js';
import { CropRenderer } from '@render/layers/crop-renderer';
import { createLayerKit } from '@render/tests/kits/layers-test-kit';

describe('CropRenderer', () => {
  const crop = (cropId: string, stageIndex = 0, withered = false): CropInstance => ({
    cropId,
    stageIndex,
    daysInStage: 0,
    consecutiveDryDays: 0,
    withered,
    plantedOnDay: 1,
    harvestsDone: 0,
  });

  function setup(animations = false) {
    const kit = createLayerKit({ animations });
    const layer = new Container();
    const crops = new CropRenderer(layer, kit.ctx);
    const plant = (x: number, y: number, c: CropInstance) => {
      const plot = kit.farm.grid.get(x, y)!;
      plot.state = 'planted';
      plot.crop = c;
    };
    const remove = (x: number, y: number) => {
      const plot = kit.farm.grid.get(x, y)!;
      plot.state = 'tilled';
      plot.crop = null;
    };
    return { ...kit, layer, crops, plant, remove };
  }

  it('renders the stage spriteKey from data, not a hardcoded id', () => {
    const t = setup();
    spyOn(t.textures, 'get').and.callThrough();
    t.plant(1, 2, crop('carrot', 1));
    t.crops.reconcile(1, 2, 'plant');
    expect(t.textures.get).toHaveBeenCalledWith('carrot_sprout');
    expect(t.layer.children.length).toBe(1);
    const sprite = t.layer.children[0];
    expect(sprite.x).toBe(1.5 * t.ctx.config.tileSize);
    expect(sprite.y).toBe(3 * t.ctx.config.tileSize);
    expect(sprite.zIndex).toBe(2);
  });

  it('isometric view: stands upright at the projected tile centre and sorts by x + y depth', () => {
    const kit = createLayerKit({ renderConfig: { viewMode: 'isometric' } });
    const layer = new Container();
    const crops = new CropRenderer(layer, kit.ctx);
    for (const [x, y] of [[1, 2], [3, 3]]) {
      const plot = kit.farm.grid.get(x, y)!;
      plot.state = 'planted';
      plot.crop = crop('carrot', 1);
      crops.reconcile(x, y);
    }
    const stand = kit.ctx.projection.standPoint(1, 2);
    const [a, b] = layer.children;
    expect([a.x, a.y]).toEqual([stand.x, stand.y]);
    expect(a.zIndex).toBe(3);
    expect(b.zIndex).toBe(6);
  });

  it('swaps the texture when the stage advances without adding sprites', () => {
    const t = setup();
    spyOn(t.textures, 'get').and.callThrough();
    t.plant(0, 0, crop('carrot', 0));
    t.crops.reconcile(0, 0, 'plant');
    t.plant(0, 0, crop('carrot', 2));
    t.crops.reconcile(0, 0, 'stage');
    expect(t.textures.get).toHaveBeenCalledWith('carrot_growing');
    expect(t.crops.activeSprites).toBe(1);
  });

  it('uses the generic withered texture and tint for withered crops', () => {
    const t = setup();
    spyOn(t.textures, 'get').and.callThrough();
    t.plant(0, 0, crop('carrot', 3, true));
    t.crops.reconcile(0, 0, 'wither');
    expect(t.textures.get).toHaveBeenCalledWith('crop_withered_large');
    expect((t.layer.children[0] as { tint: number }).tint).toBe(t.ctx.config.witheredTint);
  });

  it('edge case 5: renders nothing and warns once when the crop definition is missing', () => {
    const t = setup();
    const warn = spyOn(console, 'warn');
    t.plant(0, 0, crop('ghost'));
    t.crops.reconcile(0, 0, 'plant');
    t.crops.reconcile(0, 0);
    expect(t.crops.activeSprites).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('edge case 6: harvest and plant on the same tile in one frame never duplicate or orphan sprites', () => {
    const t = setup(true);
    t.plant(1, 1, crop('carrot', 3));
    t.crops.reconcile(1, 1, 'plant');
    t.tweens.update(1000);

    t.remove(1, 1);
    t.crops.reconcile(1, 1, 'harvest');
    t.plant(1, 1, crop('carrot', 0));
    t.crops.reconcile(1, 1, 'plant');
    expect(t.crops.activeSprites).toBe(2);

    t.tweens.update(1000);
    expect(t.crops.activeSprites).toBe(1);
    expect(t.layer.children.length).toBe(1);
  });

  it('keeps one sprite when a regrowing crop is harvested back to an earlier stage', () => {
    const t = setup(true);
    t.plant(0, 0, crop('berry', 2));
    t.crops.reconcile(0, 0, 'plant');
    t.tweens.update(1000);
    t.plant(0, 0, crop('berry', 1));
    t.crops.reconcile(0, 0, 'harvest');
    expect(t.crops.activeSprites).toBe(1);
  });

  it('animations disabled: final state is applied instantly', () => {
    const t = setup(false);
    t.plant(0, 0, crop('carrot', 0));
    t.crops.reconcile(0, 0, 'plant');
    expect(t.layer.children[0].scale.x).toBe(1);
    t.remove(0, 0);
    t.crops.reconcile(0, 0, 'harvest');
    expect(t.crops.activeSprites).toBe(0);
  });

  it('plays the mature idle bob, scaling within the configured amplitude', () => {
    const t = setup(true);
    t.plant(0, 0, crop('carrot', 3));
    t.crops.reconcile(0, 0);
    t.crops.updateIdle(300);
    const scale = t.layer.children[0].scale.x;
    expect(Math.abs(scale - 1)).toBeLessThanOrEqual(t.ctx.config.matureBobAmplitude);
  });

  it('pool stays bounded after 1,000 plant/harvest cycles (animations off and on)', () => {
    for (const animations of [false, true]) {
      const t = setup(animations);
      for (let i = 0; i < 1000; i++) {
        t.plant(2, 2, crop('carrot', 3));
        t.crops.reconcile(2, 2, 'plant');
        t.remove(2, 2);
        t.crops.reconcile(2, 2, 'harvest');
        t.tweens.update(1000);
      }
      expect(t.crops.activeSprites).toBe(0);
      expect(t.crops.pool.created).toBeLessThanOrEqual(2);
      expect(t.layer.children.length).toBe(0);
    }
  });

  it('syncAll renders every planted crop and clear releases them all', () => {
    const t = setup();
    t.plant(0, 0, crop('carrot', 1));
    t.plant(3, 3, crop('potato', 2));
    t.crops.syncAll();
    expect(t.crops.activeSprites).toBe(2);
    t.crops.clear();
    expect(t.crops.activeSprites).toBe(0);
  });

  it('shows the dry warning only when enabled and the crop is about to wither', () => {
    const kit = createLayerKit({ renderConfig: { showDryWarning: true } });
    const layer = new Container();
    const crops = new CropRenderer(layer, kit.ctx);
    const plot = kit.farm.grid.get(0, 0)!;
    const def = kit.farm.registry.get('carrot')!;
    plot.state = 'planted';
    plot.crop = { ...crop('carrot', 1), consecutiveDryDays: def.maxWitherDays - 1 };
    crops.reconcile(0, 0);
    expect(layer.children[0].children.length).toBe(1);
    plot.crop = { ...crop('carrot', 1), consecutiveDryDays: 0 };
    crops.reconcile(0, 0);
    expect(layer.children[0].children.length).toBe(0);
  });

  it('bends living field crops in a strong wind and straightens them afterwards', () => {
    const kit = createLayerKit({ animations: true });
    const layer = kit.layer();
    const crops = new CropRenderer(layer, kit.ctx);
    [0, 1].forEach((x) => plantAt(kit.farm, x, 0, 'carrot'));
    kit.farm.grid.get(1, 0)!.crop!.withered = true;
    crops.syncAll();
    const rotations = () => layer.children.map((child) => child.rotation);
    crops.updateIdle(1000, { strength: 1, wind: kit.ctx.config.weather.wind.stormy! });
    expect(rotations()[0]).not.toBe(0);
    expect(rotations()[1]).toBe(0);
    crops.updateIdle(1100);
    expect(rotations()[0]).toBeCloseTo(0);
  });
});
