export type Easing = (t: number) => number;

export const Easings = {
  linear: (t: number): number => t,
  easeOutQuad: (t: number): number => 1 - (1 - t) * (1 - t),
  /** Overshoots past 1 and settles back. */
  easeOutBack: (t: number): number => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

interface ActiveTween {
  key: string;
  elapsed: number;
  delay: number;
  duration: number;
  easing: Easing;
  apply: (value: number) => void;
  onDone?: () => void;
}

/**
 * Minimal tween runner driven by one external `update(deltaMs)` call (a single ticker callback).
 * `apply` receives the eased progress; at completion it always receives exactly 1, so skipping animations
 * leaves the same final state. Starting a tween with a key that is already running completes the old one first.
 * `delayMs` holds the tween at its starting value before it runs (used to stagger groups); completing it early
 * still jumps to the final state.
 */
export class TweenManager {
  private readonly _active = new Map<string, ActiveTween>();

  constructor(private _enabled: boolean = true) {}

  public get enabled(): boolean {
    return this._enabled;
  }

  public set enabled(value: boolean) {
    this._enabled = value;
    if (!value) this.completeAll();
  }

  public get activeCount(): number {
    return this._active.size;
  }

  public isActive(key: string): boolean {
    return this._active.has(key);
  }

  public start(
    key: string,
    durationMs: number,
    apply: (value: number) => void,
    easing: Easing = Easings.linear,
    onDone?: () => void,
    delayMs = 0,
  ): void {
    this.complete(key);
    if (!this._enabled || durationMs <= 0) {
      apply(1);
      onDone?.();
      return;
    }
    apply(easing(0));
    this._active.set(key, { key, elapsed: 0, delay: Math.max(0, delayMs), duration: durationMs, easing, apply, onDone });
  }

  public update(deltaMs: number): void {
    for (const tween of [...this._active.values()]) {
      tween.elapsed += deltaMs;
      const running = tween.elapsed - tween.delay;
      if (running < 0) continue;
      if (running >= tween.duration) {
        this.complete(tween.key);
      } else {
        tween.apply(tween.easing(running / tween.duration));
      }
    }
  }

  /** Jumps a running tween to its final state and removes it. */
  public complete(key: string): void {
    const tween = this._active.get(key);
    if (!tween) return;
    this._active.delete(key);
    tween.apply(1);
    tween.onDone?.();
  }

  public completeAll(): void {
    for (const key of [...this._active.keys()]) this.complete(key);
  }

  /** Drops a running tween without applying its final state (the target is being destroyed). */
  public cancel(key: string): void {
    this._active.delete(key);
  }

  public destroy(): void {
    this._active.clear();
  }
}

/** True when the user asked the OS/browser for reduced motion. */
export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
