import { ChangeDetectionStrategy, Component, forwardRef, NgZone } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { FarmCanvasComponent } from '@components/farm-canvas/farm-canvas.component';
import { GAME_STATE_PROVIDERS } from '@state/index';
import { provideOpenField } from '@state/testing/game-mode.testing';
import { GardenComponent } from './garden.component';

type HoverHandler = (tile: { x: number; y: number } | null) => void;

/** Stands in for the canvas, so that the calls to the renderer can be read. */
@Component({
  selector: 'app-farm-canvas',
  template: '',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  providers: [{ provide: FarmCanvasComponent, useExisting: forwardRef(() => StubCanvasComponent) }],
})
class StubCanvasComponent {
  public readonly renderer = jasmine.createSpyObj('renderer', ['on', 'setLabels', 'setHoverTile', 'clearHover', 'setSelectMode', 'setSweepMode', 'setWeather', 'setSeason', 'syncAll', 'setPaused', 'setTargetWidth', 'nudgeTile', 'setGridVisible', 'setPerfVisible', 'setNight', 'setHouseActors', 'setHousePreview']);
}

describe('GardenComponent', () => {
  let component: GardenComponent;
  let fixture: ComponentFixture<GardenComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ GardenComponent ],
      // Farming on an open field: every tile can be used, as before the land had blocks.
      providers: [...GAME_STATE_PROVIDERS, provideOpenField()]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(GardenComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens the world map, of which the garden is the farming land', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    component.openWorldMap();
    expect(navigate).toHaveBeenCalledWith('/game/demo-farm/map');
  });

  it('opens the seed picker with the seeds in the warehouse, and closes it when one is chosen', () => {
    component.ui.openDialog('seeds');
    const seeds = component.warehouse.seeds();
    expect(seeds.length).toBe(component.farm.registry.all().length);

    component.ui.selectSeed(seeds[0]);
    expect(component.ui.view().dialog).toBeNull();
    expect(component.ui.view().selectedSeed).toBe(seeds[0]);
  });

  it('the H key flips the plant-mature switch, and ignores modifiers, a held key and typing', () => {
    const press = (init: KeyboardEventInit = {}, target?: HTMLElement) => {
      const event = new KeyboardEvent('keydown', { code: 'KeyH', ...init });
      if (target) Object.defineProperty(event, 'target', { value: target });
      component.onKeydown(event);
    };
    press();
    expect(component.ui.view().devPlantMature).toBeTrue();
    press({ ctrlKey: true });
    press({ metaKey: true });
    press({ repeat: true });
    press({}, document.createElement('input'));
    expect(component.ui.view().devPlantMature).toBeTrue();
    press();
    expect(component.ui.view().devPlantMature).toBeFalse();
  });

  it('starts with an empty field, no tool in hand and the plant-mature switch off', () => {
    expect([...component.farm.grid.plots()].some((plot) => plot.crop)).toBeFalse();
    expect(component.ui.view().devPlantMature).toBeFalse();
    expect(component.ui.view().isCursor).toBeFalse();
    expect(component.ui.view().selectedSeed).toBeNull();
  });

  it('adds what each harvest gives to the warehouse', () => {
    const { grid, inventory } = component.farm;
    const click = (x: number) => component.onTileClick({ x, y: 0, button: 0 } as any);
    component.ui.setDevPlantMature(true);
    click(0);
    click(1);
    const itemId = component.farm.registry.get(grid.get(0, 0)!.crop!.cropId)!.harvestItemId;
    expect(component.warehouse.items()).toEqual([]);

    click(0);
    const first = component.warehouse.gain()!.entries[0].quantity;
    expect(first).toBeGreaterThan(0);
    expect(component.warehouse.items()).toEqual([jasmine.objectContaining({ itemId, count: first })]);

    click(1);
    expect(component.warehouse.gain()!.id).toBe(2);
    expect(component.warehouse.count()).toBe(first + component.warehouse.gain()!.entries[0].quantity);
    expect(inventory.count(itemId)).toBe(component.warehouse.count());
  });

  it('harvests every ripe crop with one press and sums the gain, then finds nothing ripe', () => {
    // Without the crop samples, so that only one kind is ripe.
    for (const plot of component.farm.grid.plots()) Object.assign(plot, { state: 'untilled', crop: null });
    component.ui.setDevPlantMature(true);
    component.onTileSelect({ x0: 0, y0: 0, x1: 3, y1: 2 });

    component.onHarvestAll();

    const { entries } = component.warehouse.gain()!;
    expect(entries.length).toBe(1);
    expect(entries[0].quantity).toBeGreaterThanOrEqual(12);
    expect(component.warehouse.count()).toBe(entries[0].quantity);

    component.onHarvestAll();
    expect(component.warehouse.gain()!.entries).toEqual([]);
    expect(component.warehouse.count()).toBe(entries[0].quantity);
  });

  describe('remove tool', () => {
    const click = (x: number, y = 0) => component.onTileClick({ x, y, button: 0 } as any);
    const cropAt = (x: number) => component.farm.grid.get(x, 0)!.crop;

    beforeEach(() => {
      component.ui.setDevPlantMature(true);
      click(0);
      component.ui.setRemoving(true);
    });

    it('removes a withered plant at once', () => {
      cropAt(0)!.withered = true;
      click(0);
      expect(component.ui.view().pendingRemoval).toBeNull();
      expect(cropAt(0)).toBeNull();
    });

    it('asks before removing a ripe plant and gives no harvest', () => {
      click(0);
      expect(component.ui.view().pendingRemoval!.ripe).toBeTrue();
      expect(cropAt(0)).not.toBeNull();
      component.onConfirmRemoval();
      expect(component.ui.view().pendingRemoval).toBeNull();
      expect(cropAt(0)).toBeNull();
      expect(component.warehouse.count()).toBe(0);
    });

    it('asks before removing a growing plant', () => {
      cropAt(0)!.stageIndex = 0;
      click(0);
      expect(component.ui.view().pendingRemoval!.ripe).toBeFalse();
      expect(cropAt(0)).not.toBeNull();
    });

    it('does not remove another plant that took the place of the one asked about', () => {
      click(0);
      const plot = component.farm.grid.get(0, 0)!;
      plot.crop = { ...plot.crop! };
      component.onConfirmRemoval();
      expect(cropAt(0)).not.toBeNull();
    });

    it('does nothing on an empty plot and ignores dragging', () => {
      click(1);
      component.onTileSelect({ x0: 1, y0: 0, x1: 2, y1: 0 });
      expect(component.farm.grid.get(1, 0)!.state).toBe('tilled');
      expect(component.farm.grid.get(1, 0)!.crop).toBeNull();
      expect(component.ui.view().pendingRemoval).toBeNull();
    });
  });

  describe('cursor', () => {
    const click = (x: number) => component.onTileClick({ x, y: 0, button: 0 } as any);

    it('changes nothing on a click, not even a ripe plant', () => {
      component.ui.setDevPlantMature(true);
      click(0);
      component.ui.selectCursor();
      click(0);
      click(1);
      expect(component.farm.grid.get(0, 0)!.crop).not.toBeNull();
      expect(component.farm.grid.get(1, 0)!.crop).toBeNull();
      expect(component.warehouse.count()).toBe(0);
    });
  });

  it('never waters on a click', () => {
    component.ui.setDevPlantMature(true);
    component.onTileClick({ x: 0, y: 0, button: 0 } as any);
    const plot = component.farm.grid.get(0, 0)!;
    plot.crop!.stageIndex = 0;
    component.onTileClick({ x: 0, y: 0, button: 0 } as any);
    expect(plot.watered).toBeFalse();
  });

  describe('dev: plant mature', () => {
    const lastStage = (cropId: string) => component.farm.registry.get(cropId)!.stages.length - 1;

    it('plants the chosen seed fully grown on an untilled plot', () => {
      component.ui.openDialog('seeds');
      const seed = component.warehouse.seeds().find((s) => component.farm.registry.get(s.cropId)?.visual?.kind === 'tree')!;
      component.ui.selectSeed(seed);
      component.ui.setDevPlantMature(true);

      component.onTileClick({ x: 0, y: 0, button: 0 } as any);

      const plot = component.farm.grid.get(0, 0)!;
      expect(plot.crop?.cropId).toBe(seed.cropId);
      expect(plot.crop?.stageIndex).toBe(lastStage(seed.cropId));
    });

    it('falls back to the first tree when no seed is chosen', () => {
      component.ui.setDevPlantMature(true);

      component.onTileClick({ x: 1, y: 0, button: 0 } as any);

      const crop = component.farm.grid.get(1, 0)!.crop!;
      expect(component.farm.registry.get(crop.cropId)!.visual?.kind).toBe('tree');
      expect(crop.stageIndex).toBe(lastStage(crop.cropId));
    });

    it('plants every free plot inside a dragged rectangle, and skips planted ones', () => {
      const { grid } = component.farm;
      component.ui.setDevPlantMature(true);
      component.onTileClick({ x: 1, y: 1, button: 0 } as any);
      const first = grid.get(1, 1)!.crop;

      component.onTileSelect({ x0: 0, y0: 0, x1: 2, y1: 1 });

      for (let y = 0; y <= 1; y++) {
        for (let x = 0; x <= 2; x++) {
          const crop = grid.get(x, y)!.crop!;
          expect(crop).toBeTruthy();
          expect(crop.stageIndex).toBe(component.farm.registry.get(crop.cropId)!.stages.length - 1);
        }
      }
      expect(grid.get(1, 1)!.crop).toBe(first);
      expect(grid.get(3, 0)!.crop).toBeFalsy();
      expect(grid.get(0, 2)!.crop).toBeFalsy();
    });

    it('ignores a dragged rectangle while the switch is off', () => {
      const planted = () => [...component.farm.grid.plots()].filter((plot) => plot.crop).length;
      const before = planted();
      component.ui.setDevPlantMature(false);
      component.onTileSelect({ x0: 0, y0: 0, x1: 3, y1: 2 });

      expect(planted()).toBe(before);
    });

    it('does nothing special while the switch is off, and leaves planted plots to the normal click', () => {
      component.ui.openDialog('seeds');
      component.ui.selectSeed(component.warehouse.seeds().find((s) => component.farm.registry.get(s.cropId)?.visual?.kind === 'tree')!);
      component.ui.setDevPlantMature(false);
      component.onTileClick({ x: 2, y: 0, button: 0 } as any);
      // The soil is ready, so the click sows an ordinary seed: the plant starts at its first stage.
      expect(component.farm.grid.get(2, 0)!.crop!.stageIndex).toBe(0);

      component.ui.setDevPlantMature(true);
      component.onTileClick({ x: 3, y: 0, button: 0 } as any);
      const planted = component.farm.grid.get(3, 0)!.crop!;
      const day = planted.daysInStage;
      component.onTileClick({ x: 3, y: 0, button: 0 } as any);

      expect(component.farm.grid.get(3, 0)!.crop).toBeTruthy();
      expect(component.farm.grid.get(3, 0)!.crop!.stageIndex).toBeGreaterThanOrEqual(planted.stageIndex);
      expect(component.farm.grid.get(3, 0)!.crop!.daysInStage).toBe(day);
    });
  });

  it('plants the chosen seed on a tilled plot', () => {
    component.ui.setDevPlantMature(false);
    const { grid, inventory } = component.farm;
    component.ui.openDialog('seeds');
    const seed = component.warehouse.seeds()[1];
    component.ui.selectSeed(seed);
    const before = inventory.count(seed.seedItemId);

    component.onTileClick({ x: 0, y: 0, button: 0 } as any);

    expect(grid.get(0, 0)?.crop?.cropId).toBe(seed.cropId);
    expect(inventory.count(seed.seedItemId)).toBe(before - 1);
  });

  describe('seed bag (drag to sow)', () => {
    const inSeason = () => component.warehouse.seeds().find((s) => component.farm.registry.get(s.cropId)!.seasons.includes(component.farm.calendar.currentSeason))!;
    const choose = () => {
      const seed = inSeason();
      component.ui.openDialog('seeds');
      component.ui.selectSeed(seed);
      return seed;
    };
    const sweep = (...xs: number[]) => component.onTileSweep({ tiles: xs.map((x) => ({ x, y: 0 })) });
    const cropAt = (x: number) => component.farm.grid.get(x, 0)!.crop;

    it('puts the seed bag in hand when a seed is chosen, and no other tool', () => {
      expect(component.ui.view().sweepCursor).toBeNull();
      choose();
      expect(component.ui.view().sweepCursor).toBe('seed');
      component.ui.selectHarvest();
      expect(component.ui.view().sweepCursor).toBeNull();
    });

    it('sows the chosen seed on every free plot of soil the drag reached, one seed each', () => {
      const seed = choose();
      const before = component.farm.inventory.count(seed.seedItemId);

      sweep(0, 1, 2);

      expect([0, 1, 2].map((x) => cropAt(x)?.cropId)).toEqual([seed.cropId, seed.cropId, seed.cropId]);
      expect(component.farm.inventory.count(seed.seedItemId)).toBe(before - 3);
      expect(component.farm.grid.get(3, 0)!.crop).toBeNull();
    });

    it('leaves a plant already there alone, and picks its pests off as a click would', () => {
      const seed = choose();
      sweep(0);
      const crop = cropAt(0)!;
      crop.pestDays = 1;
      const before = component.farm.inventory.count(seed.seedItemId);

      sweep(0);

      expect(cropAt(0)).toBe(crop);
      expect(crop.pestDays).toBeUndefined();
      expect(component.farm.inventory.count(seed.seedItemId)).toBe(before);
    });

    it('tills a plot of grass inside an open block before sowing it', () => {
      const seed = choose();
      component.farm.grid.get(4, 0)!.state = 'untilled';

      sweep(4);

      expect(cropAt(4)?.cropId).toBe(seed.cropId);
    });

    it('stops when the seeds run out and says so once, when the drag ends', () => {
      const seed = choose();
      const { inventory } = component.farm;
      inventory.remove(seed.seedItemId, inventory.count(seed.seedItemId) - 2);

      sweep(0, 1, 2, 3);
      sweep(4);
      expect(component.ui.view().notice).toBeNull();
      component.onSweepEnd();

      expect([0, 1, 2, 3, 4].map((x) => !!cropAt(x))).toEqual([true, true, false, false, false]);
      expect(component.ui.view().notice).toBe(component.i18n.t('sow.noSeeds'));
    });

    it('stops at the first reason that holds for every plot: energy, season or level', () => {
      choose();
      const keys = { INSUFFICIENT_ENERGY: 'sow.noEnergy', WRONG_SEASON: 'sow.wrongSeason', LEVEL_TOO_LOW: 'sow.levelTooLow' } as const;
      const plant = spyOn(component.farm.planting, 'plant');
      for (const reason of Object.keys(keys) as (keyof typeof keys)[]) {
        plant.calls.reset();
        plant.and.returnValue({ ok: false, reason });

        sweep(0, 1);
        component.onSweepEnd();

        expect(plant).toHaveBeenCalledTimes(1);
        expect(component.ui.view().notice).toBe(component.i18n.t(keys[reason]));
      }
    });

    it('goes on past a plot it cannot sow for a reason of that plot only', () => {
      choose();
      const plant = spyOn(component.farm.planting, 'plant').and.returnValue({ ok: false, reason: 'TILE_OCCUPIED' });

      sweep(0, 1);
      component.onSweepEnd();

      expect(plant).toHaveBeenCalledTimes(2);
      expect(component.ui.view().notice).toBeNull();
    });

    it('stops when it has no energy to till a plot of grass', () => {
      choose();
      component.farm.grid.get(0, 0)!.state = 'untilled';
      spyOn(component.farm.planting, 'till').and.returnValue({ ok: false, reason: 'INSUFFICIENT_ENERGY' });

      sweep(0, 1);
      component.onSweepEnd();

      expect(cropAt(1)).toBeNull();
      expect(component.ui.view().notice).toBe(component.i18n.t('sow.noEnergy'));
    });

    it('a new drag starts sowing again after one that stopped', () => {
      const seed = choose();
      const plant = spyOn(component.farm.planting, 'plant').and.returnValue({ ok: false, reason: 'INSUFFICIENT_ENERGY' });
      sweep(0);
      component.onSweepEnd();
      plant.and.callThrough();

      sweep(1);

      expect(cropAt(1)?.cropId).toBe(seed.cropId);
    });

    it('sows nothing with dev planting on, which drags a rectangle instead', () => {
      choose();
      component.ui.setDevPlantMature(true);
      sweep(0);
      expect(cropAt(0)).toBeNull();
    });
  });
});

