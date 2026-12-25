import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SettingsStore, SETTINGS_KEY } from '@settings/index';
import { GameAdjustSettingsComponent } from './game-adjust-settings.component';

describe('GameAdjustSettingsComponent', () => {
  let fixture: ComponentFixture<GameAdjustSettingsComponent>;
  let settings: SettingsStore;
  const root = (): HTMLElement => fixture.nativeElement;
  const slider = (id: string) => root().querySelector(`#rxf-setting-${id}`) as HTMLInputElement;
  const select = (id: string) => root().querySelector(`#rxf-setting-${id}`) as HTMLSelectElement;
  const button = (text: string) => Array.from<HTMLButtonElement>(root().querySelectorAll('button')).find((b) => b.textContent!.includes(text))!;

  beforeEach(async () => {
    localStorage.removeItem(SETTINGS_KEY);
    await TestBed.configureTestingModule({ declarations: [GameAdjustSettingsComponent] }).compileComponents();
    fixture = TestBed.createComponent(GameAdjustSettingsComponent);
    settings = TestBed.inject(SettingsStore);
    fixture.detectChanges();
  });

  afterEach(() => localStorage.removeItem(SETTINGS_KEY));

  it('has three volume sliders from 0 to 100 and three lists', () => {
    for (const id of ['masterVolume', 'musicVolume', 'effectsVolume']) {
      expect(slider(id).type).toBe('range');
      expect(slider(id).min).toBe('0');
      expect(slider(id).max).toBe('100');
      expect(slider(id).value).toBe('100');
    }
    expect(['displayMode', 'resolution', 'language'].every((id) => select(id).tagName === 'SELECT')).toBeTrue();
    expect(Array.from(root().querySelectorAll('label')).map((l) => l.textContent!.trim())).toEqual([
      'Master volume',
      'Background sound',
      'Sound effects',
      'Display mode',
      'Resolution',
      'Effects quality',
      'Language',
    ]);
  });

  it('offers English and Vietnamese, each named in itself', () => {
    expect(Array.from(select('language').options).map((o) => o.textContent!.trim())).toEqual(['English', 'Tiếng Việt']);
  });

  it('offers windowed and full screen, and a list of resolutions', () => {
    const texts = (id: string) => Array.from(select(id).options).map((o) => o.textContent!.trim());
    expect(texts('displayMode')).toEqual(['Windowed', 'Full screen']);
    expect(texts('resolution')).toEqual(['Auto (screen)', '1280 × 720', '1920 × 1080', '2560 × 1440']);
    expect(texts('effectsQuality')).toEqual(['Auto', 'High', 'Low (fewer particles)']);
  });

  it('applies a volume at once and shows its value', () => {
    slider('musicVolume').value = '30';
    slider('musicVolume').dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(settings.values().musicVolume).toBe(30);
    expect(root().querySelector('output')!.textContent).toBe('100%');
    expect(root().querySelectorAll('output')[1].textContent).toBe('30%');
    expect(slider('musicVolume').getAttribute('aria-valuetext')).toBe('30%');
  });

  it('keeps display changes until Apply, which is off while there is nothing to apply', () => {
    expect(button('Apply').disabled).toBeTrue();
    select('resolution').value = '1920';
    select('resolution').dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(settings.values().resolution).toBe('auto');
    expect(button('Apply').disabled).toBeFalse();
    expect(root().querySelector('[role="status"]')!.textContent).toContain('Apply');
    button('Apply').click();
    fixture.detectChanges();
    expect(settings.values().resolution).toBe('1920');
    expect(button('Apply').disabled).toBeTrue();
    expect(root().querySelector('[role="status"]')).toBeNull();
  });

  it('restores the defaults, drafts included', () => {
    settings.set('masterVolume', 5);
    settings.set('displayMode', 'fullscreen');
    fixture.detectChanges();
    button('Restore defaults').click();
    fixture.detectChanges();
    expect(settings.values().masterVolume).toBe(100);
    expect(settings.hasPending()).toBeFalse();
    expect(slider('masterVolume').value).toBe('100');
    expect(select('displayMode').value).toBe('windowed');
  });
});
