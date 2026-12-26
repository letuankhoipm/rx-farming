import { Ripeness } from '@farming/index';
import { Sprite, Texture } from 'pixi.js';
import { TextureProvider } from '../core/texture-provider';
import { RenderConfigValues } from '../config/render.config';
import { Easings, TweenManager } from '../core/tween-manager';
import { fruitKey } from '../assets/tree/tree-texture-key.func';

const POP_PEAK_AT = 0.6;
const FULL_TURN = Math.PI * 2;
const FADE_START = 0.5;

let nextId = 0;

/**
 * One fruit on a canopy slot. Pooled; every animation runs on the shared `TweenManager` (no per-apple tickers)
 * and each play method returns a promise that settles when the animation completes or is dropped by `resetState`.
 */
export class FruitSprite extends Sprite {
  public ripeness: Ripeness = 'ripe';
  /** Per-apple sway phase offset, set by the owner; sway itself is applied from the shared tick. */
  public swayPhase = 0;

  private _fruitId = '';
  /** Slot tilt in degrees; picks a fruit texture drawn already leaning (no sprite rotation). */
  private _tilt = 0;
  private _swaying = false;
  private readonly _tweenKey = `fruit:${nextId++}`;
  private _pending: (() => void) | null = null;

  constructor(
    private readonly _tweens: TweenManager,
    private readonly _textures: TextureProvider<Texture>,
    private readonly _config: RenderConfigValues,
  ) {
    super();
    this.anchor.set(0.5);
  }

  public get swaying(): boolean {
    return this._swaying;
  }

  /** Binds the sprite to a fruit species and look. */
  public configure(fruitId: string, ripeness: Ripeness, tilt = 0): void {
    this._fruitId = fruitId;
    this._tilt = tilt;
    this.setRipeness(ripeness);
  }

  public setRipeness(ripeness: Ripeness): void {
    this.ripeness = ripeness;
    this.texture = this._textures.get(fruitKey(this._fruitId, ripeness, this._tilt));
  }

  /** Scale 0 → overshoot → 1. */
  public playPopIn(delayMs = 0, onDone?: () => void): Promise<void> {
    const peak = this._config.tree.applePopOvershoot;
    return this._run(this._config.tree.applePopMs, delayMs, onDone, (v) => {
      const scale = v < POP_PEAK_AT ? (v / POP_PEAK_AT) * peak : peak - (peak - 1) * ((v - POP_PEAK_AT) / (1 - POP_PEAK_AT));
      this.scale.set(scale);
    });
  }

  /** Quick lift while fading out; the owner releases the sprite when done. */
  public playPick(delayMs = 0, onDone?: () => void): Promise<void> {
    const startY = this.y;
    return this._run(this._config.tree.applePickMs, delayMs, onDone, (v) => {
      this.alpha = 1 - v;
      this.y = startY - this._config.tree.applePickLiftPx * v;
    });
  }

  /** Falls to `groundY` (parent coordinates) and fades out. */
  public playFall(groundY: number, delayMs = 0, onDone?: () => void): Promise<void> {
    const startY = this.y;
    return this._run(
      this._config.tree.appleFallMs,
      delayMs,
      onDone,
      (v) => {
        this.y = startY + (groundY - startY) * v;
        this.alpha = v < FADE_START ? 1 : 1 - (v - FADE_START) / (1 - FADE_START);
      },
      Easings.easeOutQuad,
    );
  }

  public idleSway(enabled: boolean): void {
    this._swaying = enabled;
    if (!enabled) this.rotation = 0;
  }

  /** Called from the shared tick; the tween manager being disabled turns sway off. */
  public applySway(timeMs: number): void {
    if (!this._swaying) return;
    const { idleSwayDegrees, idleSwayPeriodMs } = this._config.tree;
    const angle = (timeMs / idleSwayPeriodMs) * FULL_TURN + this.swayPhase;
    this.rotation = (Math.sin(angle) * idleSwayDegrees * Math.PI) / 180;
  }

  /** Completes a running animation (final state, then `onDone`). */
  public settle(): void {
    this._tweens.complete(this._tweenKey);
  }

  /** Back to a neutral state for the pool; a pending animation promise is resolved, never left hanging. */
  public resetState(): void {
    this._tweens.cancel(this._tweenKey);
    this._settlePending();
    this._swaying = false;
    this.alpha = 1;
    this.scale.set(1);
    this.rotation = 0;
    this._tilt = 0;
    this.swayPhase = 0;
    this.visible = true;
    this.removeFromParent();
  }

  private _run(
    durationMs: number,
    delayMs: number,
    onDone: (() => void) | undefined,
    apply: (v: number) => void,
    easing = Easings.linear,
  ): Promise<void> {
    // Finish the previous animation first so its completion cannot settle the new promise.
    this._tweens.complete(this._tweenKey);
    this._settlePending();
    return new Promise<void>((resolve) => {
      this._pending = resolve;
      this._tweens.start(
        this._tweenKey,
        durationMs,
        apply,
        easing,
        () => {
          this._settlePending();
          onDone?.();
        },
        delayMs,
      );
    });
  }

  private _settlePending(): void {
    const resolve = this._pending;
    this._pending = null;
    resolve?.();
  }
}
