import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeaFarmStore } from '@state/index';
import { clearHotkeys, MINUTE, richPlayer, seaProviders, stockShrimp, T0, TestClock } from '../testing/sea-bay-test-kit';
import { SeaToolbarComponent } from './sea-toolbar.component';

describe('SeaToolbarComponent', () => {
  let fixture: ComponentFixture<SeaToolbarComponent>;
  let toolbar: SeaToolbarComponent;
  let sea: SeaFarmStore;
  let clock: TestClock;

  const buttons = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('.rxf--toolbar-panel button'));
  const tool = (id: string): HTMLButtonElement => fixture.nativeElement.querySelector(`[data-tool="${id}"]`);

  beforeEach(async () => {
    clearHotkeys();
    clock = { now: T0 };
    await TestBed.configureTestingModule({ declarations: [SeaToolbarComponent], providers: seaProviders(clock) }).compileComponents();
    sea = TestBed.inject(SeaFarmStore);
    richPlayer();
    fixture = TestBed.createComponent(SeaToolbarComponent);
    toolbar = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(clearHotkeys);

  it('has the Farm Land toolbar layout and style, with the sea tools in order and their keys', () => {
    expect(fixture.nativeElement.querySelector('.rxf--toolbar .rxf--toolbar-panel[role="toolbar"]')).not.toBeNull();
    expect(buttons().map((button) => button.getAttribute('aria-label'))).toEqual([
      'Seed stock',
      'Feed',
      'Harvest',
      'Aqua Store',
      'Holding tank',
      'Care',
      'Inventory',
      'Cursor',
    ]);
    expect(buttons().map((button) => button.querySelector('.rxf--tool-key')?.textContent?.trim())).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(buttons().every((button) => button.classList.contains('rxf--tool'))).toBeTrue();
  });

  it('highlights the tool in hand, and the cursor when nothing is in hand', () => {
    expect(tool('cursor').classList).toContain('rxf--tool-active');
    fixture.componentRef.setInput('tool', 'feed');
    fixture.detectChanges();
    expect(tool('feed').classList).toContain('rxf--tool-active');
    expect(tool('feed').getAttribute('aria-pressed')).toBe('true');
    expect(tool('cursor').classList).not.toContain('rxf--tool-active');
    fixture.componentRef.setInput('tool', null);
    fixture.componentRef.setInput('dialog', 'tank');
    fixture.detectChanges();
    expect(tool('tank').classList).toContain('rxf--tool-active');
  });

  it('disables the actions that cannot be used on the tile picked', () => {
    fixture.componentRef.setInput('tile', sea.tiles().find((view) => view.status === 'empty')!);
    fixture.detectChanges();
    expect(tool('feed').disabled).toBeTrue();
    expect(tool('harvest').disabled).toBeTrue();
    // An empty tile can still be cleaned or fitted with gear.
    expect(tool('care').disabled).toBeFalse();
    expect(tool('stock').disabled).toBeFalse();
    expect(tool('tank').disabled).toBeFalse();
    fixture.componentRef.setInput('tile', sea.tiles().find((view) => !view.built)!);
    fixture.detectChanges();
    // A locked tile takes nothing but building: picking it with Seed Stock offers to build it first.
    expect(tool('feed').disabled).toBeTrue();
    expect(tool('care').disabled).toBeTrue();
    expect(tool('stock').disabled).toBeFalse();
  });

  it('keeps on a tool the tile allows, even when the player lacks the supplies', () => {
    // Sea bass eat fish pellets, which the starter supplies do not have.
    const index = sea.tiles().find((view) => view.status === 'empty')!.index;
    sea.buyJuveniles('sea_bass');
    sea.stock(index, 'sea_bass', 20);
    clock.now += 7 * MINUTE;
    sea.tick();
    expect(sea.tile(index)!.hungry).toBeTrue();
    expect(sea.tile(index)!.feedOwned).toBe(0);
    fixture.componentRef.setInput('tile', sea.tile(index));
    fixture.detectChanges();
    expect(tool('feed').disabled).toBeFalse();
    expect(tool('care').disabled).toBeFalse();
  });

  it('shows the Care sub-tools while Care is in hand, each off when the tile does not need it', () => {
    expect(fixture.nativeElement.querySelector('.rxf--subtools')).toBeNull();
    fixture.componentRef.setInput('tool', 'care');
    fixture.componentRef.setInput('tile', sea.tile(stockShrimp(sea))!);
    fixture.detectChanges();
    const subs: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.rxf--subtool'));
    expect(subs.map((button) => button.getAttribute('aria-label'))).toEqual(['Clean the water (0 coins)', 'Treat disease', 'Install shelter pipes', 'Install an aerator']);
    expect(subs[1].disabled).toBeTrue();
    expect(subs[2].disabled).toBeFalse();
    spyOn(toolbar.care, 'emit');
    subs[2].click();
    expect(toolbar.care.emit).toHaveBeenCalledWith('shelter');
  });

  it('shows what is in the inventory and the tank on their buttons', () => {
    fixture.componentRef.setInput('inventoryCount', 30);
    fixture.componentRef.setInput('tankCount', 1200);
    fixture.detectChanges();
    expect(tool('inventory').querySelector('.rxf--tool-count')?.textContent).toBe('30');
    expect(tool('tank').querySelector('.rxf--tool-count')?.textContent).toBe('999+');
  });

  it('presses a tool with its key, and not while the sea is covered', () => {
    spyOn(toolbar.pressed, 'emit');
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3' }));
    expect(toolbar.pressed.emit).toHaveBeenCalledWith('harvest');
    fixture.componentRef.setInput('shortcutsEnabled', false);
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' }));
    expect(toolbar.pressed.emit).toHaveBeenCalledTimes(1);
  });

  it('opens the Aqua Store with the key of the farm Store', () => {
    spyOn(toolbar.pressed, 'emit');
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit4' }));
    expect(toolbar.pressed.emit).toHaveBeenCalledWith('store');
    expect(tool('store').querySelector('img')?.getAttribute('src')).toBe('/assets/icons/toolbar/tool-store.svg');
  });

  it('rises above the open Aqua Store with only its Store button on, as over the farm Store', () => {
    fixture.componentRef.setInput('dialog', 'store');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.rxf--toolbar').classList).toContain('rxf--toolbar-over-shop');
    expect(tool('store').classList).toContain('rxf--tool-active');
    expect(tool('store').disabled).toBeFalse();
    expect(buttons().filter((button) => button.disabled).length).toBe(7);
  });
});
