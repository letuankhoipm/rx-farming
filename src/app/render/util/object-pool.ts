/** Reuses display objects instead of allocating per event; `size` is the number of idle items. */
export class ObjectPool<T> {
  private readonly _idle: T[] = [];
  private _created = 0;

  constructor(
    private readonly _create: () => T,
    private readonly _reset: (item: T) => void,
    private readonly _dispose: (item: T) => void,
  ) {}

  /** Idle items waiting for reuse. */
  public get size(): number {
    return this._idle.length;
  }

  /** Total items ever created; bounded by peak concurrent use when pooling works. */
  public get created(): number {
    return this._created;
  }

  public acquire(): T {
    const item = this._idle.pop();
    if (item !== undefined) return item;
    this._created++;
    return this._create();
  }

  public release(item: T): void {
    this._reset(item);
    this._idle.push(item);
  }

  public destroy(): void {
    this._idle.forEach((item) => this._dispose(item));
    this._idle.length = 0;
  }
}
