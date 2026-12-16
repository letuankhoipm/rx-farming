import { SeedOption } from '@core/functions/seed-option.func';
import { FarmUiStore, PendingRemoval } from './farm-ui.store';

describe('FarmUiStore', () => {
  const SEED = { cropId: 'apple_tree', seedItemId: 'apple_sapling' } as SeedOption;
  let ui: FarmUiStore;

  beforeEach(() => (ui = new FarmUiStore()));

  it('shows one dialog at a time and turns the shortcuts off meanwhile', () => {
    expect(ui.shortcutsEnabled()).toBeTrue();
    ui.openDialog('seeds');
    ui.openDialog('warehouse');
    expect(ui.dialog()).toBe('warehouse');
    expect(ui.shortcutsEnabled()).toBeFalse();
    ui.closeDialog();
    expect(ui.shortcutsEnabled()).toBeTrue();
  });

  it('turns the shortcuts off while it asks about a removal', () => {
    ui.askRemoval({ x: 1, y: 2 } as PendingRemoval);
    expect(ui.shortcutsEnabled()).toBeFalse();
    ui.closeRemoval();
    expect(ui.pendingRemoval()).toBeNull();
    expect(ui.shortcutsEnabled()).toBeTrue();
  });

  it('takes the chosen seed in hand, closes the picker and puts the remove tool away', () => {
    ui.setRemoving(true);
    ui.openDialog('seeds');
    ui.selectSeed(SEED);
    expect([ui.selectedSeed(), ui.dialog(), ui.isCursor(), ui.isRemoving()]).toEqual([SEED, null, false, false]);
  });

  it('puts away the seed, the remove tool and the dev switch with the cursor', () => {
    ui.selectSeed(SEED);
    ui.setDevPlantMature(true);
    ui.setRemoving(true);
    ui.selectCursor();
    expect([ui.selectedSeed(), ui.isRemoving(), ui.devPlantMature(), ui.isCursor()]).toEqual([null, false, false, true]);
  });

  it('brings the cursor back when the dev switch goes off without a seed', () => {
    ui.setDevPlantMature(true);
    expect(ui.isCursor()).toBeFalse();
    ui.setDevPlantMature(false);
    expect(ui.isCursor()).toBeTrue();
  });
});
