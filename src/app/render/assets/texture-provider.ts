/**
 * Key → texture lookup: atlas first, then generated placeholder, then a visible fallback.
 * Generic over the texture type so the lookup order is testable without Pixi.
 */
export class TextureProvider<T> {
  private readonly _atlas = new Map<string, T>();
  private readonly _placeholders = new Map<string, T>();
  private readonly _warned = new Set<string>();
  private _fallback: T | undefined;

  constructor(
    private readonly _createFallback: () => T,
    private readonly _warn: (message: string) => void = (message) => console.warn(message),
  ) {}

  public registerAtlas(key: string, texture: T): void {
    this._atlas.set(key, texture);
  }

  public registerPlaceholder(key: string, texture: T): void {
    this._placeholders.set(key, texture);
  }

  public clearAtlas(): void {
    this._atlas.clear();
  }

  public hasAtlas(key: string): boolean {
    return this._atlas.has(key);
  }

  public has(key: string): boolean {
    return this._atlas.has(key) || this._placeholders.has(key);
  }

  /** Every resolvable key, sorted, for the dev gallery. */
  public keys(): string[] {
    return [...new Set([...this._placeholders.keys(), ...this._atlas.keys()])].sort();
  }

  public get(key: string): T {
    const found = this._atlas.get(key) ?? this._placeholders.get(key);
    if (found !== undefined) return found;
    if (!this._warned.has(key)) {
      this._warned.add(key);
      this._warn(`[render] missing texture "${key}", using fallback`);
    }
    this._fallback ??= this._createFallback();
    return this._fallback;
  }

  /** Placeholders and the fallback are owned here and passed to `dispose`; atlas textures belong to the loader. */
  public destroy(dispose: (texture: T) => void): void {
    new Set(this._placeholders.values()).forEach(dispose);
    if (this._fallback !== undefined) dispose(this._fallback);
    this._placeholders.clear();
    this._atlas.clear();
    this._fallback = undefined;
  }
}
