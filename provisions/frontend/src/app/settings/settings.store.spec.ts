import { TestBed } from '@angular/core/testing';
import { SettingChange, SettingsStore, SETTINGS_KEY } from './settings.store';

describe('SettingsStore', () => {
  const make = (): SettingsStore => {
    TestBed.resetTestingModule();
    return TestBed.inject(SettingsStore);
  };
  const saved = () => JSON.parse(localStorage.getItem(SETTINGS_KEY)!);

  beforeEach(() => localStorage.removeItem(SETTINGS_KEY));
  afterEach(() => localStorage.removeItem(SETTINGS_KEY));

  it('starts from the defaults when nothing was saved', () => {
    const store = make();
    expect(store.values()).toEqual({ masterVolume: 100, musicVolume: 100, effectsVolume: 100, displayMode: 'windowed', resolution: 'auto', effectsQuality: 'auto', language: 'en' });
    expect(store.volumes()).toEqual({ master: 1, music: 1, effects: 1 });
  });

  it('takes a live setting at once, saves it and announces it', () => {
    const store = make();
    const changes: SettingChange[] = [];
    store.changes$.subscribe((change) => changes.push(change));
    store.set('musicVolume', 40);
    expect(store.values().musicVolume).toBe(40);
    expect(store.volumes().music).toBe(0.4);
    expect(saved().values.musicVolume).toBe(40);
    expect(changes).toEqual([{ id: 'musicVolume', value: 40, previous: 100 }]);
  });

  it('keeps a manual setting as a draft until it is applied', () => {
    const store = make();
    const changes: SettingChange[] = [];
    store.changes$.subscribe((change) => changes.push(change));
    store.set('displayMode', 'fullscreen');
    expect(store.values().displayMode).toBe('windowed');
    expect(store.shown('displayMode')).toBe('fullscreen');
    expect(store.hasPending()).toBeTrue();
    expect(changes).toEqual([]);
    store.apply();
    expect(store.values().displayMode).toBe('fullscreen');
    expect(store.hasPending()).toBeFalse();
    expect(saved().values.displayMode).toBe('fullscreen');
    expect(changes).toEqual([{ id: 'displayMode', value: 'fullscreen', previous: 'windowed' }]);
  });

  it('drops a draft that goes back to what is in force', () => {
    const store = make();
    store.set('resolution', '1920');
    store.set('resolution', 'auto');
    expect(store.hasPending()).toBeFalse();
  });

  it('announces nothing when a value does not change', () => {
    const store = make();
    let count = 0;
    store.changes$.subscribe(() => count++);
    store.set('masterVolume', 100);
    store.apply();
    expect(count).toBe(0);
  });

  it('restores the defaults, drafts included, and announces what moved', () => {
    const store = make();
    store.set('masterVolume', 10);
    store.set('effectsVolume', 20);
    store.set('resolution', '1280');
    const ids: string[] = [];
    store.changes$.subscribe((change) => ids.push(change.id));
    store.resetToDefaults();
    expect(store.values().masterVolume).toBe(100);
    expect(store.values().effectsVolume).toBe(100);
    expect(store.hasPending()).toBeFalse();
    expect(ids).toEqual(['masterVolume', 'effectsVolume']);
    expect(saved().values.masterVolume).toBe(100);
  });

  it('loads what was saved on the next start', () => {
    make().set('effectsVolume', 25);
    expect(make().values().effectsVolume).toBe(25);
  });

  it('keeps a slider within its range and on its step', () => {
    const store = make();
    store.set('masterVolume', 250);
    expect(store.values().masterVolume).toBe(100);
    store.set('masterVolume', -5);
    expect(store.values().masterVolume).toBe(0);
    store.set('masterVolume', 33.6);
    expect(store.values().masterVolume).toBe(34);
  });

  it('ignores a value that is not one of the options, or not a number', () => {
    const store = make();
    store.set('resolution', '4096');
    store.set('musicVolume', 'loud');
    store.set('musicVolume', NaN);
    expect(store.shown('resolution')).toBe('auto');
    expect(store.values().musicVolume).toBe(100);
  });

  it('repairs broken saved data instead of crashing', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ version: 1, values: { masterVolume: 'x', musicVolume: 55, resolution: 'xx', extra: 1 } }));
    const values = make().values();
    expect(values.masterVolume).toBe(100);
    expect(values.musicVolume).toBe(55);
    expect(values.resolution).toBe('auto');
    expect('extra' in values).toBeFalse();
  });

  it('starts from the defaults when the saved text is not JSON', () => {
    localStorage.setItem(SETTINGS_KEY, '{not json');
    expect(make().values().masterVolume).toBe(100);
  });

  it('follows the outside world without announcing it (leaving full screen with the browser key)', () => {
    const store = make();
    store.set('displayMode', 'fullscreen');
    store.apply();
    let count = 0;
    store.changes$.subscribe(() => count++);
    store.sync('displayMode', 'windowed');
    expect(store.values().displayMode).toBe('windowed');
    expect(count).toBe(0);
  });
});
