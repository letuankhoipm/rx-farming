import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HotkeyStore, HOTKEYS_KEY, SETTINGS_KEY } from '@settings/index';
import { GameAdjustHotkeysComponent } from './game-adjust-hotkeys.component';

describe('GameAdjustHotkeysComponent', () => {
  let fixture: ComponentFixture<GameAdjustHotkeysComponent>;
  let hotkeys: HotkeyStore;
  const root = (): HTMLElement => fixture.nativeElement;
  const rows = () => Array.from(root().querySelectorAll('tbody tr')).map((row) => [row.querySelector('th')!.textContent!.trim(), row.querySelector('td')!.textContent!.trim()]);
  const cap = (label: string) => Array.from<HTMLButtonElement>(root().querySelectorAll('button.rxf--keycap')).find((b) => b.getAttribute('aria-label')!.startsWith(label))!;
  const press = (code: string): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
    document.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  };

  beforeEach(async () => {
    localStorage.removeItem(HOTKEYS_KEY);
    localStorage.removeItem(SETTINGS_KEY);
    await TestBed.configureTestingModule({ declarations: [GameAdjustHotkeysComponent] }).compileComponents();
    fixture = TestBed.createComponent(GameAdjustHotkeysComponent);
    hotkeys = TestBed.inject(HotkeyStore);
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.removeItem(HOTKEYS_KEY);
    localStorage.removeItem(SETTINGS_KEY);
  });

  it('lists the actions in two columns, Action and Key', () => {
    expect(Array.from(root().querySelectorAll('thead th')).map((th) => th.textContent!.trim())).toEqual(['Action', 'Key']);
    expect(rows()).toContain(['Move the view up', 'W']);
    expect(rows()).toContain(['Seeding', '1']);
    expect(rows()).toContain(['Open the warehouse', '5']);
    expect(rows()).toContain(['Use the tool', 'Left click']);
    expect(rows()).toContain(['Open the control panel', 'Esc']);
  });

  it('shows the keys that cannot change as plain text, not buttons', () => {
    expect(root().querySelectorAll('.rxf--keycap-fixed').length).toBe(2);
    expect(Array.from<HTMLElement>(root().querySelectorAll('.rxf--keycap-fixed')).every((el) => el.tagName === 'SPAN')).toBeTrue();
  });

  it('waits for a key after a key cap is clicked, then binds it', () => {
    cap('Move the view up').click();
    fixture.detectChanges();
    expect(cap('Move the view up').textContent!.trim()).toBe('Press a key…');
    const event = press('ArrowUp');
    expect(event.defaultPrevented).toBeTrue();
    expect(hotkeys.codeOf('panUp')).toBe('ArrowUp');
    expect(cap('Move the view up').textContent!.trim()).toBe('↑');
    expect(hotkeys.rebinding()).toBeNull();
  });

  it('warns about a key that another action has, keeps waiting, and takes a free key after that', () => {
    cap('Move the view up').click();
    press('KeyS');
    const alert = root().querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('S');
    expect(alert.textContent).toContain('Move the view down');
    expect(hotkeys.codeOf('panUp')).toBe('KeyW');
    expect(hotkeys.rebinding()).toBe('panUp');
    press('KeyI');
    expect(hotkeys.codeOf('panUp')).toBe('KeyI');
    expect(root().querySelector('[role="alert"]')).toBeNull();
  });

  it('cancels with Esc, and the key does not reach anyone else', () => {
    cap('Seeding').click();
    const spy = jasmine.createSpy('other');
    document.addEventListener('keydown', spy);
    const event = press('Escape');
    document.removeEventListener('keydown', spy);
    expect(hotkeys.rebinding()).toBeNull();
    expect(hotkeys.codeOf('tool.seeding')).toBe('Digit1');
    expect(event.defaultPrevented).toBeTrue();
    expect(spy).not.toHaveBeenCalled();
  });

  it('does not take a modifier key alone', () => {
    cap('Seeding').click();
    press('ShiftLeft');
    expect(hotkeys.rebinding()).toBe('tool.seeding');
    expect(hotkeys.codeOf('tool.seeding')).toBe('Digit1');
  });

  it('leaves Tab alone, and gives up the rebind', () => {
    cap('Seeding').click();
    const event = press('Tab');
    expect(event.defaultPrevented).toBeFalse();
    expect(hotkeys.rebinding()).toBeNull();
  });

  it('gives up the rebind when the key cap loses the focus', () => {
    cap('Seeding').click();
    cap('Seeding').dispatchEvent(new Event('blur'));
    expect(hotkeys.rebinding()).toBeNull();
  });

  it('ignores keys while nothing waits for one', () => {
    const event = press('KeyQ');
    expect(event.defaultPrevented).toBeFalse();
    expect(hotkeys.codeOf('panUp')).toBe('KeyW');
  });

  it('restores the defaults with its button', () => {
    hotkeys.rebind('panUp', 'ArrowUp');
    fixture.detectChanges();
    (Array.from(root().querySelectorAll('button.btn-light')).find((b) => b.textContent!.includes('Restore defaults')) as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(hotkeys.codeOf('panUp')).toBe('KeyW');
    expect(rows()).toContain(['Move the view up', 'W']);
  });
});
