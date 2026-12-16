import { ComponentFixture, TestBed } from '@angular/core/testing';

import { gridToCover, RenderConfig } from '@render/index';
import { GardenComponent } from './garden.component';

describe('GardenComponent', () => {
  let component: GardenComponent;
  let fixture: ComponentFixture<GardenComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ GardenComponent ]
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

  it('opens the seed picker with the seeds in the warehouse', () => {
    component.onOpenSeedPicker();

    expect(component.isSeedPickerOpen).toBeTrue();
    expect(component.availableSeeds.length).toBe(component.farm.registry.all().length);
  });

  it('closes the picker and remembers the chosen seed', () => {
    component.onOpenSeedPicker();
    const seed = component.availableSeeds[0];

    component.onSeedSelected(seed);

    expect(component.isSeedPickerOpen).toBeFalse();
    expect(component.selectedSeed).toBe(seed);
  });

  it('starts in dev mode with crop samples on a field that covers the window and the cursor, not the plant-mature switch, on', () => {
    expect(component.isDev).toBeTrue();
    const { width, height, plots } = component.farm.grid;
    const cover = gridToCover({ width: innerWidth, height: innerHeight }, RenderConfig);
    expect(width).toBeGreaterThanOrEqual(cover.width);
    expect(height).toBeGreaterThanOrEqual(cover.height);
    expect(plots.some((plot) => plot.crop)).toBeTrue();
    expect(component.devPlantMature).toBeFalse();
    expect(component.isCursor).toBeTrue();
  });

  it('adds what each harvest gives to the warehouse', () => {
    const { grid, inventory } = component.farm;
    const click = (x: number) => component.onTileClick({ x, y: 0, button: 0 } as any);
    component.onToggleDevPlantMature(true);
    click(0);
    click(1);
    const itemId = component.farm.registry.get(grid.get(0, 0)!.crop!.cropId)!.harvestItemId;
    expect(component.warehouseItems).toEqual([]);

    click(0);
    const first = component.warehouseGain!.entries[0].quantity;
    expect(first).toBeGreaterThan(0);
    expect(component.warehouseItems).toEqual([jasmine.objectContaining({ itemId, count: first })]);

    click(1);
    expect(component.warehouseGain!.id).toBe(2);
    expect(component.warehouseCount).toBe(first + component.warehouseGain!.entries[0].quantity);
    expect(inventory.count(itemId)).toBe(component.warehouseCount);
  });

  it('harvests every ripe crop with one press and sums the gain, then finds nothing ripe', () => {
    // Without the crop samples, so that only one kind is ripe.
    for (const plot of component.farm.grid.plots) Object.assign(plot, { state: 'untilled', crop: null });
    component.onToggleDevPlantMature(true);
    component.onTileSelect({ x0: 0, y0: 0, x1: 3, y1: 2 });

    component.onHarvestAll();

    const { entries } = component.warehouseGain!;
    expect(entries.length).toBe(1);
    expect(entries[0].quantity).toBeGreaterThanOrEqual(12);
    expect(component.warehouseCount).toBe(entries[0].quantity);

    component.onHarvestAll();
    expect(component.warehouseGain!.entries).toEqual([]);
    expect(component.warehouseCount).toBe(entries[0].quantity);
  });

  describe('remove tool', () => {
    const click = (x: number, y = 0) => component.onTileClick({ x, y, button: 0 } as any);
    const cropAt = (x: number) => component.farm.grid.get(x, 0)!.crop;

    beforeEach(() => {
      component.onToggleDevPlantMature(true);
      click(0);
      component.onToggleRemove(true);
    });

    it('removes a withered plant at once', () => {
      cropAt(0)!.withered = true;
      click(0);
      expect(component.pendingRemoval).toBeNull();
      expect(cropAt(0)).toBeNull();
    });

    it('asks before removing a ripe plant and gives no harvest', () => {
      click(0);
      expect(component.pendingRemoval!.ripe).toBeTrue();
      expect(cropAt(0)).not.toBeNull();
      component.onConfirmRemoval();
      expect(component.pendingRemoval).toBeNull();
      expect(cropAt(0)).toBeNull();
      expect(component.warehouseCount).toBe(0);
    });

    it('asks before removing a growing plant', () => {
      cropAt(0)!.stageIndex = 0;
      click(0);
      expect(component.pendingRemoval!.ripe).toBeFalse();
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
      expect(component.farm.grid.get(1, 0)!.state).toBe('untilled');
      expect(component.pendingRemoval).toBeNull();
    });

    it('turns off when a seed is chosen', () => {
      component.onOpenSeedPicker();
      component.onSeedSelected(component.availableSeeds[0]);
      expect(component.isRemoving).toBeFalse();
    });
  });

  describe('cursor', () => {
    const click = (x: number) => component.onTileClick({ x, y: 0, button: 0 } as any);

    it('changes nothing on a click, not even a ripe plant', () => {
      component.onToggleDevPlantMature(true);
      click(0);
      component.onSelectCursor();
      click(0);
      click(1);
      expect(component.farm.grid.get(0, 0)!.crop).not.toBeNull();
      expect(component.farm.grid.get(1, 0)!.state).toBe('untilled');
      expect(component.warehouseCount).toBe(0);
    });

    it('puts away the seed, the remove tool and the dev switch', () => {
      component.onOpenSeedPicker();
      component.onSeedSelected(component.availableSeeds[0]);
      expect(component.isCursor).toBeFalse();
      component.onToggleDevPlantMature(true);
      component.onToggleRemove(true);
      component.onSelectCursor();
      expect([component.selectedSeed, component.isRemoving, component.devPlantMature, component.isCursor]).toEqual([null, false, false, true]);
    });

    it('comes back when the dev switch goes off without a seed', () => {
      component.onToggleDevPlantMature(true);
      expect(component.isCursor).toBeFalse();
      component.onToggleDevPlantMature(false);
      expect(component.isCursor).toBeTrue();
    });
  });

  it('moves the date on with every day that ends', () => {
    expect(component.env.date).toEqual({ day: 1, year: 1 });
    component.onNextDay();
    expect(component.env.date).toEqual({ day: 2, year: 1 });
  });

  it('dev: starts a storm at once, and only one', () => {
    (component.farm.environment as any)._weather = 'sunny';
    component.onDevStartStorm();
    expect(component.env.weather).toBe('stormy');
    const { storm } = component.farm.environment.weatherState;
    component.onDevStartStorm();
    expect(component.farm.environment.weatherState.storm).toEqual(storm);
  });

  describe('environment clock', () => {
    let now: number;

    beforeEach(() => {
      jasmine.clock().install();
      now = 0;
      spyOn(performance, 'now').and.callFake(() => now);
      // The weather is random; rain would pause the countdown.
      setWeather('sunny');
      // Restart the clock under the fake timers.
      component.ngOnDestroy();
      component.ngOnInit();
    });

    afterEach(() => {
      component.ngOnDestroy();
      jasmine.clock().uninstall();
    });

    const setWeather = (weather: string) => ((component.farm.environment as any)._weather = weather);
    const pass = (ms: number): void => {
      for (let t = 0; t < ms; t += 250) {
        now += 250;
        jasmine.clock().tick(250);
      }
    };
    const setHidden = (hidden: boolean): void => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    const plantOne = () => {
      component.onToggleDevPlantMature(true);
      component.onTileClick({ x: 0, y: 0, button: 0 } as any);
      return component.farm.grid.get(0, 0)!;
    };

    it('waters the crops when the countdown runs out, then starts over', () => {
      const plot = plantOne();
      pass(59_000);
      expect(component.env.wateringCountdown).toBe(1);
      expect(plot.watered).toBeFalse();
      pass(1_000);
      expect(component.env.wateringCountdown).toBe(60);
      expect(plot.watered).toBeTrue();
    });

    it('pauses the countdown while it rains, and the rain waters instead', () => {
      const plot = plantOne();
      pass(10_000);
      setWeather('rainy');
      pass(1_000);
      expect(plot.watered).toBeTrue();
      pass(30_000);
      expect(component.env.isRaining).toBeTrue();
      expect(component.env.wateringCountdown).toBe(50);
    });

    it('never waters on a click', () => {
      const plot = plantOne();
      plot.crop!.stageIndex = 0;
      component.onTileClick({ x: 0, y: 0, button: 0 } as any);
      expect(plot.watered).toBeFalse();
    });

    it('pauses while the tab is hidden and does not count the hidden time', () => {
      pass(10_000);
      setHidden(true);
      pass(30_000);
      setHidden(false);
      delete (document as any).hidden;
      expect(component.env.wateringCountdown).toBe(50);
      pass(5_000);
      expect(component.env.wateringCountdown).toBe(45);
    });

    it('releases the timer and the listener when destroyed', () => {
      component.ngOnDestroy();
      pass(5_000);
      document.dispatchEvent(new Event('visibilitychange'));
      pass(5_000);
      expect(component.farm.environment.wateringCountdown).toBe(60);
    });
  });

  describe('dev: plant mature', () => {
    const lastStage = (cropId: string) => component.farm.registry.get(cropId)!.stages.length - 1;

    it('plants the chosen seed fully grown on an untilled plot', () => {
      component.onOpenSeedPicker();
      const seed = component.availableSeeds.find((s) => component.farm.registry.get(s.cropId)?.visual?.kind === 'tree')!;
      component.onSeedSelected(seed);
      component.onToggleDevPlantMature(true);

      component.onTileClick({ x: 0, y: 0, button: 0 } as any);

      const plot = component.farm.grid.get(0, 0)!;
      expect(plot.crop?.cropId).toBe(seed.cropId);
      expect(plot.crop?.stageIndex).toBe(lastStage(seed.cropId));
    });

    it('falls back to the first tree when no seed is chosen', () => {
      component.onToggleDevPlantMature(true);

      component.onTileClick({ x: 1, y: 0, button: 0 } as any);

      const crop = component.farm.grid.get(1, 0)!.crop!;
      expect(component.farm.registry.get(crop.cropId)!.visual?.kind).toBe('tree');
      expect(crop.stageIndex).toBe(lastStage(crop.cropId));
    });

    it('plants every free plot inside a dragged rectangle, and skips planted ones', () => {
      const { grid } = component.farm;
      component.onToggleDevPlantMature(true);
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
      const planted = () => component.farm.grid.plots.filter((plot) => plot.crop).length;
      const before = planted();
      component.onToggleDevPlantMature(false);
      component.onTileSelect({ x0: 0, y0: 0, x1: 3, y1: 2 });

      expect(planted()).toBe(before);
    });

    it('does nothing special while the switch is off, and leaves planted plots to the normal click', () => {
      component.onOpenSeedPicker();
      component.onSeedSelected(component.availableSeeds.find((s) => component.farm.registry.get(s.cropId)?.visual?.kind === 'tree')!);
      component.onToggleDevPlantMature(false);
      component.onTileClick({ x: 2, y: 0, button: 0 } as any);
      expect(component.farm.grid.get(2, 0)!.state).toBe('tilled');
      expect(component.farm.grid.get(2, 0)!.crop).toBeFalsy();

      component.onToggleDevPlantMature(true);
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
    component.onToggleDevPlantMature(false);
    const { grid, inventory } = component.farm;
    component.onOpenSeedPicker();
    const seed = component.availableSeeds[1];
    component.onSeedSelected(seed);
    component.onTileClick({ x: 0, y: 0, button: 0 } as any);
    const before = inventory.count(seed.seedItemId);

    component.onTileClick({ x: 0, y: 0, button: 0 } as any);

    expect(grid.get(0, 0)?.crop?.cropId).toBe(seed.cropId);
    expect(inventory.count(seed.seedItemId)).toBe(before - 1);
  });
});
