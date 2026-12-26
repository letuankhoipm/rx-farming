import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HudResourcesComponent } from './hud-resources.component';
import { HudResourcesModule } from './hud-resources.module';
import { PlayerHudState } from '@state/player/player-hud-state';

describe('HudResourcesComponent', () => {
  const DEFAULT_AVATAR = '/assets/characters/c.png';
  const STATE: PlayerHudState = { name: 'An', avatarUrl: '/assets/tree/corn.png', level: 5, xp: 125, xpToNext: 500, gold: 12, silver: 1250 };

  let fixture: ComponentFixture<HudResourcesComponent>;
  let el: HTMLElement;

  const render = (changes: Partial<PlayerHudState> = {}): void => {
    fixture.componentRef.setInput('state', { ...STATE, ...changes });
    fixture.detectChanges();
  };
  const find = <T extends HTMLElement>(selector: string): T => el.querySelector<T>(selector)!;
  const avatar = (): HTMLImageElement => find('.rxf--hud-avatar');
  const bar = (): HTMLElement => find('[role=progressbar]');
  const fillWidth = (): string => find('.rxf--xp-fill').style.width;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HudResourcesModule] }).compileComponents();
    fixture = TestBed.createComponent(HudResourcesComponent);
    el = fixture.nativeElement;
  });

  it('shows the avatar, name, level, XP, gold and silver', () => {
    render();
    expect(avatar().getAttribute('src')).toBe('/assets/tree/corn.png');
    expect(avatar().alt).toBe('Avatar of An');
    expect(find('.rxf--hud-name').textContent).toBe('An');
    expect(find('.rxf--hud-level').textContent).toBe('Lv. 5');
    expect(find('.rxf--xp-text').textContent).toBe('125 / 500');
    const currencies = Array.from(el.querySelectorAll('app-hud-currency'));
    expect(currencies.map((c) => c.getAttribute('aria-label'))).toEqual(['12 Aureus', '1.250 Denarius']);
    expect(currencies.map((c) => c.textContent)).toEqual(['12', '1,25K']);
  });

  it('shows a default name when the name is empty', () => {
    ['', '   ', undefined as unknown as string].forEach((name) => {
      render({ name });
      expect(find('.rxf--hud-name').textContent).toBe('Farmer');
    });
  });

  it('cuts a very long name with an ellipsis and keeps all of it in the tooltip', () => {
    const name = 'Nguyễn '.repeat(20).trim();
    render({ name });
    const label = find('.rxf--hud-name');
    expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
    expect(getComputedStyle(label).textOverflow).toBe('ellipsis');
    expect(label.title).toBe(name);
  });

  it('shows the default avatar when there is none', () => {
    render({ avatarUrl: '' });
    expect(avatar().getAttribute('src')).toBe(DEFAULT_AVATAR);
  });

  it('shows the default avatar when the avatar cannot be loaded, and tries the next one', () => {
    render();
    avatar().dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(avatar().getAttribute('src')).toBe(DEFAULT_AVATAR);

    render({ avatarUrl: '/assets/tree/rice.png' });
    expect(avatar().getAttribute('src')).toBe('/assets/tree/rice.png');
  });

  it('updates when the state changes', () => {
    render();
    render({ name: 'Binh', level: 6, xp: 450, gold: 13, silver: 3_400_000 });
    expect(find('.rxf--hud-name').textContent).toBe('Binh');
    expect(find('.rxf--hud-level').textContent).toBe('Lv. 6');
    expect(fillWidth()).toBe('90%');
    expect(bar().getAttribute('aria-valuenow')).toBe('90');
    expect(Array.from(el.querySelectorAll('.rxf--currency-amount')).map((a) => a.textContent)).toEqual(['13', '3,4M']);
  });

  it('lets clicks through to the map, except on the parts with a tooltip', () => {
    render();
    expect(getComputedStyle(el).pointerEvents).toBe('none');
    expect(getComputedStyle(find('.rxf--hud-profile')).pointerEvents).toBe('none');
    ['.rxf--hud-name', '[role=progressbar]', 'app-hud-currency'].forEach((selector) =>
      expect(getComputedStyle(find(selector)).pointerEvents).toBe('auto'),
    );
  });
});
