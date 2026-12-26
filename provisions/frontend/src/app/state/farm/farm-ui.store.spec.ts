import { SeedOption } from '@core/functions/seed-option.func';
import { FarmUiStore, PendingRemoval } from './farm-ui.store';

describe('FarmUiStore', () => {
  const SEED = { cropId: 'apple_tree', seedItemId: 'apple_sapling' } as SeedOption;
  let ui: FarmUiStore;

  beforeEach(() => (ui = new FarmUiStore()));

  it('shows one dialog at a time and turns the shortcuts off meanwhile', () => {
    expect(ui.view().shortcutsEnabled).toBeTrue();
    ui.openDialog('seeds');
    ui.openDialog('warehouse');
    expect(ui.view().dialog).toBe('warehouse');
    expect(ui.view().shortcutsEnabled).toBeFalse();
    ui.closeDialog();
    expect(ui.view().shortcutsEnabled).toBeTrue();
  });

  it('opens the catalogue with its button, closes it with the same, and turns the shortcuts off meanwhile', () => {
    ui.toggleCatalogue();
    expect(ui.view().dialog).toBe('catalogue');
    expect(ui.view().shortcutsEnabled).toBeFalse();
    ui.toggleCatalogue();
    expect(ui.view().dialog).toBeNull();
    expect(ui.view().shortcutsEnabled).toBeTrue();
  });

  it('opens the catalogue in place of another dialog', () => {
    ui.openDialog('warehouse');
    ui.toggleCatalogue();
    expect(ui.view().dialog).toBe('catalogue');
  });

  it('turns the shortcuts off while the control panel is open', () => {
    ui.setPanelOpen(true);
    expect(ui.view().panelOpen).toBeTrue();
    expect(ui.view().shortcutsEnabled).toBeFalse();
    ui.setPanelOpen(false);
    expect(ui.view().shortcutsEnabled).toBeTrue();
  });

  it('turns the shortcuts off while it asks about a removal', () => {
    ui.askRemoval({ x: 1, y: 2 } as PendingRemoval);
    expect(ui.view().shortcutsEnabled).toBeFalse();
    ui.closeRemoval();
    expect(ui.view().pendingRemoval).toBeNull();
    expect(ui.view().shortcutsEnabled).toBeTrue();
  });

  describe('supply in hand', () => {
    const NPK = { itemId: 'fertilizer_npk', tab: 'fertilizer' as const, image: '/assets/icons/supplies/fertilizer_npk.png' };

    it('opens the inventory with its button and closes it with the same', () => {
      ui.toggleInventory();
      expect(ui.view().dialog).toBe('inventory');
      expect(ui.view().shortcutsEnabled).toBeFalse();
      ui.toggleInventory();
      expect(ui.view().dialog).toBeNull();
    });

    it('takes the picked supply in hand, closes the inventory and puts every other tool away', () => {
      ui.selectSeed(SEED);
      ui.setRemoving(true);
      ui.openDialog('inventory');
      ui.selectSupply(NPK);
      expect([ui.view().supplyInHand, ui.view().dialog, ui.view().selectedSeed, ui.view().isRemoving, ui.view().isHarvesting, ui.view().isCursor]).toEqual([NPK, null, null, false, false, false]);
      expect(ui.view().sweepCursor).toBeNull();
    });

    it('puts the supply away when another tool is chosen', () => {
      const others: [string, () => void][] = [
        ['cursor', () => ui.selectCursor()],
        ['seed', () => ui.selectSeed(SEED)],
        ['harvest', () => ui.selectHarvest()],
        ['remove', () => ui.setRemoving(true)],
        ['dev planting', () => ui.setDevPlantMature(true)],
      ];
      for (const [name, choose] of others) {
        ui.selectSupply(NPK);
        choose();
        expect(ui.view().supplyInHand).withContext(name).toBeNull();
      }
    });

    it('keeps the supply when the remove tool is switched off', () => {
      ui.selectSupply(NPK);
      ui.setRemoving(false);
      expect(ui.view().supplyInHand).toEqual(NPK);
    });
  });

  it('takes the chosen seed in hand, closes the picker and puts the remove tool away', () => {
    ui.setRemoving(true);
    ui.openDialog('seeds');
    ui.selectSeed(SEED);
    expect([ui.view().selectedSeed, ui.view().dialog, ui.view().isCursor, ui.view().isRemoving]).toEqual([SEED, null, false, false]);
  });

  it('rolls a bloom colour each time a flower seed is picked, and keeps it for every plot of one drag', () => {
    const tulip = { ...SEED, colors: 9 };
    const rolls = spyOn(Math, 'random').and.returnValues(0.5, 0.99);

    ui.selectSeed(tulip);
    expect(ui.view().seedColor).toBe(4);
    expect([ui.view().seedColor, ui.view().seedColor]).toEqual([4, 4]);
    ui.selectSeed(tulip);
    expect(ui.view().seedColor).toBe(8);
    expect(rolls).toHaveBeenCalledTimes(2);
    ui.selectSeed(SEED);
    expect(ui.view().seedColor).toBeUndefined();
    ui.selectSeed(tulip);
    ui.selectCursor();
    expect(ui.view().seedColor).toBeUndefined();
  });

  it('puts away the seed, the remove tool and the dev switch with the cursor', () => {
    ui.selectSeed(SEED);
    ui.setDevPlantMature(true);
    ui.setRemoving(true);
    ui.selectCursor();
    expect([ui.view().selectedSeed, ui.view().isRemoving, ui.view().devPlantMature, ui.view().isCursor]).toEqual([null, false, false, true]);
  });

  it('brings the cursor back when the dev switch goes off without a seed', () => {
    ui.setDevPlantMature(true);
    expect(ui.view().isCursor).toBeFalse();
    ui.setDevPlantMature(false);
    expect(ui.view().isCursor).toBeTrue();
  });

  describe('harvest tool', () => {
    it('starts with the single tool and nothing in hand', () => {
      expect(ui.view().isHarvesting).toBeFalse();
      expect(ui.view().harvestTool).toBe('single');
      expect(ui.view().isSweeping).toBeFalse();
    });

    it('takes the harvest tool in hand and puts the others away', () => {
      ui.selectCursor();
      ui.selectHarvest();
      expect(ui.view().isHarvesting).toBeTrue();
      expect(ui.view().isCursor).toBeFalse();
      expect(ui.view().isRemoving).toBeFalse();
    });

    it('is on the sickle only with the area sub-tool', () => {
      ui.selectHarvest();
      ui.setHarvestTool('area');
      expect(ui.view().isSweeping).toBeTrue();
      ui.setHarvestTool('single');
      expect(ui.view().isSweeping).toBeFalse();
    });

    it('remembers the last sub-tool when the player comes back', () => {
      ui.selectHarvest();
      ui.setHarvestTool('area');
      ui.selectCursor();
      expect(ui.view().isHarvesting).toBeFalse();
      expect(ui.view().isSweeping).toBeFalse();
      ui.selectHarvest();
      expect(ui.view().harvestTool).toBe('area');
      expect(ui.view().isSweeping).toBeTrue();
    });

    it('is put away by the cursor, the remove tool, a chosen seed and an opened dialog', () => {
      const away = (change: () => void) => {
        ui.selectHarvest();
        change();
        expect(ui.view().isHarvesting).toBeFalse();
      };
      away(() => ui.selectCursor());
      away(() => ui.setRemoving(true));
      away(() => ui.selectSeed(SEED));
      away(() => ui.openDialog('seeds'));
      away(() => ui.openDialog('warehouse'));
    });

    it('stays in hand when the remove tool is switched off', () => {
      ui.selectHarvest();
      ui.setRemoving(false);
      expect(ui.view().isHarvesting).toBeTrue();
    });

    it('turns dragging to select plots off while harvesting', () => {
      ui.setDevPlantMature(true);
      expect(ui.view().isSelecting).toBeTrue();
      ui.selectHarvest();
      expect(ui.view().isSelecting).toBeFalse();
    });
  });

  describe('remove tool', () => {
    it('starts with the single sub-tool, and remembers the last one', () => {
      expect(ui.view().removeTool).toBe('single');
      ui.setRemoving(true);
      ui.setRemoveTool('area');
      ui.selectCursor();
      ui.setRemoving(true);
      expect(ui.view().removeTool).toBe('area');
    });

    it('is on the shovel only with the area sub-tool, and the sickle only for harvesting', () => {
      ui.setRemoving(true);
      expect(ui.view().sweepCursor).toBeNull();
      ui.setRemoveTool('area');
      expect(ui.view().sweepCursor).toBe('shovel');
      ui.selectHarvest();
      ui.setHarvestTool('area');
      expect(ui.view().sweepCursor).toBe('sickle');
      ui.setHarvestTool('single');
      expect(ui.view().isSweeping).toBeFalse();
    });

    it('is the seed bag while a seed is chosen and no other tool is in hand, and not for dev planting', () => {
      ui.selectSeed(SEED);
      expect(ui.view().sweepCursor).toBe('seed');
      ui.setDevPlantMature(true);
      expect(ui.view().sweepCursor).toBeNull();
      ui.setDevPlantMature(false);
      ui.setRemoving(true);
      expect(ui.view().sweepCursor).toBeNull();
      ui.setRemoving(false);
      ui.selectHarvest();
      expect(ui.view().sweepCursor).toBeNull();
      ui.selectSeed(SEED);
      expect(ui.view().isSweeping).toBeTrue();
      ui.selectCursor();
      expect(ui.view().sweepCursor).toBeNull();
    });

    it('asks about "remove all" and turns the shortcuts off meanwhile', () => {
      ui.askRemoveAll(4);
      expect(ui.view().pendingRemoveAll).toBe(4);
      expect(ui.view().shortcutsEnabled).toBeFalse();
      ui.closeRemoveAll();
      expect(ui.view().pendingRemoveAll).toBeNull();
      expect(ui.view().shortcutsEnabled).toBeTrue();
    });

    it('asks about the living plants a shovel drag reached, and turns the shortcuts off meanwhile', () => {
      ui.askAreaRemoval({ targets: [] });
      expect(ui.view().pendingAreaRemoval).toEqual({ targets: [] });
      expect(ui.view().shortcutsEnabled).toBeFalse();
      ui.closeAreaRemoval();
      expect(ui.view().pendingAreaRemoval).toBeNull();
      expect(ui.view().shortcutsEnabled).toBeTrue();
    });

    it('shows a notice that goes away by itself, and a newer one replaces it', () => {
      jasmine.clock().install();
      try {
        ui.showNotice('one');
        jasmine.clock().tick(2000);
        ui.showNotice('two');
        jasmine.clock().tick(2000);
        expect(ui.view().notice).toBe('two');
        jasmine.clock().tick(600);
        expect(ui.view().notice).toBeNull();
      } finally {
        jasmine.clock().uninstall();
      }
    });
  });
});
