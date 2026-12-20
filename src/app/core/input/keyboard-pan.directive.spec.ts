import { NgZone } from '@angular/core';
import { HotkeyStore } from '@settings/hotkey.store';
import { FrameScheduler, KeyInputSource, ViewportSize } from './input.tokens';
import { KeyboardPanDirective } from './keyboard-pan.directive';
import { PanConfig, PanKeyEvent } from '@interfaces/pan.types';

class FakeKeys implements KeyInputSource {
  down: Array<(e: PanKeyEvent) => void> = [];
  up: Array<(e: PanKeyEvent) => void> = [];
  lost: Array<() => void> = [];
  onKeyDown(handler: (e: PanKeyEvent) => void) {
    this.down.push(handler);
    return () => (this.down = this.down.filter((h) => h !== handler));
  }
  onKeyUp(handler: (e: PanKeyEvent) => void) {
    this.up.push(handler);
    return () => (this.up = this.up.filter((h) => h !== handler));
  }
  onFocusLost(handler: () => void) {
    this.lost.push(handler);
    return () => (this.lost = this.lost.filter((h) => h !== handler));
  }
  press(code: string, init: Partial<PanKeyEvent> = {}): PanKeyEvent {
    const event: PanKeyEvent = { code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: null, preventDefault: jasmine.createSpy('preventDefault'), ...init };
    this.down.forEach((h) => h(event));
    return event;
  }
  release(code: string): void {
    this.up.forEach((h) => h({ code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: null, preventDefault() {} }));
  }
}

class FakeFrames implements FrameScheduler {
  private _next = 1;
  pending = new Map<number, (t: number) => void>();
  cancelled: number[] = [];
  request(callback: (t: number) => void): number {
    const id = this._next++;
    this.pending.set(id, callback);
    return id;
  }
  cancel(id: number): void {
    this.cancelled.push(id);
    this.pending.delete(id);
  }
  /** Runs the queued callback at `time`. */
  flush(time: number): void {
    const [id, callback] = [...this.pending][0];
    this.pending.delete(id);
    callback(time);
  }
}

describe('KeyboardPanDirective', () => {
  const config: Partial<PanConfig> = { minSpeedFactor: 1, maxSpeedFactor: 1, maxDtMs: 1000, invertDirection: false };
  let keys: FakeKeys;
  let frames: FakeFrames;
  let width: number;
  let moves: Array<[number, number]>;
  let directive: KeyboardPanDirective;

  beforeEach(() => {
    keys = new FakeKeys();
    frames = new FakeFrames();
    width = 1000;
    moves = [];
    const viewport: ViewportSize = { width: () => width };
    directive = new KeyboardPanDirective(new NgZone({ enableLongStackTrace: false }), keys, frames, viewport, config);
    directive.apply = (dx, dy) => moves.push([dx, dy]);
    directive.ngOnInit();
  });

  it('moves while a key is held, by viewport width × factor per second', () => {
    keys.press('KeyD');
    frames.flush(0);
    frames.flush(500);
    expect(moves).toEqual([[500, 0]]);
  });

  it('stops the loop when no key is held', () => {
    keys.press('KeyD');
    frames.flush(0);
    keys.release('KeyD');
    expect(frames.pending.size).toBe(0);
    expect(frames.cancelled.length).toBe(1);
  });

  it('reads the viewport width fresh every frame', () => {
    keys.press('KeyD');
    frames.flush(0);
    frames.flush(100);
    width = 2000;
    frames.flush(200);
    expect(moves).toEqual([[100, 0], [200, 0]]);
  });

  it('ignores modifier keys, typing in an input and event.repeat', () => {
    const ctrl = keys.press('KeyS', { ctrlKey: true });
    keys.press('KeyS', { metaKey: true });
    keys.press('KeyS', { altKey: true });
    keys.press('KeyS', { target: { tagName: 'INPUT' } });
    keys.press('KeyS', { repeat: true });
    expect(ctrl.preventDefault).not.toHaveBeenCalled();
    expect(frames.pending.size).toBe(0);
  });

  it('ignores unknown keys and prevents the default only for handled ones', () => {
    expect(keys.press('KeyQ').preventDefault).not.toHaveBeenCalled();
    expect(frames.pending.size).toBe(0);
    expect(keys.press('KeyW').preventDefault).toHaveBeenCalled();
  });

  it('does nothing while panEnabled is off', () => {
    directive.panEnabled = false;
    keys.press('KeyD');
    expect(frames.pending.size).toBe(0);
  });

  it('window blur and a hidden tab clear the held keys', () => {
    keys.press('KeyD');
    frames.flush(0);
    keys.lost.forEach((h) => h());
    expect(frames.pending.size).toBe(0);
    keys.press('KeyA');
    frames.flush(1000);
    frames.flush(1100);
    expect(moves).toEqual([[-100, 0]]);
  });

  it('removes its listeners and cancels the frame on destroy', () => {
    keys.press('KeyD');
    directive.ngOnDestroy();
    expect(keys.down.length + keys.up.length + keys.lost.length).toBe(0);
    expect(frames.pending.size).toBe(0);
  });

  it('follows the keys the player chose in the hot key table, at once', () => {
    localStorage.removeItem('rxf.hotkeys');
    const hotkeys = new HotkeyStore();
    const viewport: ViewportSize = { width: () => width };
    // Its own key source and frames: the directive of `beforeEach` listens to `keys` too.
    const ownKeys = new FakeKeys();
    const ownFrames = new FakeFrames();
    const own = new KeyboardPanDirective(new NgZone({ enableLongStackTrace: false }), ownKeys, ownFrames, viewport, config, hotkeys);
    const ownMoves: Array<[number, number]> = [];
    own.apply = (dx, dy) => ownMoves.push([dx, dy]);
    own.ngOnInit();
    hotkeys.rebind('panRight', 'ArrowRight');
    const old = ownKeys.press('KeyD');
    expect(old.preventDefault).not.toHaveBeenCalled();
    const chosen = ownKeys.press('ArrowRight');
    expect(chosen.preventDefault).toHaveBeenCalled();
    ownFrames.flush(0);
    ownFrames.flush(100);
    expect(ownMoves).toEqual([[100, 0]]);
    own.ngOnDestroy();
    localStorage.removeItem('rxf.hotkeys');
  });
});
