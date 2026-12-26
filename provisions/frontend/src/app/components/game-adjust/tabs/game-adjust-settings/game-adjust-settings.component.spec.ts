import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FETCH } from '@core/api/api-client';
import { removeKey, writeJson } from '@settings/safe-storage';
import { SettingsStore, SETTINGS_KEY } from '@settings/index';
import { LEAVE_PAGE, SESSION_USER_KEY, SessionStore } from '@state/index';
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

describe('GameAdjustSettingsComponent: Link Google account (RXF-020)', () => {
  const ANA = { id: 'u1', name: 'Ana', email: 'ana@example.test' };
  const GOOGLE_URL = 'https://accounts.google.com/o/oauth2/v2/auth?state=s';
  let fixture: ComponentFixture<GameAdjustSettingsComponent>;
  let fetchSpy: jasmine.Spy<typeof fetch>;
  let leavePage: jasmine.Spy<(url: string) => void>;
  let offered: boolean;
  let providers: string[];
  const root = (): HTMLElement => fixture.nativeElement;
  const linkButton = () => root().querySelector<HTMLButtonElement>('.rxf--account-link-google');
  const notes = () => Array.from(root().querySelectorAll('.rxf--account .rxf--setting-note'), (note) => note.textContent!.trim());

  /**
   * A stand-in for `Response` with only what `ApiClient` reads. A real one reads its body in a task of the browser; this
   * one answers at once, so the requests land within the microtasks `settle` lets run, with no timer.
   */
  const reply = (status: number, text: string): Response => ({ ok: status >= 200 && status < 300, status, text: async () => text }) as Response;
  const json = (body: unknown) => reply(200, JSON.stringify(body));
  const settle = async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    fixture.detectChanges();
  };

  const setUp = async () => {
    await TestBed.configureTestingModule({
      declarations: [GameAdjustSettingsComponent],
      providers: [
        { provide: FETCH, useValue: fetchSpy },
        { provide: LEAVE_PAGE, useValue: leavePage },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GameAdjustSettingsComponent);
    fixture.detectChanges();
    await settle();
  };

  beforeEach(() => {
    localStorage.removeItem(SETTINGS_KEY);
    writeJson(SESSION_USER_KEY, ANA);
    offered = true;
    providers = ['credential'];
    leavePage = jasmine.createSpy('leavePage');
    fetchSpy = jasmine.createSpy('fetch').and.callFake(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth-options')) return json({ google: offered });
      if (url.endsWith('/auth/list-accounts')) return json(providers.map((providerId) => ({ providerId })));
      if (url.endsWith('/auth/link-social')) return json({ url: GOOGLE_URL });
      return reply(404, '');
    });
  });

  afterEach(() => {
    localStorage.removeItem(SETTINGS_KEY);
    removeKey(SESSION_USER_KEY);
  });

  it('offers to link Google to an email account, and leaves for Google with the way back to this page', async () => {
    await setUp();
    expect(linkButton()!.textContent!.trim()).toBe('Link Google account');
    linkButton()!.click();
    await settle();
    const [, init] = fetchSpy.calls.mostRecent().args;
    expect(JSON.parse(init!.body as string)).toEqual(
      jasmine.objectContaining({ provider: 'google', callbackURL: '/?link=google', errorCallbackURL: '/?link=google' }),
    );
    expect(leavePage).toHaveBeenCalledOnceWith(GOOGLE_URL);
  });

  it('says Google is linked instead of offering it again', async () => {
    providers = ['credential', 'google'];
    await setUp();
    expect(linkButton()).toBeNull();
    expect(root().querySelector('.rxf--account-google')!.textContent).toContain('Google account linked');
  });

  it('edge case 8: offers nothing when the server has no Google', async () => {
    offered = false;
    await setUp();
    expect(linkButton()).toBeNull();
    expect(root().querySelector('.rxf--account-google')).toBeNull();
  });

  it('shows how the last link ended', async () => {
    await setUp();
    const session = TestBed.inject(SessionStore);
    session.noteGoogleLink(null);
    fixture.detectChanges();
    expect(notes()).toEqual(['Google account linked.']);
  });

  it('edge case 4: a Google account that belongs to another farm', async () => {
    await setUp();
    TestBed.inject(SessionStore).noteGoogleLink('account_already_linked_to_different_user');
    fixture.detectChanges();
    expect(notes()).toEqual(['This Google account is already linked to another farm.']);
    expect(root().querySelector('.rxf--account .rxf--setting-note')!.getAttribute('role')).toBe('alert');
  });

  it('edge case 5: a Google account with another email', async () => {
    await setUp();
    TestBed.inject(SessionStore).noteGoogleLink('email_does_not_match');
    fixture.detectChanges();
    expect(notes()).toEqual(['Use the Google account with the same email as this farm.']);
  });

  it('edge case 9: says when Google could not be opened', async () => {
    await setUp();
    fetchSpy.and.rejectWith(new TypeError('offline'));
    linkButton()!.click();
    await settle();
    expect(notes()).toEqual(['Could not open Google sign-in. Check your connection and try again.']);
    expect(linkButton()!.disabled).toBeFalse();
    expect(leavePage).not.toHaveBeenCalled();
  });
});