describe('GardenComponent with a canvas', () => {
  let fixture: ComponentFixture<GardenComponent>;
  let component: GardenComponent;
  let renderer: StubCanvasComponent['renderer'];

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [GardenComponent, StubCanvasComponent], providers: [...GAME_STATE_PROVIDERS, provideOpenField()] }).compileComponents();
    fixture = TestBed.createComponent(GardenComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    fixture.detectChanges();
    renderer = fixture.debugElement.query((el) => el.name === 'app-farm-canvas').componentInstance.renderer;
  });

  /** Plants one crop on a plot (the field starts empty) and returns the plot. */
  const plantOne = (x: number, y: number) => {
    const { farm } = component;
    const seed = farm.registry.all().find((crop) => crop.seasons.includes(farm.calendar.currentSeason))!.seedItemId;
    expect(farm.grid.get(x, y)!.state).toBe('tilled');
    expect(farm.planting.plant(x, y, seed).ok).toBeTrue();
    return farm.grid.get(x, y)!;
  };

  it('tells the session when the canvas has loaded or failed to', () => {
    const canvas = fixture.debugElement.query((el) => el.name === 'app-farm-canvas');
    expect(component.session.loaded()).toBeFalse();
    canvas.triggerEventHandler('ready');
    expect(component.session.loaded()).toBeTrue();
    canvas.triggerEventHandler('failed');
    expect(component.session.loadFailed()).toBeTrue();
  });

  it('highlights the hovered plot in the colour of the tool, without change detection', () => {
    const hover: HoverHandler = renderer.on.calls.argsFor(0)[1];
    const zone = TestBed.inject(NgZone);
    let passes = 0;
    const sub = zone.onMicrotaskEmpty.subscribe(() => passes++);

    zone.runOutsideAngular(() => hover({ x: 1, y: 2 }));
    expect(renderer.setHoverTile).toHaveBeenCalledWith(1, 2, undefined);
    component.ui.setRemoving(true);
    const planted = plantOne(3, 3);
    zone.runOutsideAngular(() => hover({ x: planted.x, y: planted.y }));
    expect(renderer.setHoverTile).toHaveBeenCalledWith(planted.x, planted.y, jasmine.any(Number));
    zone.runOutsideAngular(() => hover(null));
    expect(renderer.clearHover).toHaveBeenCalledTimes(1);

    expect(passes).toBe(0);
    sub.unsubscribe();
  });

  it('harvest tool: lights up only a ripe crop under the pointer, and only with the single tool', () => {
    for (const plot of component.farm.grid.plots()) Object.assign(plot, { state: 'untilled', crop: null });
    component.ui.setDevPlantMature(true);
    component.onTileSelect({ x0: 0, y0: 0, x1: 1, y1: 0 });
    component.ui.setDevPlantMature(false);
    component.farm.grid.get(1, 0)!.crop!.stageIndex = 0;
    component.ui.selectHarvest();
    const hover: HoverHandler = renderer.on.calls.argsFor(0)[1];

    hover({ x: 0, y: 0 });
    expect(renderer.setHoverTile).toHaveBeenCalledOnceWith(0, 0, jasmine.any(Number));
    renderer.setHoverTile.calls.reset();
    renderer.clearHover.calls.reset();

    hover({ x: 1, y: 0 });
    hover({ x: 5, y: 0 });
    hover(null);
    expect(renderer.setHoverTile).not.toHaveBeenCalled();
    expect(renderer.clearHover).toHaveBeenCalledTimes(3);

    component.ui.setHarvestTool('area');
    hover({ x: 0, y: 0 });
    expect(renderer.setHoverTile).not.toHaveBeenCalled();
  });

  it('remove tool: reddens only a removable plant under the pointer, and only with the single tool', () => {
    const planted = plantOne(3, 3);
    const empty = component.farm.grid.get(0, 0)!;
    component.ui.setRemoving(true);
    const hover: HoverHandler = renderer.on.calls.argsFor(0)[1];

    hover({ x: planted.x, y: planted.y });
    expect(renderer.setHoverTile).toHaveBeenCalledOnceWith(planted.x, planted.y, jasmine.any(Number));
    renderer.setHoverTile.calls.reset();

    hover({ x: empty.x, y: empty.y });
    component.ui.setRemoveTool('area');
    hover({ x: planted.x, y: planted.y });
    expect(renderer.setHoverTile).not.toHaveBeenCalled();
  });

  it('turns the sweep mode on for the shovel as well as the sickle', () => {
    component.ui.setRemoving(true);
    component.ui.setRemoveTool('area');
    fixture.detectChanges();
    expect(renderer.setSweepMode).toHaveBeenCalledWith(true);
    expect(component.ui.view().sweepCursor).toBe('shovel');
  });

  it('turns the sweep mode on with the seed bag, so a drag sows instead of moving the view', () => {
    component.ui.selectSeed(component.warehouse.seeds()[0]);
    fixture.detectChanges();
    expect(renderer.setSweepMode.calls.mostRecent().args).toEqual([true]);
    expect((fixture.nativeElement as HTMLElement).querySelector('app-farm-canvas')).toBeTruthy();
  });

  it('turns the sweep mode of the renderer on only with the sickle in hand', () => {
    expect(renderer.setSweepMode).toHaveBeenCalledWith(false);
    component.ui.selectHarvest();
    fixture.detectChanges();
    expect(renderer.setSweepMode).toHaveBeenCalledTimes(1);
    component.ui.setHarvestTool('area');
    fixture.detectChanges();
    expect(renderer.setSweepMode).toHaveBeenCalledWith(true);
    component.ui.selectCursor();
    fixture.detectChanges();
    expect(renderer.setSweepMode.calls.mostRecent().args).toEqual([false]);
  });

  it('passes the weather on to the renderer, only when it changes', () => {
    (component.farm.environment as any)._weather = 'sunny';
    component.environment.refresh();
    fixture.detectChanges();
    renderer.setWeather.calls.reset();

    component.environment.refresh();
    fixture.detectChanges();
    expect(renderer.setWeather).not.toHaveBeenCalled();

    component.session.startStorm();
    fixture.detectChanges();
    expect(renderer.setWeather).toHaveBeenCalledOnceWith('stormy', component.environment.isRaining());
  });

  it('selects plots by dragging only while dev planting is on and the remove tool is off', () => {
    expect(renderer.setSelectMode).toHaveBeenCalledWith(false);
    component.ui.setDevPlantMature(true);
    fixture.detectChanges();
    expect(renderer.setSelectMode.calls.mostRecent().args).toEqual([true]);
    component.ui.setRemoving(true);
    fixture.detectChanges();
    expect(renderer.setSelectMode.calls.mostRecent().args).toEqual([false]);
  });

  describe('harvest tool', () => {
    const click = (x: number, y = 0) => component.onTileClick({ x, y, button: 0 } as any);
    const cropAt = (x: number) => component.farm.grid.get(x, 0)!.crop;

    beforeEach(() => {
      // Two ripe crops side by side, one growing, and an empty plot.
      for (const plot of component.farm.grid.plots()) Object.assign(plot, { state: 'untilled', crop: null });
      component.ui.setDevPlantMature(true);
      component.onTileSelect({ x0: 0, y0: 0, x1: 2, y1: 0 });
      component.ui.setDevPlantMature(false);
      cropAt(2)!.stageIndex = 0;
      component.ui.selectHarvest();
    });

    it('single: harvests the ripe crop that was clicked and only that one', () => {
      const before = cropAt(1)!.harvestsDone;
      click(0);
      expect(component.warehouse.count()).toBeGreaterThan(0);
      expect(component.warehouse.gain()!.id).toBe(1);
      expect(cropAt(1)!.harvestsDone).toBe(before);
    });

    it('single: does nothing on an unripe crop or an empty plot, and plants nothing', () => {
      click(2);
      click(5);
      expect(component.warehouse.count()).toBe(0);
      expect(component.farm.grid.get(5, 0)!.state).toBe('untilled');
      expect(cropAt(2)).not.toBeNull();
    });

    it('single: does not clear a withered crop', () => {
      cropAt(0)!.withered = true;
      click(0);
      expect(cropAt(0)).not.toBeNull();
    });

    it('area: a click does nothing, the sweep cuts every ripe crop it reached', () => {
      component.ui.setHarvestTool('area');
      click(0);
      expect(component.warehouse.count()).toBe(0);

      component.onTileSweep({ tiles: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 5, y: 0 }] });
      expect(component.warehouse.count()).toBeGreaterThan(0);
      expect(cropAt(0)!.harvestsDone).toBe(1);
      expect(cropAt(1)!.harvestsDone).toBe(1);
      expect(cropAt(2)!.stageIndex).toBe(0);
      expect(component.farm.grid.get(5, 0)!.state).toBe('untilled');
    });

    it('area: shows one note for the whole drag, when it ends', () => {
      component.ui.setHarvestTool('area');
      component.onTileSweep({ tiles: [{ x: 0, y: 0 }] });
      component.onTileSweep({ tiles: [{ x: 1, y: 0 }] });
      expect(component.warehouse.gain()).toBeNull();

      component.onSweepEnd();
      expect(component.warehouse.gain()!.id).toBe(1);
      expect(component.warehouse.gain()!.entries.length).toBe(1);
      expect(component.warehouse.count()).toBe(component.warehouse.gain()!.entries[0].quantity);

      component.onSweepEnd();
      expect(component.warehouse.gain()!.id).toBe(1);
    });

    it('area: ignores a sweep that arrives when the sickle is not in hand', () => {
      component.onTileSweep({ tiles: [{ x: 0, y: 0 }] });
      component.ui.setHarvestTool('area');
      component.ui.selectCursor();
      component.onTileSweep({ tiles: [{ x: 0, y: 0 }] });
      component.onSweepEnd();
      expect(component.warehouse.count()).toBe(0);
    });

    it('all: harvests every ripe crop at once and leaves the sub-tool as it was', () => {
      component.ui.setHarvestTool('area');
      component.onHarvestAll();
      expect(cropAt(0)!.harvestsDone).toBe(1);
      expect(cropAt(1)!.harvestsDone).toBe(1);
      expect(component.ui.view().harvestTool).toBe('area');
      expect(component.ui.view().isHarvesting).toBeTrue();
    });
  });

  describe('remove tool sub-tools', () => {
    const click = (x: number, y = 0, button = 0) => component.onTileClick({ x, y, button } as any);
    const cropAt = (x: number) => component.farm.grid.get(x, 0)!.crop;

    beforeEach(() => {
      // Three growing crops in a row and nothing else.
      for (const plot of component.farm.grid.plots()) Object.assign(plot, { state: 'untilled', crop: null });
      component.ui.setDevPlantMature(true);
      component.onTileSelect({ x0: 0, y0: 0, x1: 2, y1: 0 });
      component.ui.setDevPlantMature(false);
      cropAt(0)!.withered = true;
      component.ui.setRemoving(true);
    });

    it('single: removes exactly the withered plant that was clicked, at once', () => {
      click(0);
      expect(cropAt(0)).toBeNull();
      expect(cropAt(1)).not.toBeNull();
    });

    it('single: asks before removing a living plant', () => {
      click(1);
      expect(component.ui.view().pendingRemoval).not.toBeNull();
      expect(cropAt(1)).not.toBeNull();
    });

    it('single: tells the player when there is nothing on the plot, and changes nothing', () => {
      click(5);
      expect(component.ui.view().notice).toBe('Nothing to remove here.');
      expect(component.ui.view().pendingRemoval).toBeNull();
      expect(component.farm.grid.get(5, 0)!.state).toBe('untilled');
    });

    it('area: a click does nothing, the sweep removes withered plants at once and only once', () => {
      component.ui.setRemoveTool('area');
      click(1);
      expect(cropAt(1)).not.toBeNull();

      component.onTileSweep({ tiles: [{ x: 0, y: 0 }, { x: 4, y: 0 }] });
      expect(cropAt(0)).toBeNull();
      expect(component.farm.grid.get(0, 0)!.state).toBe('tilled');
      expect(component.ui.view().pendingAreaRemoval).toBeNull();
    });

    it('area: keeps the living plants it passed over and asks about them when the drag ends', () => {
      component.ui.setRemoveTool('area');
      component.onTileSweep({ tiles: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] });
      expect(cropAt(1)).not.toBeNull();
      expect(component.ui.view().pendingAreaRemoval).toBeNull();

      component.onSweepEnd();
      expect(component.ui.view().pendingAreaRemoval!.targets.map((t) => [t.x, t.y])).toEqual([[1, 0], [2, 0]]);
      expect(component.ui.view().shortcutsEnabled).toBeFalse();
      expect(cropAt(1)).not.toBeNull();
    });

    it('area: removes the living plants once confirmed, and none when cancelled', () => {
      component.ui.setRemoveTool('area');
      component.onTileSweep({ tiles: [{ x: 1, y: 0 }, { x: 2, y: 0 }] });
      component.onSweepEnd();
      component.ui.closeAreaRemoval();
      expect(cropAt(1)).not.toBeNull();

      component.onTileSweep({ tiles: [{ x: 1, y: 0 }, { x: 2, y: 0 }] });
      component.onSweepEnd();
      component.onConfirmAreaRemoval();
      expect([cropAt(1), cropAt(2)]).toEqual([null, null]);
      expect(component.ui.view().pendingAreaRemoval).toBeNull();
    });

    it('area: does not ask when the drag reached no living plant, and a new drag starts clean', () => {
      component.ui.setRemoveTool('area');
      component.onTileSweep({ tiles: [{ x: 0, y: 0 }] });
      component.onSweepEnd();
      expect(component.ui.view().pendingAreaRemoval).toBeNull();

      component.onTileSweep({ tiles: [{ x: 1, y: 0 }] });
      component.onSweepEnd();
      component.ui.closeAreaRemoval();
      component.onSweepEnd();
      expect(component.ui.view().pendingAreaRemoval).toBeNull();
    });

    it('area: drops what the drag reached when the tool is put away before it ends', () => {
      component.ui.setRemoveTool('area');
      component.onTileSweep({ tiles: [{ x: 1, y: 0 }] });
      component.ui.selectCursor();
      component.onSweepEnd();
      expect(component.ui.view().pendingAreaRemoval).toBeNull();
      expect(cropAt(1)).not.toBeNull();
    });

    it('area: does not remove a plant that was replaced while the question was open', () => {
      component.ui.setRemoveTool('area');
      component.onTileSweep({ tiles: [{ x: 1, y: 0 }] });
      component.onSweepEnd();
      const plot = component.farm.grid.get(1, 0)!;
      plot.crop = { ...plot.crop! };
      component.onConfirmAreaRemoval();
      expect(cropAt(1)).not.toBeNull();
    });

    it('area: stops removing withered plants at the first one it has no energy for, says so once, and loses nothing', () => {
      component.ui.setRemoveTool('area');
      cropAt(1)!.withered = true;
      const refuse = spyOn(component.farm.planting, 'removeCrop').and.returnValue({ ok: false, reason: 'INSUFFICIENT_ENERGY' });
      component.onTileSweep({ tiles: [{ x: 0, y: 0 }] });
      component.onTileSweep({ tiles: [{ x: 1, y: 0 }] });
      expect(refuse).toHaveBeenCalledTimes(1);
      expect(component.ui.view().notice).toBe('Not enough energy to remove more plants.');
      expect(cropAt(0)).not.toBeNull();
      expect(cropAt(1)).not.toBeNull();
    });

    it('area: ignores a sweep when the shovel is not in hand', () => {
      component.onTileSweep({ tiles: [{ x: 0, y: 0 }] });
      component.ui.setRemoveTool('area');
      component.ui.selectCursor();
      component.onTileSweep({ tiles: [{ x: 0, y: 0 }] });
      expect(cropAt(0)).not.toBeNull();
    });

    it('all: says "Nothing to remove." on an empty field and asks nothing', () => {
      for (const plot of component.farm.grid.plots()) Object.assign(plot, { state: 'untilled', crop: null });
      component.onRemoveAll();
      expect(component.ui.view().notice).toBe('Nothing to remove.');
      expect(component.ui.view().pendingRemoveAll).toBeNull();
    });

    it('all: asks with the number of plants, removes nothing until confirmed, and nothing when cancelled', () => {
      component.onRemoveAll();
      expect(component.ui.view().pendingRemoveAll).toBe(3);
      expect(cropAt(0)).not.toBeNull();
      component.ui.closeRemoveAll();
      expect(cropAt(0)).not.toBeNull();
    });

    it('all: removes every plant once confirmed, and the tool stays in hand', () => {
      component.onRemoveAll();
      component.onConfirmRemoveAll();
      expect([cropAt(0), cropAt(1), cropAt(2)]).toEqual([null, null, null]);
      expect(component.ui.view().pendingRemoveAll).toBeNull();
      expect(component.ui.view().isRemoving).toBeTrue();
    });

    it('all: stops without losing anything when the energy runs out', () => {
      spyOn(component.farm.planting, 'removeCrop').and.returnValue({ ok: false, reason: 'INSUFFICIENT_ENERGY' });
      component.onRemoveAll();
      component.onConfirmRemoveAll();
      expect(cropAt(0)).not.toBeNull();
      expect(component.ui.view().notice).toBe('Not enough energy to remove more plants.');
    });

    it('Escape and a right click put the tool away, but not while a dialog is open', () => {
      component.ui.openDialog('warehouse');
      component.ui.setRemoving(true);
      component.onEscape();
      expect(component.ui.view().isRemoving).toBeTrue();
      component.ui.closeDialog();

      component.onEscape();
      expect(component.ui.view().isRemoving).toBeFalse();
      expect(component.ui.view().isCursor).toBeTrue();

      component.ui.setRemoving(true);
      click(0, 0, 2);
      expect(component.ui.view().isRemoving).toBeFalse();
    });

    it('a right click does nothing when the remove tool is off', () => {
      component.ui.selectCursor();
      click(0, 0, 2);
      expect(component.ui.view().isCursor).toBeTrue();
    });
  });

  describe('seasons', () => {
    const plant = (x: number) => {
      const { farm } = component;
      const seed = farm.registry.all().find((crop) => crop.seasons.includes(farm.calendar.currentSeason))!.seedItemId;
      Object.assign(farm.grid.get(x, 0)!, { state: 'tilled', crop: null });
      farm.inventory.add(seed, 1);
      expect(farm.planting.plant(x, 0, seed).ok).toBeTrue();
      return farm.grid.get(x, 0)!.crop!;
    };
    const warning = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.rxf--storm-warning');

    it('a click picks the pests off a crop, also with the cursor in hand', () => {
      const crop = plant(0);
      crop.pestDays = 1;
      component.ui.selectCursor();
      expect(component.ui.view().isCursor).toBeTrue();
      component.onTileClick({ x: 0, y: 0, button: 0 } as any);
      expect(crop.pestDays).toBeUndefined();
      expect(component.ui.view().notice).toBeNull();
    });

    it('says so when there is no energy left to pick the pests off, and leaves them', () => {
      const crop = plant(0);
      crop.pestDays = 1;
      spyOn(component.farm.pests, 'remove').and.returnValue({ ok: false, reason: 'INSUFFICIENT_ENERGY' });
      component.onTileClick({ x: 0, y: 0, button: 0 } as any);
      expect(crop.pestDays).toBe(1);
      expect(component.ui.view().notice).toContain('Not enough energy');
    });

    describe('with a pesticide in hand', () => {
      const sulphur = 'pesticide_sulphur';
      const click = (x: number) => component.onTileClick({ x, y: 0, button: 0 } as any);
      const hold = (units: number) => {
        if (units > 0) component.farm.inventory.add(sulphur, units);
        component.ui.selectSupply({ itemId: sulphur, tab: 'pesticide', image: null });
      };

      it('kills the pests of the crop clicked for one unit, instead of picking them by hand', () => {
        const crop = plant(0);
        crop.pestDays = 2;
        hold(3);
        const byHand = spyOn(component.farm.pests, 'remove').and.callThrough();
        click(0);
        expect(crop.pestDays).toBeUndefined();
        expect(component.farm.inventory.count(sulphur)).toBe(2);
        expect(byHand).not.toHaveBeenCalled();
        expect(component.ui.view().supplyInHand?.itemId).toBe(sulphur);
        expect(component.ui.view().notice).toBeNull();
      });

      it('takes one unit for each infested crop', () => {
        const a = plant(0);
        const b = plant(1);
        a.pestDays = 0;
        b.pestDays = 3;
        hold(5);
        click(0);
        click(1);
        expect(a.pestDays).toBeUndefined();
        expect(b.pestDays).toBeUndefined();
        expect(component.farm.inventory.count(sulphur)).toBe(3);
      });

      it('puts the empty bag away after the last unit, and says so', () => {
        const crop = plant(0);
        crop.pestDays = 1;
        hold(1);
        click(0);
        expect(crop.pestDays).toBeUndefined();
        expect(component.farm.inventory.count(sulphur)).toBe(0);
        expect(component.ui.view().supplyInHand).toBeNull();
        expect(component.ui.view().isCursor).toBeTrue();
        expect(component.ui.view().notice).toBe('That was the last Sulphur dust.');
      });

      it('uses nothing on a crop without pests or an empty plot, and keeps the bag in hand', () => {
        plant(0);
        Object.assign(component.farm.grid.get(1, 0)!, { state: 'tilled', crop: null });
        hold(2);
        click(0);
        expect(component.ui.view().notice).toBe('No pests here to kill.');
        click(1);
        expect(component.farm.grid.get(1, 0)!.crop).toBeNull();
        expect(component.farm.inventory.count(sulphur)).toBe(2);
        expect(component.ui.view().supplyInHand?.itemId).toBe(sulphur);
      });

      it('says none is left when the bag in hand is already empty, and puts it away', () => {
        const crop = plant(0);
        crop.pestDays = 1;
        hold(0);
        click(0);
        expect(crop.pestDays).toBe(1);
        expect(component.ui.view().notice).toBe('No Sulphur dust left. Buy more in the shop.');
        expect(component.ui.view().supplyInHand).toBeNull();
      });
    });

    describe('with a fertilizer in hand', () => {
      const phosphate = 'fertilizer_phosphate';
      const npk = 'fertilizer_npk';
      const click = (x: number) => component.onTileClick({ x, y: 0, button: 0 } as any);
      const hold = (itemId: string, units: number) => {
        if (units > 0) component.farm.inventory.add(itemId, units);
        component.ui.selectSupply({ itemId, tab: 'fertilizer', image: null });
      };

      it('puts one unit on the crop clicked, with the effect of its description, and says for how long', () => {
        const crop = plant(0);
        hold(phosphate, 3);
        click(0);
        expect(crop.fertilizer).toEqual({ itemId: phosphate, kind: 'growth', rate: 0.2, daysLeft: 5 });
        expect(component.farm.inventory.count(phosphate)).toBe(2);
        expect(component.ui.view().supplyInHand?.itemId).toBe(phosphate);
        expect(component.ui.view().notice).toBe('Phosphate works on this crop for 5 days.');
      });

      it('feeds an infested crop instead of picking its pests by hand', () => {
        const crop = plant(0);
        crop.pestDays = 1;
        hold(npk, 1);
        const byHand = spyOn(component.farm.pests, 'remove').and.callThrough();
        click(0);
        expect(byHand).not.toHaveBeenCalled();
        expect(crop.pestDays).toBe(1);
        expect(crop.fertilizer?.kind).toBe('yield');
      });

      it('takes one unit for each crop', () => {
        const a = plant(0);
        const b = plant(1);
        hold(npk, 5);
        click(0);
        click(1);
        expect(a.fertilizer?.itemId).toBe(npk);
        expect(b.fertilizer?.itemId).toBe(npk);
        expect(component.farm.inventory.count(npk)).toBe(3);
      });

      it('uses nothing on a crop that already has fertilizer, and says how long it still works', () => {
        plant(0);
        hold(phosphate, 2);
        click(0);
        click(0);
        expect(component.farm.inventory.count(phosphate)).toBe(1);
        expect(component.ui.view().notice).toBe('This crop already has fertilizer, for 5 more days.');
      });

      it('uses nothing on an empty plot, and keeps the bag in hand', () => {
        Object.assign(component.farm.grid.get(1, 0)!, { state: 'tilled', crop: null });
        hold(phosphate, 2);
        click(1);
        expect(component.farm.grid.get(1, 0)!.crop).toBeNull();
        expect(component.farm.inventory.count(phosphate)).toBe(2);
        expect(component.ui.view().notice).toBe('Fertilizer goes on a living crop.');
        expect(component.ui.view().supplyInHand?.itemId).toBe(phosphate);
      });

      it('refuses a growth fertilizer on a ripe crop, which grows no more', () => {
        const crop = plant(0);
        crop.stageIndex = component.farm.registry.get(crop.cropId)!.stages.length - 1;
        hold(phosphate, 1);
        click(0);
        expect(crop.fertilizer).toBeUndefined();
        expect(component.farm.inventory.count(phosphate)).toBe(1);
        expect(component.ui.view().notice).toBe('This crop is ripe and grows no more: Phosphate does nothing now.');
      });

      it('puts the empty bag away after the last unit, and says so', () => {
        const crop = plant(0);
        hold(npk, 1);
        click(0);
        expect(crop.fertilizer?.itemId).toBe(npk);
        expect(component.ui.view().supplyInHand).toBeNull();
        expect(component.ui.view().notice).toBe('That was the last NPK blend.');
      });

      it('says none is left when the bag in hand is already empty, and puts it away', () => {
        const crop = plant(0);
        hold(npk, 0);
        click(0);
        expect(crop.fertilizer).toBeUndefined();
        expect(component.ui.view().notice).toBe('No NPK blend left. Buy more in the shop.');
        expect(component.ui.view().supplyInHand).toBeNull();
      });
    });

    it('warns the day before a storm and covers the crops from there', () => {
      const crop = plant(0);
      expect(warning()).toBeNull();
      const { environment } = component.farm;
      environment.restoreWeather({ ...environment.weatherState, weather: 'cloudy', tomorrow: 'stormy', storm: null });
      component.environment.refresh();
      fixture.detectChanges();
      expect(warning()!.textContent).toContain('A storm comes tomorrow');
      warning()!.querySelector('button')!.click();
      fixture.detectChanges();
      expect(crop.covered).toBeTrue();
      expect(component.environment.view().uncovered).toBe(0);
      expect(warning()!.querySelector('button')!.disabled).toBeTrue();
    });

    it('shows the season behind the field', () => {
      component.session.skipToSeason('winter');
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.fx-garden')!.dataset['season']).toBe('winter');
    });
  });
});
