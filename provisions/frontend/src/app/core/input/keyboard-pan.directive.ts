import { Directive, Inject, Input, NgZone, OnDestroy, OnInit, Optional } from '@angular/core';
import { HotkeyStore } from '@settings/hotkey.store';
import { FRAME_SCHEDULER, FrameScheduler, KEY_INPUT, KeyInputSource, PAN_CONFIG, VIEWPORT_SIZE, ViewportSize } from './input.tokens';
import { isEditableTarget, INITIAL_PAN_STATE, stepPan } from './pan-controller.func';
import { repairPanConfig } from './pan.config';
import { PanConfig, PanKeyEvent, PanState } from '@core/input/pan.types';

/** Receives the movement of one frame; it decides what actually moves (here: the map camera). */
export type PanApply = (dx: number, dy: number) => void;

/**
 * Holding the bound keys (W/A/S/D by default) moves the host's content. The listeners and the frame loop run outside
 * the Angular zone and the movement goes straight to `apply`, so no change detection runs per frame.
 */
@Directive({
  selector: '[appKeyboardPan]',
  standalone: false,
})
export class KeyboardPanDirective implements OnInit, OnDestroy {
  @Input('appKeyboardPan') apply?: PanApply;
  /** Off while a dialog is open. */
  @Input() panEnabled = true;

  private readonly _config: PanConfig;
  private readonly _held = new Set<string>();
  private _state: PanState = { ...INITIAL_PAN_STATE };
  private _frameId: number | null = null;
  private _lastTime: number | null = null;
  private _stops: Array<() => void> = [];

  constructor(
    private readonly _zone: NgZone,
    @Inject(KEY_INPUT) private readonly _keys: KeyInputSource,
    @Inject(FRAME_SCHEDULER) private readonly _frames: FrameScheduler,
    @Inject(VIEWPORT_SIZE) private readonly _viewport: ViewportSize,
    @Inject(PAN_CONFIG) config: Partial<PanConfig>,
    @Optional() private readonly _hotkeys?: HotkeyStore,
  ) {
    this._config = repairPanConfig(config);
  }

  ngOnInit(): void {
    this._zone.runOutsideAngular(() => {
      this._stops = [
        this._keys.onKeyDown((event) => this._onKeyDown(event)),
        this._keys.onKeyUp((event) => this._onKeyUp(event)),
        this._keys.onFocusLost(() => this._releaseAll()),
      ];
    });
  }

  ngOnDestroy(): void {
    this._stops.forEach((stop) => stop());
    this._stops = [];
    this._releaseAll();
  }

  /** The keys in force: the player's own (hot key table) when there is one, else the configured ones. */
  private get _live(): PanConfig {
    const bindings = this._hotkeys?.panBindings();
    return bindings ? { ...this._config, bindings } : this._config;
  }

  private _onKeyDown(event: PanKeyEvent): void {
    if (!this.panEnabled || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!(event.code in this._live.bindings) || isEditableTarget(event.target)) return;
    event.preventDefault();
    this._held.add(event.code);
    this._startLoop();
  }

  private _onKeyUp(event: PanKeyEvent): void {
    if (!this._held.delete(event.code)) return;
    if (this._held.size === 0) this._releaseAll();
  }

  private _releaseAll(): void {
    this._held.clear();
    if (this._frameId !== null) this._frames.cancel(this._frameId);
    this._frameId = null;
    this._lastTime = null;
    this._state = { ...this._state, heldMs: 0 };
  }

  private _startLoop(): void {
    if (this._frameId !== null) return;
    this._lastTime = null;
    this._frameId = this._frames.request((time) => this._tick(time));
  }

  private _tick(time: number): void {
    this._frameId = null;
    if (this._held.size === 0) return;
    const dt = this._lastTime === null ? 0 : time - this._lastTime;
    this._lastTime = time;
    const step = stepPan(this._state, this._held, dt, this._viewport.width(), this._live);
    this._state = step.state;
    if (step.dx !== 0 || step.dy !== 0) this.apply?.(step.dx, step.dy);
    this._frameId = this._frames.request((next) => this._tick(next));
  }
}
