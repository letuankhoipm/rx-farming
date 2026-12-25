import { TestBed } from '@angular/core/testing';
import { HotkeyChange, HotkeyStore, HOTKEYS_KEY } from './hotkey.store';

describe('HotkeyStore', () => {
  const make = (): HotkeyStore => {
    TestBed.resetTestingModule();
    return TestBed.inject(HotkeyStore);
  };
  const saved = () => JSON.parse(localStorage.getItem(HOTKEYS_KEY)!);

  beforeEach(() => localStorage.removeItem(HOTKEYS_KEY));
  afterEach(() => localStorage.removeItem(HOTKEYS_KEY));

  it('starts with W/A/S/D for the view, 1-6 for the tools, the left mouse button for the tool and Esc for the panel', () => {
    const store = make();
    expect(['panUp', 'panLeft', 'panDown', 'panRight'].map((id) => store.labelOf(id as 'panUp'))).toEqual(['W', 'A', 'S', 'D']);
    expect(['tool.seeding', 'tool.harvesting', 'tool.remove', 'tool.store', 'tool.warehouse', 'tool.cursor', 'tool.inventory', 'tool.catalogue'].map((id) => store.labelOf(id as 'tool.store'))).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(store.codeOf('openPanel')).toBe('Escape');
    expect(store.isFixed('useTool')).toBeTrue();
    expect(store.isFixed('openPanel')).toBeTrue();
  });

  it('waits for a key after a key cap is pressed, and gives up on cancel', () => {
    const store = make();
    store.startRebind('panUp');
    expect(store.rebinding()).toBe('panUp');
    store.cancelRebind();
    expect(store.rebinding()).toBeNull();
  });

  it('does not wait for a key of a fixed action', () => {
    const store = make();
    store.startRebind('openPanel');
    store.startRebind('useTool');
    expect(store.rebinding()).toBeNull();
  });

  it('gives a free key to an action, saves it and announces it', () => {
    const store = make();
    const changes: HotkeyChange[] = [];
    store.changes$.subscribe((change) => changes.push(change));
    store.startRebind('panUp');
    expect(store.rebind('panUp', 'ArrowUp')).toEqual({ ok: true });
    expect(store.codeOf('panUp')).toBe('ArrowUp');
    expect(store.labelOf('panUp')).toBe('↑');
    expect(store.rebinding()).toBeNull();
    expect(saved().bindings.panUp).toBe('ArrowUp');
    expect(changes).toEqual([{ id: 'panUp', code: 'ArrowUp' }]);
    expect(store.panBindings()['ArrowUp']).toBe('up');
    expect(store.panBindings()['KeyW']).toBeUndefined();
  });

  it('warns about a key another action has, and changes nothing', () => {
    const store = make();
    store.startRebind('panUp');
    const result = store.rebind('panUp', 'KeyS');
    expect(result).toEqual({ ok: false, reason: 'conflict', conflictWith: 'panDown' });
    expect(store.conflict()).toEqual({ code: 'KeyS', conflictWith: 'panDown' });
    expect(store.codeOf('panUp')).toBe('KeyW');
    expect(store.rebinding()).toBe('panUp');
    expect(localStorage.getItem(HOTKEYS_KEY)).toBeNull();
  });

  it('clears the warning once a free key is taken', () => {
    const store = make();
    store.startRebind('panUp');
    store.rebind('panUp', 'KeyS');
    store.rebind('panUp', 'KeyI');
    expect(store.conflict()).toBeNull();
  });

  it('accepts the key it already has', () => {
    const store = make();
    store.startRebind('panUp');
    expect(store.rebind('panUp', 'KeyW')).toEqual({ ok: true });
  });

  it('refuses Esc and the modifier keys', () => {
    const store = make();
    expect(store.rebind('panUp', 'Escape')).toEqual({ ok: false, reason: 'reserved' });
    expect(store.rebind('panUp', 'ShiftLeft')).toEqual({ ok: false, reason: 'reserved' });
    expect(store.codeOf('panUp')).toBe('KeyW');
  });

  it('never rebinds a fixed action', () => {
    const store = make();
    expect(store.rebind('openPanel', 'KeyP')).toEqual({ ok: false, reason: 'reserved' });
    expect(store.codeOf('openPanel')).toBe('Escape');
  });

  it('finds the action of a pressed key, and lets a numpad digit press what the digit above the letters does', () => {
    const store = make();
    expect(store.actionFor('KeyD')).toBe('panRight');
    expect(store.actionFor('Digit3')).toBe('tool.remove');
    expect(store.actionFor('Numpad3')).toBe('tool.remove');
    expect(store.actionFor('KeyZ')).toBeNull();
  });

  it('leaves the old key unbound after a rebind', () => {
    const store = make();
    store.rebind('tool.seeding', 'KeyQ');
    expect(store.actionFor('Digit1')).toBeNull();
    expect(store.actionFor('KeyQ')).toBe('tool.seeding');
  });

  it('restores the defaults, saves them and announces each key that moved', () => {
    const store = make();
    store.rebind('panUp', 'ArrowUp');
    store.rebind('tool.cursor', 'KeyC');
    const ids: string[] = [];
    store.changes$.subscribe((change) => ids.push(change.id));
    store.startRebind('panDown');
    store.resetToDefaults();
    expect(store.codeOf('panUp')).toBe('KeyW');
    expect(store.codeOf('tool.cursor')).toBe('Digit6');
    expect(store.rebinding()).toBeNull();
    expect(ids).toEqual(['panUp', 'tool.cursor']);
    expect(saved().bindings.panUp).toBe('KeyW');
  });

  it('loads the saved keys on the next start', () => {
    make().rebind('panLeft', 'ArrowLeft');
    expect(make().codeOf('panLeft')).toBe('ArrowLeft');
  });

  it('repairs saved keys: unknown actions are dropped, and a taken or reserved key goes back to the default', () => {
    localStorage.setItem(
      HOTKEYS_KEY,
      JSON.stringify({ version: 1, bindings: { panUp: 'KeyS', panDown: 'KeyZ', panLeft: 'Escape', ghost: 'KeyG', openPanel: 'KeyP', panRight: 7 } }),
    );
    const store = make();
    // KeyS belongs to panDown until panDown moves; panUp comes first in the list, so it is refused and keeps KeyW.
    expect(store.codeOf('panUp')).toBe('KeyW');
    expect(store.codeOf('panDown')).toBe('KeyZ');
    expect(store.codeOf('panLeft')).toBe('KeyA');
    expect(store.codeOf('panRight')).toBe('KeyD');
    expect(store.codeOf('openPanel')).toBe('Escape');
    expect(store.actionFor('KeyG')).toBeNull();
  });

  it('never gives one key to two actions, whatever was saved', () => {
    localStorage.setItem(HOTKEYS_KEY, JSON.stringify({ version: 1, bindings: { panUp: 'KeyQ', panDown: 'KeyQ' } }));
    const store = make();
    const codes = Object.values(store.bindings()).filter((code) => code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('starts from the defaults when the saved text is not JSON', () => {
    localStorage.setItem(HOTKEYS_KEY, 'oops');
    expect(make().codeOf('panUp')).toBe('KeyW');
  });
});
