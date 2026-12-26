import { PlotBlockService } from '@farming/index';
import { createFixture } from '@farming/testing/farming-test-kit';
import { createFarmState } from '@render/core/farm-state';
import { FarmRenderer } from '@render/renderer/farm-renderer';

/** Pixi smoke specs; skipped when the browser cannot create a WebGL/Canvas renderer. */
describe('FarmRenderer', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    container.style.cssText = 'width:320px;height:240px;position:absolute;left:-9999px';
    document.body.appendChild(container);
  });

  afterEach(() => container.remove());

  async function start(farm = createFixture({ width: 6, height: 6 })) {
    const renderer = new FarmRenderer({ bus: farm.bus, manifestUrl: null, config: { animationsEnabled: false } });
    try {
      await renderer.init(container, createFarmState(farm.grid, farm.registry));
    } catch {
      renderer.destroy();
      pending('no WebGL/Canvas renderer available');
    }
    return { renderer, farm };
  }

  it('mounts a canvas and reacts to planting events', async () => {
    const { renderer, farm } = await start();
    expect(container.querySelector('canvas')).not.toBeNull();
    farm.inventory.add('carrot_seed', 1);
    expect(farm.planting.till(1, 1).ok).toBeTrue();
    expect(farm.planting.plant(1, 1, 'carrot_seed').ok).toBeTrue();
    expect(farm.watering.waterAll()).toBe(1);
    farm.growth.endDay();
    renderer.syncAll();
    renderer.destroy();
  });

  it('emits no view events while idle and supports hover API calls', async () => {
    const { renderer } = await start();
    const hover = jasmine.createSpy('hover');
    const off = renderer.on('tileHover', hover);
    renderer.setHoverTile(1, 1, 0x00ff00);
    renderer.clearHover();
    off();
    expect(hover).not.toHaveBeenCalled();
    renderer.camera.focusTile(2, 2);
    renderer.camera.setZoom(2);
    renderer.camera.reset();
    renderer.destroy();
  });

  it('the rain stands in for the watering drops, also when the weather is set before init', async () => {
    const farm = createFixture({ width: 6, height: 6 });
    const renderer = new FarmRenderer({ bus: farm.bus, manifestUrl: null });
    renderer.setWeather('rainy', true);
    try {
      await renderer.init(container, createFarmState(farm.grid, farm.registry));
    } catch {
      renderer.destroy();
      pending('no WebGL/Canvas renderer available');
    }
    const drops = spyOn((renderer as any)._effects, 'waterDrops');
    farm.bus.emit({ type: 'PlotWatered', x: 1, y: 1 });
    expect(drops).not.toHaveBeenCalled();
    renderer.setWeather('sunny');
    farm.bus.emit({ type: 'PlotWatered', x: 1, y: 1 });
    expect(drops).toHaveBeenCalledTimes(1);
    renderer.destroy();
  });

  it('destroy releases every bus subscription and removes the canvas', async () => {
    const farm = createFixture({ width: 4, height: 4 });
    const offs: jasmine.Spy[] = [];
    const originalOn = farm.bus.on.bind(farm.bus);
    spyOn(farm.bus, 'on').and.callFake(((name: never, handler: never) => {
      const off = jasmine.createSpy('off', originalOn(name, handler)).and.callThrough();
      offs.push(off);
      return off;
    }) as never);
    const { renderer } = await start(farm);
    expect(offs.length).toBe(15);
    renderer.destroy();
    offs.forEach((off) => expect(off).toHaveBeenCalledTimes(1));
    expect(container.querySelector('canvas')).toBeNull();
    renderer.destroy();
  });

  it('shows a season that was set before init, and paints the ground of a season only when it comes up', async () => {
    const farm = createFixture({ width: 6, height: 6 });
    const renderer = new FarmRenderer({ bus: farm.bus, manifestUrl: null, config: { animationsEnabled: false } });
    renderer.setSeason({ from: 'summer', to: 'autumn', t: 0 });
    try {
      await renderer.init(container, createFarmState(farm.grid, farm.registry));
    } catch {
      renderer.destroy();
      pending('no WebGL/Canvas renderer available');
    }
    const inner = renderer as any;
    expect(inner._ground.season).toBe('summer');
    expect(inner._light.shadow).toBe(renderer.config.season.looks.summer.shadow);
    const paint = spyOn(inner._factory, 'createSeason').and.callThrough();
    renderer.setSeason({ from: 'summer', to: 'autumn', t: 0.5 });
    renderer.setSeason({ from: 'autumn', to: 'winter', t: 0 });
    renderer.setSeason({ from: 'summer', to: 'autumn', t: 0 });
    expect(paint.calls.allArgs()).toEqual([['autumn']]);
    renderer.destroy();
  });

  it('shows and removes pests and nets as the events say', async () => {
    const { renderer, farm } = await start();
    const marks = (renderer as any)._marks;
    farm.inventory.add('carrot_seed', 1);
    farm.planting.till(1, 1);
    farm.planting.plant(1, 1, 'carrot_seed');
    const crop = farm.grid.get(1, 1)!.crop!;
    crop.pestDays = 0;
    farm.bus.emit({ type: 'PestsAppeared', x: 1, y: 1, cropId: crop.cropId });
    crop.covered = true;
    farm.bus.emit({ type: 'CropCovered', x: 1, y: 1, cropId: crop.cropId });
    expect(marks.counts).toEqual({ pests: 1, nets: 1 });
    farm.planting.removeCrop(1, 1);
    expect(marks.counts).toEqual({ pests: 0, nets: 0 });
    renderer.destroy();
  });

  it('can be destroyed before init finishes', async () => {
    const farm = createFixture({ width: 4, height: 4 });
    const renderer = new FarmRenderer({ bus: farm.bus, manifestUrl: null });
    const init = renderer.init(container, createFarmState(farm.grid, farm.registry)).catch(() => undefined);
    renderer.destroy();
    await init;
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('draws locked land, opens on the playable area, and redraws the land and its new soil when a block opens or closes', async () => {
    const farm = createFixture({ width: 12, height: 8 });
    const blocks = new PlotBlockService({
      config: { worldCols: 12, worldRows: 8, playableCols: 8, playableRows: 4, blockSize: 4, playableOrigin: { x: 2, y: 2 }, starterBlocks: [{ col: 0, row: 0 }] },
      bus: farm.bus,
      grid: farm.grid,
    });
    const renderer = new FarmRenderer({ bus: farm.bus, manifestUrl: null, config: { animationsEnabled: false } });
    renderer.setGridVisible(true);
    renderer.setPerfVisible(true);
    try {
      await renderer.init(container, createFarmState(farm.grid, farm.registry, undefined, blocks));
    } catch {
      renderer.destroy();
      pending('no WebGL/Canvas renderer available');
      return;
    }
    renderer.nudgeTile(6, 2);
    renderer.nudgeTile(0, 0);
    const sync = spyOn(renderer, 'syncAll').and.callThrough();
    expect(blocks.unlockPlotBlock('block-1-0').ok).toBeTrue();
    expect(farm.grid.get(6, 2)!.state).toBe('tilled');
    expect(blocks.lockPlotBlock('block-1-0').ok).toBeTrue();
    expect(sync).toHaveBeenCalledTimes(2);
    renderer.setPerfVisible(false);
    renderer.setGridVisible(false);
    renderer.camera.panBy(40, 0);
    renderer.destroy();
  });

  it('edge case 11: setState rebuilds layers for a new grid size', async () => {
    const { renderer } = await start();
    const bigger = createFixture({ width: 8, height: 5 });
    renderer.setState(createFarmState(bigger.grid, bigger.registry));
    renderer.destroy();
  });

  it('writes the labels, also when they are set before init, and replaces them', async () => {
    const farm = createFixture({ width: 6, height: 6 });
    const renderer = new FarmRenderer({ bus: farm.bus, manifestUrl: null });
    renderer.setLabels([{ x: 1, y: 1, text: 'Carrot' }]);
    try {
      await renderer.init(container, createFarmState(farm.grid, farm.registry));
    } catch {
      renderer.destroy();
      pending('no WebGL/Canvas renderer available');
    }
    const texts = () => (renderer as any)._labelLayer.children.map((label: any) => label.text);
    expect(texts()).toEqual(['Carrot']);
    renderer.setLabels([{ x: 1, y: 1, text: 'Rice' }, { x: 2, y: 2, text: 'Apple' }]);
    expect(texts()).toEqual(['Rice', 'Apple']);
    renderer.destroy();
  });

  it('exposes the gallery toggle without throwing', async () => {
    const { renderer } = await start();
    renderer.showGallery(true);
    renderer.showGallery(false);
    renderer.destroy();
  });

  it('a storm floods the soil, also when it is set before init, and passes lightning on as a view event', async () => {
    const farm = createFixture({ width: 6, height: 6 });
    farm.planting.till(1, 1);
    const renderer = new FarmRenderer({ bus: farm.bus, manifestUrl: null });
    renderer.setWeather('stormy', true);
    const strike = jasmine.createSpy('lightning');
    renderer.on('lightning', strike);
    try {
      await renderer.init(container, createFarmState(farm.grid, farm.registry));
    } catch {
      renderer.destroy();
      pending('no WebGL/Canvas renderer available');
    }
    const { _flood, _tick } = renderer as any;
    expect(_flood.activePools).toBe(1);
    for (let i = 0; i < 150; i++) _tick({ deltaMS: 100 });
    expect(strike).toHaveBeenCalledWith({ power: jasmine.any(Number), thunderDelayMs: jasmine.any(Number) });
    renderer.setWeather('sunny');
    for (let i = 0; i < 100; i++) _tick({ deltaMS: 100 });
    expect(_flood.activePools).toBe(0);
    renderer.destroy();
  });

  it('a storm that starts while the farm is open floods the soil only after it has rained hard for a while', async () => {
    const farm = createFixture({ width: 6, height: 6 });
    farm.planting.till(1, 1);
    const renderer = new FarmRenderer({ bus: farm.bus, manifestUrl: null });
    try {
      await renderer.init(container, createFarmState(farm.grid, farm.registry));
    } catch {
      renderer.destroy();
      pending('no WebGL/Canvas renderer available');
    }
    const { _flood, _tick, _tweens } = renderer as any;
    _tweens.enabled = true;
    const { floodDelayMs } = renderer.config.weather;
    renderer.setWeather('stormy', true);
    const wait = (ms: number) => {
      for (let i = 0; i < ms / 100; i++) _tick({ deltaMS: 100 });
    };
    wait(floodDelayMs - 500);
    expect(_flood.activePools).withContext('still only raining').toBe(0);
    renderer.setWeather('stormy', true);
    wait(1000);
    expect(_flood.activePools).withContext('the storm went on: no new wait').toBe(1);
    renderer.setWeather('rainy', true);
    renderer.setWeather('stormy', true);
    renderer.setWeather('cloudy');
    wait(floodDelayMs + renderer.config.flood.stormFillMs + 500);
    expect(_flood.activePools).withContext('drained, and a storm that ended early never floods').toBe(0);
    renderer.destroy();
  });
});
