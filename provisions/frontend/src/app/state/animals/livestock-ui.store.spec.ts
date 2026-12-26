import { TestBed } from '@angular/core/testing';
import { FarmUiStore } from '../farm/farm-ui.store';
import { LivestockUiStore } from './livestock-ui.store';

describe('LivestockUiStore', () => {
  let ui: LivestockUiStore;
  let farmUi: FarmUiStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [FarmUiStore, LivestockUiStore] });
    ui = TestBed.inject(LivestockUiStore);
    farmUi = TestBed.inject(FarmUiStore);
  });

  it('starts on the crops, with no tool and no dialog', () => {
    expect(ui.mode()).toBe('crops');
    expect(ui.tool()).toBeNull();
    expect(ui.dialog()).toBeNull();
  });

  it('puts the crop tools away when switching to livestock, and the livestock tools when switching back', () => {
    farmUi.selectHarvest();
    ui.setMode('livestock');
    expect(farmUi.view().isHarvesting).toBeFalse();
    ui.toggleTool('feed');
    expect(ui.tool()).toBe('feed');
    ui.setMode('crops');
    expect(ui.tool()).toBeNull();
  });

  it('toggles a tool off when it is pressed again', () => {
    ui.toggleTool('clean');
    ui.toggleTool('clean');
    expect(ui.tool()).toBeNull();
  });

  it('opens the farm livestock dialog with its own, so Esc and the crop shortcuts wait for it', () => {
    ui.openDialog('pen', 3);
    expect(ui.selected()).toBe(3);
    expect(farmUi.view().dialog).toBe('livestock');
    expect(farmUi.view().shortcutsEnabled).toBeFalse();
    ui.closeDialog();
    expect(farmUi.view().dialog).toBeNull();
  });

  it('closes its dialog when another dialog of the farm takes the screen', () => {
    ui.openDialog('barn');
    farmUi.openDialog('shop');
    TestBed.tick();
    expect(ui.dialog()).toBeNull();
    expect(farmUi.view().dialog).toBe('shop');
  });

  it('puts the Build and Buy tools in hand with what was chosen', () => {
    ui.openDialog('build');
    ui.chooseBuild('pig_pen');
    expect(ui.tool()).toBe('build');
    expect(ui.buildType()).toBe('pig_pen');
    expect(ui.dialog()).toBeNull();
    ui.chooseBuy('chicken');
    expect(ui.tool()).toBe('buy');
    expect(ui.buySpecies()).toBe('chicken');
  });
});
