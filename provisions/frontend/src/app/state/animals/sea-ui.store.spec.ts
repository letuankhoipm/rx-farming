import { SeaUiStore } from './sea-ui.store';

describe('SeaUiStore', () => {
  let ui: SeaUiStore;

  beforeEach(() => (ui = new SeaUiStore()));

  it('starts with no tool in hand, nothing picked and nothing open', () => {
    expect(ui.tool()).toBeNull();
    expect(ui.selected()).toBeNull();
    expect(ui.dialog()).toBeNull();
    expect(ui.underwater()).toBeNull();
    expect(ui.covered()).toBeFalse();
  });

  it('puts a tool in hand, and the same tool again puts it away', () => {
    ui.toggleTool('feed');
    expect(ui.tool()).toBe('feed');
    ui.toggleTool('harvest');
    expect(ui.tool()).toBe('harvest');
    ui.toggleTool('harvest');
    expect(ui.tool()).toBeNull();
  });

  it('puts the Care tool in hand with what it does', () => {
    ui.setCare('shelter');
    expect(ui.tool()).toBe('care');
    expect(ui.careTool()).toBe('shelter');
  });

  it('keeps the species to stock and a whole count of at least one per tile', () => {
    ui.chooseStock('mud_crab', 0);
    expect(ui.stockSpecies()).toBe('mud_crab');
    expect(ui.stockCount()).toBe(1);
    ui.chooseStock('mud_crab', 6.7);
    expect(ui.stockCount()).toBe(6);
  });

  it('keeps the tile to stock only for the Seed Stock dialog, and forgets it on close', () => {
    ui.openDialog('stock', 4);
    expect(ui.stockTarget()).toBe(4);
    ui.openDialog('tank', 4);
    expect(ui.stockTarget()).toBeNull();
    ui.openDialog('stock', 2);
    ui.closeDialog();
    expect(ui.dialog()).toBeNull();
    expect(ui.stockTarget()).toBeNull();
  });

  it('picks the tile it opens underwater, and counts dialogs and the Underwater View as covering the sea', () => {
    ui.openUnderwater(7);
    expect(ui.selected()).toBe(7);
    expect(ui.covered()).toBeTrue();
    ui.closeUnderwater();
    expect(ui.covered()).toBeFalse();
    expect(ui.selected()).toBe(7);
    ui.openDialog('inventory');
    expect(ui.covered()).toBeTrue();
  });

  it('shows and hides the dev panel, hidden at first', () => {
    expect(ui.devOpen()).toBeFalse();
    ui.toggleDev();
    expect(ui.devOpen()).toBeTrue();
    ui.toggleDev();
    expect(ui.devOpen()).toBeFalse();
  });
});
