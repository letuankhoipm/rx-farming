import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HotkeyStore, HOTKEYS_KEY } from '@settings/index';

import { ToolbarComponent } from './toolbar.component';

describe('ToolbarComponent', () => {
  afterEach(() => localStorage.removeItem(HOTKEYS_KEY));

  let component: ToolbarComponent;
  let fixture: ComponentFixture<ToolbarComponent>;

  beforeEach(async () => {
    localStorage.removeItem(HOTKEYS_KEY);
    await TestBed.configureTestingModule({
      declarations: [ ToolbarComponent ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ToolbarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const buttons = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('button'));
  const byLabel = (label: string) => buttons().find((b) => b.getAttribute('aria-label') === label)!;
  const LABELS = ['Seeding', 'Harvesting', 'Remove', 'Store', 'Warehouse', 'Cursor', 'Inventory', 'Catalogue'];

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders eight buttons, one per tool, in order', () => {
    expect(buttons().map((b) => b.getAttribute('aria-label'))).toEqual(LABELS);
  });

  it('has no watering button: crops are watered automatically', () => {
    expect(fixture.nativeElement.textContent).not.toMatch(/water/i);
  });

  it('renders no visible text label in any button', () => {
    for (const button of buttons()) {
      const text = Array.from(button.children)
        .filter((child) => !child.classList.contains('rxf--tool-key') && !child.classList.contains('rxf--tool-count'))
        .map((child) => child.textContent?.trim())
        .join('');
      expect(text).toBe('');
    }
  });

  it('gives each button its own icon with the expected asset path, decorative for screen readers', () => {
    const sources = buttons().map((b) => b.querySelector('img')!.getAttribute('src'));
    expect(sources).toEqual(
      ['seeding', 'harvesting', 'remove', 'store', 'warehouse', 'cursor', 'inventory', 'catalogue'].map((name) => `/assets/icons/toolbar/tool-${name}.svg`),
    );
    for (const img of Array.from<HTMLImageElement>(fixture.nativeElement.querySelectorAll('img'))) {
      expect(img.getAttribute('alt')).toBe('');
      expect(img.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('gives each button the right aria-label and title', () => {
    expect(buttons().map((b) => b.title)).toEqual(LABELS);
    expect(buttons().map((b) => b.getAttribute('aria-label'))).toEqual(LABELS);
  });

  it('shows the number badges 1-8', () => {
    const badges = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.rxf--tool-key')).map((e) => e.textContent?.trim());
    expect(badges).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
  });

  it('marks the selected tool with the active class and aria-pressed="true"', () => {
    expect(byLabel('Cursor').classList).not.toContain('rxf--tool-active');
    expect(byLabel('Cursor').getAttribute('aria-pressed')).toBe('false');
    fixture.componentRef.setInput('cursor', true);
    fixture.detectChanges();
    expect(byLabel('Cursor').classList).toContain('rxf--tool-active');
    expect(byLabel('Cursor').getAttribute('aria-pressed')).toBe('true');
    expect(byLabel('Remove').classList).not.toContain('rxf--tool-active');

    fixture.componentRef.setInput('removing', true);
    fixture.detectChanges();
    expect(byLabel('Remove').classList).toContain('rxf--tool-active');
    expect(byLabel('Remove').getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps aria-pressed off the tools that are not switches', () => {
    expect(byLabel('Seeding').hasAttribute('aria-pressed')).toBeFalse();
  });

  it('emits $seeding when the Seeding button is clicked', () => {
    let emitted: boolean | undefined;
    component.$seeding.subscribe((v) => (emitted = v));
    byLabel('Seeding').click();
    expect(emitted).toBeTrue();
  });

  it('emits $harvesting when the Harvesting button is clicked', () => {
    let emitted = false;
    component.$harvesting.subscribe((v) => (emitted = v));
    byLabel('Harvesting').click();
    expect(emitted).toBeTrue();
  });

  it('toggles the remove tool and shows whether it is on', () => {
    const emitted: boolean[] = [];
    component.$remove.subscribe((v) => emitted.push(v));
    const button = byLabel('Remove');
    button.click();
    fixture.componentRef.setInput('removing', true);
    fixture.detectChanges();
    button.click();
    expect(emitted).toEqual([true, false]);
  });

  it('puts the tools away with the Cursor button', () => {
    let emitted = false;
    component.$cursor.subscribe((v) => (emitted = v));
    byLabel('Cursor').click();
    expect(emitted).toBeTrue();
  });

  it('does nothing yet for the Store button', () => {
    expect(() => byLabel('Store').click()).not.toThrow();
  });

  describe('number keys', () => {
    let clicked: string[];
    const press = (code: string, init: KeyboardEventInit = {}) => document.dispatchEvent(new KeyboardEvent('keydown', { code, ...init }));

    beforeEach(() => {
      clicked = [];
      const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button'));
      buttons.forEach((button) => button.addEventListener('click', () => clicked.push(button.getAttribute('aria-keyshortcuts')!)));
    });

    it('press the tool at that position, on the number row and the numpad', () => {
      for (let n = 1; n <= 8; n++) press(`Digit${n}`);
      press('Numpad3');
      expect(clicked).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '3']);
    });

    it('do nothing for a position without a tool, or for 0', () => {
      for (const code of ['Digit9', 'Digit0', 'KeyA']) press(code);
      expect(clicked).toEqual([]);
    });

    it('ignore a held key and browser shortcuts such as Cmd+1', () => {
      press('Digit1', { repeat: true });
      press('Digit1', { metaKey: true });
      press('Digit1', { ctrlKey: true });
      press('Digit1', { altKey: true });
      expect(clicked).toEqual([]);
    });

    it('follow the keys the player chose: the new key presses the tool, the badge shows it and the old key does nothing', () => {
      TestBed.inject(HotkeyStore).rebind('tool.seeding', 'KeyQ');
      fixture.detectChanges();
      press('KeyQ');
      press('Digit1');
      expect(clicked).toEqual(['Q']);
      expect(fixture.nativeElement.querySelector('.rxf--tool-key').textContent.trim()).toBe('Q');
    });

    it('are off while a dialog is open', () => {
      fixture.componentRef.setInput('shortcutsEnabled', false);
      press('Digit1');
      expect(clicked).toEqual([]);
    });
  });

  it('opens the warehouse and shows how many items are in stock', () => {
    const button = byLabel('Warehouse');
    expect(button.querySelector('.rxf--tool-count')).toBeNull();
    fixture.componentRef.setInput('warehouseCount', 12);
    fixture.detectChanges();
    expect(button.querySelector('.rxf--tool-count')!.textContent).toBe('12');

    let emitted = false;
    component.$warehouse.subscribe((v) => (emitted = v));
    button.click();
    expect(emitted).toBeTrue();
  });

  describe('inventory', () => {
    it('asks to open or close the inventory when the Inventory button is pressed', () => {
      const asked = jasmine.createSpy('inventory');
      component.$inventory.subscribe(asked);
      byLabel('Inventory').click();
      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('shows how many fertilizer and pesticide units are in stock, and no badge when there are none', () => {
      const button = byLabel('Inventory');
      expect(button.querySelector('.rxf--tool-count')).toBeNull();
      fixture.componentRef.setInput('inventoryCount', 4);
      fixture.detectChanges();
      expect(button.querySelector('.rxf--tool-count')!.textContent).toBe('4');
      fixture.componentRef.setInput('inventoryCount', 1200);
      fixture.detectChanges();
      expect(button.querySelector('.rxf--tool-count')!.textContent).toBe('999+');
    });

    it('keeps the two badges apart: produce on Warehouse, supplies on Inventory', () => {
      fixture.componentRef.setInput('warehouseCount', 12);
      fixture.componentRef.setInput('inventoryCount', 3);
      fixture.detectChanges();
      expect(byLabel('Warehouse').querySelector('.rxf--tool-count')!.textContent).toBe('12');
      expect(byLabel('Inventory').querySelector('.rxf--tool-count')!.textContent).toBe('3');
    });

    it('shows Inventory as the tool in hand while it is open or holds a supply', () => {
      expect(byLabel('Inventory').classList).not.toContain('rxf--tool-active');
      fixture.componentRef.setInput('inventoryActive', true);
      fixture.detectChanges();
      expect(byLabel('Inventory').classList).toContain('rxf--tool-active');
    });
  });

  describe('catalogue', () => {
    it('asks to open or close the catalogue when the Catalogue button is pressed', () => {
      const asked = jasmine.createSpy('catalogue');
      component.$catalogue.subscribe(asked);
      byLabel('Catalogue').click();
      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('presses the Catalogue button with key 8', () => {
      const asked = jasmine.createSpy('catalogue');
      component.$catalogue.subscribe(asked);
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit8' }));
      expect(asked).toHaveBeenCalledTimes(1);
      expect(byLabel('Catalogue').getAttribute('aria-keyshortcuts')).toBe('8');
    });

    it('shows whether the catalogue is open with the active look and aria-pressed', () => {
      expect(byLabel('Catalogue').getAttribute('aria-pressed')).toBe('false');
      fixture.componentRef.setInput('catalogueOpen', true);
      fixture.detectChanges();
      expect(byLabel('Catalogue').classList).toContain('rxf--tool-active');
      expect(byLabel('Catalogue').getAttribute('aria-pressed')).toBe('true');
    });

    it('waits while the shop is open', () => {
      fixture.componentRef.setInput('shopOpen', true);
      fixture.detectChanges();
      expect(byLabel('Catalogue').disabled).toBeTrue();
    });
  });

  describe('harvest sub-tools', () => {
    const subTools = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('.rxf--subtool'));
    const show = (tool: 'single' | 'area' = 'single') => {
      fixture.componentRef.setInput('harvesting', true);
      fixture.componentRef.setInput('harvestTool', tool);
      fixture.detectChanges();
    };

    it('shows no HUD until the harvest tool is in hand', () => {
      expect(subTools().length).toBe(0);
      show();
      expect(subTools().length).toBe(3);
      fixture.componentRef.setInput('harvesting', false);
      fixture.detectChanges();
      expect(subTools().length).toBe(0);
    });

    it('puts the HUD directly above the toolbar and marks Harvesting as the tool in hand', () => {
      show();
      const hud = fixture.nativeElement.querySelector('.rxf--subtools') as HTMLElement;
      expect(hud.nextElementSibling?.classList).toContain('rxf--toolbar-panel');
      expect(byLabel('Harvesting').classList).toContain('rxf--tool-active');
    });

    it('gives each sub-tool an icon, a tooltip and an accessible name', () => {
      show();
      expect(subTools().map((b) => b.title)).toEqual(['Harvest one crop', 'Sickle: drag to harvest an area', 'Harvest all ripe crops']);
      expect(subTools().map((b) => b.getAttribute('aria-label'))).toEqual(subTools().map((b) => b.title));
      expect(subTools().map((b) => b.querySelector('img')!.getAttribute('src'))).toEqual(
        ['single', 'area', 'all'].map((name) => `/assets/icons/toolbar/harvest-${name}.svg`),
      );
    });

    it('highlights the selected sub-tool and moves the highlight when it changes', () => {
      show('single');
      expect(subTools().map((b) => b.classList.contains('rxf--tool-active'))).toEqual([true, false, false]);
      expect(subTools().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', null]);
      show('area');
      expect(subTools().map((b) => b.classList.contains('rxf--tool-active'))).toEqual([false, true, false]);
    });

    it('asks for the sub-tool that was pressed', () => {
      show();
      const picked: string[] = [];
      component.$harvestTool.subscribe((t) => picked.push(t));
      subTools()[1].click();
      subTools()[0].click();
      expect(picked).toEqual(['area', 'single']);
    });

    it('runs harvest all as an action: it never becomes the highlighted sub-tool', () => {
      show('area');
      let runs = 0;
      const picked: string[] = [];
      component.$harvestAll.subscribe(() => runs++);
      component.$harvestTool.subscribe((t) => picked.push(t));
      subTools()[2].click();
      expect(runs).toBe(1);
      expect(picked).toEqual([]);
      expect(subTools()[2].classList).not.toContain('rxf--tool-active');
      expect(subTools()[1].classList).toContain('rxf--tool-active');
    });
  });

  describe('remove sub-tools', () => {
    const subTools = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('.rxf--subtool'));
    const show = (tool: 'single' | 'area' = 'single') => {
      fixture.componentRef.setInput('removing', true);
      fixture.componentRef.setInput('removeTool', tool);
      fixture.detectChanges();
    };

    it('shows the HUD above the toolbar only while the remove tool is on', () => {
      expect(subTools().length).toBe(0);
      show();
      expect(subTools().length).toBe(3);
      expect((fixture.nativeElement.querySelector('.rxf--subtools') as HTMLElement).getAttribute('aria-label')).toBe('Remove tools');
      fixture.componentRef.setInput('removing', false);
      fixture.detectChanges();
      expect(subTools().length).toBe(0);
    });

    it('gives each sub-tool an icon, a tooltip and an accessible name', () => {
      show();
      expect(subTools().map((b) => b.title)).toEqual(['Remove one plant', 'Shovel: drag to remove an area', 'Remove all plants']);
      expect(subTools().map((b) => b.getAttribute('aria-label'))).toEqual(subTools().map((b) => b.title));
      expect(subTools().map((b) => b.querySelector('img')!.getAttribute('src'))).toEqual(
        ['single', 'area', 'all'].map((name) => `/assets/icons/toolbar/remove-${name}.svg`),
      );
    });

    it('highlights the sub-tool in hand', () => {
      show('single');
      expect(subTools().map((b) => b.classList.contains('rxf--tool-active'))).toEqual([true, false, false]);
      show('area');
      expect(subTools().map((b) => b.classList.contains('rxf--tool-active'))).toEqual([false, true, false]);
    });

    it('asks for the sub-tool pressed, and runs "remove all" as an action', () => {
      show('area');
      const picked: string[] = [];
      let all = 0;
      component.$removeTool.subscribe((t) => picked.push(t));
      component.$removeAll.subscribe(() => all++);
      component.$harvestTool.subscribe(() => fail('harvest sub-tool emitted'));
      subTools()[0].click();
      subTools()[2].click();
      expect(picked).toEqual(['single']);
      expect(all).toBe(1);
      expect(subTools()[2].classList).not.toContain('rxf--tool-active');
    });

    it('shows the harvest HUD, not the remove one, when only harvesting is on', () => {
      fixture.componentRef.setInput('harvesting', true);
      fixture.detectChanges();
      expect((fixture.nativeElement.querySelector('.rxf--subtools') as HTMLElement).getAttribute('aria-label')).toBe('Harvest tools');
    });
  });

  describe('shop', () => {
    const key4 = (target?: EventTarget) => {
      const event = new KeyboardEvent('keydown', { code: 'Digit4', bubbles: true });
      (target ?? document.body).dispatchEvent(event);
    };

    it('asks to open or close the shop when the Store button is pressed', () => {
      const asked = jasmine.createSpy('shop');
      component.$shop.subscribe(asked);
      byLabel('Store').click();
      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('asks the same with the key 4', () => {
      const asked = jasmine.createSpy('shop');
      component.$shop.subscribe(asked);
      key4();
      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('ignores the key 4 while the cursor is in an input field', () => {
      const asked = jasmine.createSpy('shop');
      component.$shop.subscribe(asked);
      const input = document.createElement('input');
      document.body.appendChild(input);
      key4(input);
      input.remove();
      expect(asked).not.toHaveBeenCalled();
    });

    it('shows Store as pressed and puts the other tools aside while the shop is open', () => {
      fixture.componentRef.setInput('shopOpen', true);
      fixture.detectChanges();
      expect(byLabel('Store').getAttribute('aria-pressed')).toBe('true');
      expect(byLabel('Store').disabled).toBeFalse();
      expect(byLabel('Seeding').disabled).toBeTrue();
      expect(byLabel('Cursor').disabled).toBeTrue();
    });
  });
});
