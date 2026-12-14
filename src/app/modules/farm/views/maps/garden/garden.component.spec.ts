import { ComponentFixture, TestBed } from '@angular/core/testing';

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

    it('does nothing special while the switch is off, and leaves planted plots to the normal click', () => {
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
