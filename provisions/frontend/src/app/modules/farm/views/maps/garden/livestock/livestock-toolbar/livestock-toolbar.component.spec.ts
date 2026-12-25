import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HOTKEYS_KEY } from '@settings/index';
import { PenDetailView } from '@state/index';
import { LivestockToolbarComponent } from './livestock-toolbar.component';

/** A pen picked on the map, with what it allows. */
function pen(allows: Partial<PenDetailView['allows']>): PenDetailView {
  return { allows: { buy: false, feed: false, clean: false, treat: false, collect: false, ...allows } } as PenDetailView;
}

const clearHotkeys = (): void => localStorage.removeItem(HOTKEYS_KEY);

describe('LivestockToolbarComponent', () => {
  let fixture: ComponentFixture<LivestockToolbarComponent>;
  let toolbar: LivestockToolbarComponent;

  const buttons = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('.rxf--toolbar-panel button'));
  const tool = (id: string): HTMLButtonElement => fixture.nativeElement.querySelector(`[data-tool="${id}"]`);

  beforeEach(async () => {
    clearHotkeys();
    await TestBed.configureTestingModule({ declarations: [LivestockToolbarComponent] }).compileComponents();
    fixture = TestBed.createComponent(LivestockToolbarComponent);
    toolbar = fixture.componentInstance;
    fixture.componentRef.setInput('penCount', 2);
    fixture.componentRef.setInput('cleanCost', 10);
    fixture.detectChanges();
  });

  afterEach(clearHotkeys);

  it('has the Farm Land toolbar layout and style, with the livestock tools in order and their keys', () => {
    expect(fixture.nativeElement.querySelector('.rxf--toolbar .rxf--toolbar-panel[role="toolbar"]')).not.toBeNull();
    expect(buttons().map((button) => button.getAttribute('data-tool'))).toEqual(['build', 'buy', 'feed', 'clean', 'treat', 'collect', 'barn', 'cursor']);
    expect(tool('clean').getAttribute('aria-label')).toBe('Clean (10 coins)');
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
    fixture.componentRef.setInput('dialog', 'barn');
    fixture.detectChanges();
    expect(tool('barn').classList).toContain('rxf--tool-active');
  });

  it('disables the actions that cannot be used on the pen picked', () => {
    fixture.componentRef.setInput('pen', pen({ feed: true, collect: true }));
    fixture.detectChanges();
    expect(tool('feed').disabled).toBeFalse();
    expect(tool('collect').disabled).toBeFalse();
    expect(tool('clean').disabled).toBeTrue();
    expect(tool('treat').disabled).toBeTrue();
    // Buy Animals opens the list of species, whatever the pen.
    expect(tool('buy').disabled).toBeFalse();
    expect(tool('build').disabled).toBeFalse();
  });

  it('leaves only Build, the barn and the cursor on while no pen is built', () => {
    fixture.componentRef.setInput('penCount', 0);
    fixture.detectChanges();
    expect(buttons().filter((button) => !button.disabled).map((button) => button.getAttribute('data-tool'))).toEqual(['build', 'barn', 'cursor']);
  });

  it('presses a tool with its number key, only while the shortcuts are on', () => {
    const pressed: string[] = [];
    toolbar.pressed.subscribe((id) => pressed.push(id));
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3' }));
    expect(pressed).toEqual(['feed']);
    fixture.componentRef.setInput('shortcutsEnabled', false);
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3' }));
    expect(pressed).toEqual(['feed']);
  });

  it('shows how many units the barn holds', () => {
    fixture.componentRef.setInput('barnCount', 42);
    fixture.detectChanges();
    expect(tool('barn').querySelector('.rxf--tool-count')?.textContent?.trim()).toBe('42');
  });
});
