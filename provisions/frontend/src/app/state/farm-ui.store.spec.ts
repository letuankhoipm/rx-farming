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

  it('opens the catalogue with its button, closes it with the same, and turns the shortcuts off meanwhile', () => {
    ui.toggleCatalogue();
    expect(ui.dialog()).toBe('catalogue');
    expect(ui.shortcutsEnabled()).toBeFalse();
    ui.toggleCatalogue();
    expect(ui.dialog()).toBeNull();
    expect(ui.shortcutsEnabled()).toBeTrue();
  });

  it('opens the catalogue in place of another dialog', () => {
    ui.openDialog('warehouse');
    ui.toggleCatalogue();
    expect(ui.dialog()).toBe('catalogue');
  });

  it('turns the shortcuts off while the control panel is open', () => {
    ui.setPanelOpen(true);
    expect(ui.panelOpen()).toBeTrue();
    expect(ui.shortcutsEnabled()).toBeFalse();
    ui.setPanelOpen(false);
    expect(ui.shortcutsEnabled()).toBeTrue();
  });

  it('turns the shortcuts off while it asks about a removal', () => {
    ui.askRemoval({ x: 1, y: 2 } as PendingRemoval);
    expect(ui.shortcutsEnabled()).toBeFalse();
    ui.closeRemoval();
    expect(ui.pendingRemoval()).toBeNull();
    expect(ui.shortcutsEnabled()).toBeTrue();
  });

  describe('supply in hand', () => {
    const NPK = { itemId: 'fertilizer_npk', tab: 'fertilizer' as const, image: '/assets/icons/supplies/fertilizer_npk.png' };

    it('opens the inventory with its button and closes it with the same', () => {
      ui.toggleInventory();
      expect(ui.dialog()).toBe('inventory');
      expect(ui.shortcutsEnabled()).toBeFalse();
      ui.toggleInventory();
      expect(ui.dialog()).toBeNull();
    });

    it('takes the picked supply in hand, closes the inventory and puts every other tool away', () => {
      ui.selectSeed(SEED);
      ui.setRemoving(true);
      ui.openDialog('inventory');
      ui.selectSupply(NPK);
      expect([ui.supplyInHand(), ui.dialog(), ui.selectedSeed(), ui.isRemoving(), ui.isHarvesting(), ui.isCursor()]).toEqual([NPK, null, null, false, false, false]);
      expect(ui.sweepCursor()).toBeNull();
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
        expect(ui.supplyInHand()).withContext(name).toBeNull();
      }
    });

    it('keeps the supply when the remove tool is switched off', () => {
      ui.selectSupply(NPK);
      ui.setRemoving(false);
      expect(ui.supplyInHand()).toEqual(NPK);
    });
  });

  it('takes the chosen seed in hand, closes the picker and puts the remove tool away', () => {
    ui.setRemoving(true);
    ui.openDialog('seeds');
    ui.selectSeed(SEED);
    expect([ui.selectedSeed(), ui.dialog(), ui.isCursor(), ui.isRemoving()]).toEqual([SEED, null, false, false]);
  });

  it('rolls a bloom colour each time a flower seed is picked, and keeps it for every plot of one drag', () => {
    const tulip = { ...SEED, colors: 9 };
    const rolls = spyOn(Math, 'random').and.returnValues(0.5, 0.99);

    ui.selectSeed(tulip);
    expect(ui.seedColor()).toBe(4);
    expect([ui.seedColor(), ui.seedColor()]).toEqual([4, 4]);
    ui.selectSeed(tulip);
    expect(ui.seedColor()).toBe(8);
    expect(rolls).toHaveBeenCalledTimes(2);
    ui.selectSeed(SEED);
    expect(ui.seedColor()).toBeUndefined();
    ui.selectSeed(tulip);
    ui.selectCursor();
    expect(ui.seedColor()).toBeUndefined();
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

  describe('harvest tool', () => {
    it('starts with the single tool and nothing in hand', () => {
      expect(ui.isHarvesting()).toBeFalse();
      expect(ui.harvestTool()).toBe('single');
      expect(ui.isSweeping()).toBeFalse();
    });

    it('takes the harvest tool in hand and puts the others away', () => {
      ui.selectCursor();
      ui.selectHarvest();
      expect(ui.isHarvesting()).toBeTrue();
      expect(ui.isCursor()).toBeFalse();
      expect(ui.isRemoving()).toBeFalse();
    });

    it('is on the sickle only with the area sub-tool', () => {
      ui.selectHarvest();
      ui.setHarvestTool('area');
      expect(ui.isSweeping()).toBeTrue();
      ui.setHarvestTool('single');
      expect(ui.isSweeping()).toBeFalse();
    });

    it('remembers the last sub-tool when the player comes back', () => {
      ui.selectHarvest();
      ui.setHarvestTool('area');
      ui.selectCursor();
      expect(ui.isHarvesting()).toBeFalse();
      expect(ui.isSweeping()).toBeFalse();
      ui.selectHarvest();
      expect(ui.harvestTool()).toBe('area');
      expect(ui.isSweeping()).toBeTrue();
    });

    it('is put away by the cursor, the remove tool, a chosen seed and an opened dialog', () => {
      const away = (change: () => void) => {
        ui.selectHarvest();
        change();
        expect(ui.isHarvesting()).toBeFalse();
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
      expect(ui.isHarvesting()).toBeTrue();
    });

    it('turns dragging to select plots off while harvesting', () => {
      ui.setDevPlantMature(true);
      expect(ui.isSelecting()).toBeTrue();
      ui.selectHarvest();
      expect(ui.isSelecting()).toBeFalse();
    });
  });

  describe('remove tool', () => {
    it('starts with the single sub-tool, and remembers the last one', () => {
      expect(ui.removeTool()).toBe('single');
      ui.setRemoving(true);
      ui.setRemoveTool('area');
      ui.selectCursor();
      ui.setRemoving(true);
      expect(ui.removeTool()).toBe('area');
    });

    it('is on the shovel only with the area sub-tool, and the sickle only for harvesting', () => {
      ui.setRemoving(true);
      expect(ui.sweepCursor()).toBeNull();
      ui.setRemoveTool('area');
      expect(ui.sweepCursor()).toBe('shovel');
      ui.selectHarvest();
      ui.setHarvestTool('area');
      expect(ui.sweepCursor()).toBe('sickle');
      ui.setHarvestTool('single');
      expect(ui.isSweeping()).toBeFalse();
    });

    it('is the seed bag while a seed is chosen and no other tool is in hand, and not for dev planting', () => {
      ui.selectSeed(SEED);
      expect(ui.sweepCursor()).toBe('seed');
      ui.setDevPlantMature(true);
      expect(ui.sweepCursor()).toBeNull();
      ui.setDevPlantMature(false);
      ui.setRemoving(true);
      expect(ui.sweepCursor()).toBeNull();
      ui.setRemoving(false);
      ui.selectHarvest();
      expect(ui.sweepCursor()).toBeNull();
      ui.selectSeed(SEED);
      expect(ui.isSweeping()).toBeTrue();
      ui.selectCursor();
      expect(ui.sweepCursor()).toBeNull();
    });

    it('asks about "remove all" and turns the shortcuts off meanwhile', () => {
      ui.askRemoveAll(4);
      expect(ui.pendingRemoveAll()).toBe(4);
      expect(ui.shortcutsEnabled()).toBeFalse();
      ui.closeRemoveAll();
      expect(ui.pendingRemoveAll()).toBeNull();
      expect(ui.shortcutsEnabled()).toBeTrue();
    });

    it('asks about the living plants a shovel drag reached, and turns the shortcuts off meanwhile', () => {
      ui.askAreaRemoval({ targets: [] });
      expect(ui.pendingAreaRemoval()).toEqual({ targets: [] });
      expect(ui.shortcutsEnabled()).toBeFalse();
      ui.closeAreaRemoval();
      expect(ui.pendingAreaRemoval()).toBeNull();
      expect(ui.shortcutsEnabled()).toBeTrue();
    });

    it('shows a notice that goes away by itself, and a newer one replaces it', () => {
      jasmine.clock().install();
      try {
        ui.showNotice('one');
        jasmine.clock().tick(2000);
        ui.showNotice('two');
        jasmine.clock().tick(2000);
        expect(ui.notice()).toBe('two');
        jasmine.clock().tick(600);
        expect(ui.notice()).toBeNull();
      } finally {
        jasmine.clock().uninstall();
      }
    });
  });
});
