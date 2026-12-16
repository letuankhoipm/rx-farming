import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ToolbarComponent } from './toolbar.component';

describe('ToolbarComponent', () => {
  let component: ToolbarComponent;
  let fixture: ComponentFixture<ToolbarComponent>;

  beforeEach(async () => {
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
  const LABELS = ['Seeding', 'Harvesting', 'Remove', 'Store', 'Warehouse', 'Cursor'];

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders six buttons, one per tool, in order', () => {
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
      ['seeding', 'harvesting', 'remove', 'store', 'warehouse', 'cursor'].map((name) => `/assets/icons/toolbar/tool-${name}.svg`),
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

  it('shows the number badges 1-6', () => {
    const badges = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.rxf--tool-key')).map((e) => e.textContent?.trim());
    expect(badges).toEqual(['1', '2', '3', '4', '5', '6']);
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
      for (let n = 1; n <= 6; n++) press(`Digit${n}`);
      press('Numpad3');
      expect(clicked).toEqual(['1', '2', '3', '4', '5', '6', '3']);
    });

    it('do nothing for a position without a tool, or for 0', () => {
      for (const code of ['Digit7', 'Digit9', 'Digit0', 'KeyA']) press(code);
      expect(clicked).toEqual([]);
    });

    it('ignore a held key and browser shortcuts such as Cmd+1', () => {
      press('Digit1', { repeat: true });
      press('Digit1', { metaKey: true });
      press('Digit1', { ctrlKey: true });
      press('Digit1', { altKey: true });
      expect(clicked).toEqual([]);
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
});
