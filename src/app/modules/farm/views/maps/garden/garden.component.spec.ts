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
