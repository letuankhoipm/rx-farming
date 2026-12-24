import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { AdjustPanelStore, HOTKEYS_KEY, SETTINGS_KEY } from '@settings/index';
import { ADJUST_ANIMATION_MS, GameAdjustComponent } from './game-adjust.component';
import { GameAdjustModule } from './game-adjust.module';

describe('GameAdjustComponent', () => {
  let fixture: ComponentFixture<GameAdjustComponent>;
  let panel: AdjustPanelStore;
  const root = (): HTMLElement => fixture.nativeElement;
  const dialog = () => root().querySelector('.rxf--adjust');
  const tabs = () => Array.from<HTMLButtonElement>(root().querySelectorAll('[role="tab"]'));
  /** Lets the panel finish opening (one tick, then the transition). */
  const settle = () => {
    fixture.detectChanges();
    tick(20);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    localStorage.removeItem(SETTINGS_KEY);
    localStorage.removeItem(HOTKEYS_KEY);
    await TestBed.configureTestingModule({ imports: [GameAdjustModule], providers: [AdjustPanelStore] }).compileComponents();
    fixture = TestBed.createComponent(GameAdjustComponent);
    panel = TestBed.inject(AdjustPanelStore);
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.removeItem(SETTINGS_KEY);
    localStorage.removeItem(HOTKEYS_KEY);
  });

  it('draws nothing while it is closed', () => {
    expect(dialog()).toBeNull();
  });

  it('opens as a modal dialog with the title "Control panel" and a close button', fakeAsync(() => {
    panel.open();
    settle();
    expect(dialog()!.getAttribute('role')).toBe('dialog');
    expect(dialog()!.getAttribute('aria-modal')).toBe('true');
    expect(root().querySelector('.modal-title')!.textContent).toBe('Control panel');
    expect(root().querySelector('.btn-close')!.getAttribute('aria-label')).toBe('Close');
    expect(root().querySelector('.rxf--adjust-backdrop')).not.toBeNull();
    fixture.destroy();
  }));

  it('has the two tabs, "Hot Keys" then "Settings", and opens on the second', fakeAsync(() => {
    panel.open();
    settle();
    expect(tabs().map((tab) => tab.textContent!.trim())).toEqual(['Hot Keys', 'Settings']);
    expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'true']);
    expect(root().querySelector('app-game-adjust-settings')).not.toBeNull();
    expect(root().querySelector('app-game-adjust-hotkeys')).toBeNull();
    fixture.destroy();
  }));

  it('switches tab with a click', fakeAsync(() => {
    panel.open();
    settle();
    tabs()[0].click();
    fixture.detectChanges();
    expect(root().querySelector('app-game-adjust-hotkeys')).not.toBeNull();
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
    expect(root().querySelector('[role="tabpanel"]')!.getAttribute('aria-labelledby')).toBe('rxf-adjust-tab-hotkeys');
    fixture.destroy();
  }));

  it('moves between the tabs with the arrow keys, Home and End', fakeAsync(() => {
    panel.open();
    settle();
    const press = (index: number, key: string) => tabs()[index].dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    press(1, 'ArrowLeft');
    fixture.detectChanges();
    expect(panel.activeTab()).toBe('hotkeys');
    press(0, 'ArrowRight');
    fixture.detectChanges();
    expect(panel.activeTab()).toBe('settings');
    press(1, 'Home');
    expect(panel.activeTab()).toBe('hotkeys');
    press(0, 'End');
    expect(panel.activeTab()).toBe('settings');
    fixture.destroy();
  }));

  it('gives the focus to the active tab when it opens', fakeAsync(() => {
    panel.open();
    settle();
    expect(document.activeElement).toBe(tabs()[1]);
    fixture.destroy();
  }));

  it('fades and scales in: the shown class comes one tick after it is drawn', fakeAsync(() => {
    panel.open();
    fixture.detectChanges();
    expect(root().querySelector('.rxf--adjust-content')!.classList).not.toContain('rxf--adjust-shown');
    settle();
    expect(root().querySelector('.rxf--adjust-content')!.classList).toContain('rxf--adjust-shown');
    fixture.destroy();
  }));

  it('closes with the X button, and leaves the page when the animation is over', fakeAsync(() => {
    panel.open();
    settle();
    (root().querySelector('.btn-close') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(panel.isOpen()).toBeFalse();
    expect(dialog()).not.toBeNull();
    expect(root().querySelector('.rxf--adjust-content')!.classList).not.toContain('rxf--adjust-shown');
    tick(ADJUST_ANIMATION_MS + 20);
    fixture.detectChanges();
    expect(dialog()).toBeNull();
    fixture.destroy();
  }));

  it('closes when the backdrop is clicked, not when the dialog is', fakeAsync(() => {
    panel.open();
    settle();
    (root().querySelector('.modal-content') as HTMLElement).click();
    expect(panel.isOpen()).toBeTrue();
    (dialog() as HTMLElement).click();
    expect(panel.isOpen()).toBeFalse();
    tick(ADJUST_ANIMATION_MS + 20);
    fixture.destroy();
  }));

  it('opens on the settings tab again after it was closed on another', fakeAsync(() => {
    panel.open();
    settle();
    tabs()[0].click();
    panel.close();
    tick(ADJUST_ANIMATION_MS + 20);
    panel.open();
    settle();
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
    fixture.destroy();
  }));

  it('gives the focus back to where it was when it closes', fakeAsync(() => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    panel.open();
    settle();
    panel.close();
    tick(ADJUST_ANIMATION_MS + 20);
    expect(document.activeElement).toBe(outside);
    outside.remove();
    fixture.destroy();
  }));
});
