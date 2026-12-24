/**
 * At most `limit` hits per key in each window of `windowMs`, kept in memory. Enough for one instance; with more than
 * one, the limit moves to Redis (RXF-014).
 */
export class FixedWindowLimiter {
  private readonly _windows = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly _limit: number,
    private readonly _windowMs: number,
    private readonly _now: () => number = Date.now,
  ) {}

  /** Counts a hit; `false` when the key is over its limit (the hit is then not counted). */
  public hit(key: string): boolean {
    const now = this._now();
    this._sweep(now);
    const window = this._windows.get(key);
    if (!window || now - window.start >= this._windowMs) {
      this._windows.set(key, { start: now, count: 1 });
      return true;
    }
    if (window.count >= this._limit) return false;
    window.count += 1;
    return true;
  }

  /** Drops finished windows now and then, so the map does not grow with every player ever seen. */
  private _sweep(now: number): void {
    if (this._windows.size < 1000) return;
    for (const [key, window] of this._windows) {
      if (now - window.start >= this._windowMs) this._windows.delete(key);
    }
  }
}
