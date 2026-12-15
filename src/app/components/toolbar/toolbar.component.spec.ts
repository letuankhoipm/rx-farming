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

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('has no watering button: crops are watered automatically', () => {
    expect(fixture.nativeElement.textContent).not.toMatch(/water/i);
    expect(fixture.nativeElement.querySelectorAll('button').length).toBe(6);
  });

  it('emits $seeding when the SEEDING button is clicked', () => {
    let emitted: boolean | undefined;
    component.$seeding.subscribe((v) => (emitted = v));

    const button = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('SEEDING'),
    );
    button?.click();
    expect(emitted).toBeTrue();
  });

  it('emits $harvesting when the HARVESTING button is clicked', () => {
    let emitted = false;
    component.$harvesting.subscribe((v) => (emitted = v));
    Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((b) => b.textContent?.includes('HARVESTING'))!.click();
    expect(emitted).toBeTrue();
  });

  it('toggles the remove tool and shows whether it is on', () => {
    const emitted: boolean[] = [];
    component.$remove.subscribe((v) => emitted.push(v));
    const button = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((b) => b.textContent?.includes('REMOVE'))!;
    expect(button.getAttribute('aria-pressed')).toBe('false');
    button.click();
    fixture.componentRef.setInput('removing', true);
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    expect(emitted).toEqual([true, false]);
  });

  it('puts the tools away with CURSOR and shows when it is on', () => {
    let emitted = false;
    component.$cursor.subscribe((v) => (emitted = v));
    const button = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((b) => b.textContent?.includes('CURSOR'))!;
    expect(button.getAttribute('aria-pressed')).toBe('false');
    button.click();
    expect(emitted).toBeTrue();
    fixture.componentRef.setInput('cursor', true);
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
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
    const button = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((b) => b.textContent?.includes('WAREHOUSE'))!;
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
