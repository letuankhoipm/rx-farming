import { SoilRenderer } from '@render/layers/soil-renderer';
import { createLayerKit } from '@render/tests/kits/layers-test-kit';

describe('SoilRenderer', () => {
  function setup(animations = false) {
    const kit = createLayerKit({ width: 5, height: 5, animations });
    const layer = kit.layer();
    const soil = new SoilRenderer(layer, kit.ctx);
    const till = (x: number, y: number) => (kit.farm.grid.get(x, y)!.state = 'tilled');
    return { ...kit, layer, soil, till };
  }

  it('tilling updates only the tile and its in-bounds neighbours', () => {
    const t = setup();
    const spy = spyOn(t.soil, 'reconcile').and.callThrough();
    t.till(2, 2);
    t.soil.reconcileWithNeighbours(2, 2, 'till');
    expect(spy.calls.allArgs().map(([x, y]) => `${x},${y}`).sort()).toEqual(['1,2', '2,1', '2,2', '2,3', '3,2']);

    spy.calls.reset();
    t.soil.reconcileWithNeighbours(0, 0);
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('only tilled tiles get a soil sprite', () => {
    const t = setup();
    t.till(1, 1);
    t.soil.reconcileWithNeighbours(1, 1, 'till');
    expect(t.soil.activeSoilSprites).toBe(1);
    expect(t.layer.children.length).toBe(1);
  });

  it('edge case 2: tilling between two tilled tiles recomputes all three masks', () => {
    const t = setup();
    spyOn(t.textures, 'get').and.callThrough();
    t.till(0, 0);
    t.till(2, 0);
    t.soil.syncAll();
    (t.textures.get as jasmine.Spy).calls.reset();
    t.till(1, 0);
    t.soil.reconcileWithNeighbours(1, 0, 'till');
    const keys = (t.textures.get as jasmine.Spy).calls.allArgs().map(([k]) => k);
    expect(keys).toContain('soil_tilled_10');
    expect(keys).toContain('soil_tilled_2');
    expect(keys).toContain('soil_tilled_8');
  });

  it('edge case 3: reverting a tile to untilled releases its sprite and recomputes neighbours', () => {
    const t = setup();
    t.till(1, 1);
    t.till(2, 1);
    t.soil.syncAll();
    expect(t.soil.activeSoilSprites).toBe(2);
    t.farm.grid.get(2, 1)!.state = 'untilled';
    t.soil.reconcileWithNeighbours(2, 1);
    expect(t.soil.activeSoilSprites).toBe(1);
  });

  it('a wet tile follows its bed when a neighbour is tilled', () => {
    const t = setup();
    t.till(1, 1);
    t.farm.grid.get(1, 1)!.watered = true;
    t.soil.syncAll();
    const get = spyOn(t.textures, 'get').and.callThrough();
    t.till(2, 1);
    t.soil.reconcileWithNeighbours(2, 1, 'till');
    expect(get).toHaveBeenCalledWith('soil_wet_2');
  });

  it('wet overlay toggles with plot.watered and fades out at day end', () => {
    const t = setup();
    t.till(1, 1);
    const plot = t.farm.grid.get(1, 1)!;
    plot.watered = true;
    t.soil.reconcileWithNeighbours(1, 1, 'water');
    expect(t.soil.activeWetSprites).toBe(1);
    plot.watered = false;
    t.soil.fadeOutWet();
    expect(t.soil.activeWetSprites).toBe(0);
  });

  it('animated wet fade-out keeps the overlay until the fade ends, then pools it', () => {
    const t = setup(true);
    t.till(1, 1);
    const plot = t.farm.grid.get(1, 1)!;
    plot.watered = true;
    t.soil.reconcileWithNeighbours(1, 1, 'water');
    t.tweens.update(1000);
    plot.watered = false;
    t.soil.fadeOutWet();
    expect(t.soil.activeWetSprites).toBe(1);
    t.tweens.update(1000);
    expect(t.soil.activeWetSprites).toBe(0);
  });

  it('re-watering during a fade-out restores the overlay', () => {
    const t = setup(true);
    t.till(1, 1);
    const plot = t.farm.grid.get(1, 1)!;
    plot.watered = true;
    t.soil.reconcile(1, 1, 'water');
    t.tweens.update(1000);
    plot.watered = false;
    t.soil.fadeOutWet();
    plot.watered = true;
    t.soil.reconcile(1, 1, 'water');
    t.tweens.update(1000);
    expect(t.soil.activeWetSprites).toBe(1);
  });

  it('clear and destroy release everything', () => {
    const t = setup();
    t.till(0, 0);
    t.soil.syncAll();
    t.soil.clear();
    expect(t.layer.children.length).toBe(0);
    t.soil.destroy();
  });

  it('the grass around every bed, dry or wet, changes with the season', () => {
    const t = setup();
    t.till(1, 1);
    t.till(3, 3);
    t.farm.grid.get(3, 3)!.watered = true;
    t.soil.syncAll();
    const get = spyOn(t.textures, 'get').and.callThrough();
    t.soil.setSeason('winter');
    const keys = get.calls.allArgs().map(([key]) => String(key));
    expect(keys.length).toBeGreaterThanOrEqual(3);
    expect(keys.every((key) => key.endsWith('_winter'))).toBeTrue();
    get.calls.reset();
    t.soil.setSeason('winter');
    expect(get).not.toHaveBeenCalled();
  });
});
