import { Plot } from '../model/types';

/** Single source of truth for plot state; services mutate it, views only read it (RXF-001 Q5). */
export class PlotGrid {
  private readonly _plots: Plot[] = [];

  constructor(
    public readonly width: number,
    public readonly height: number,
    private readonly _isTillable: (x: number, y: number) => boolean = () => true,
    /** Where an ornamental may stand, grass included; where it can be tilled when left out. */
    private readonly _isPlaceable?: (x: number, y: number) => boolean,
  ) {
    this.reset();
  }

  /** All plots in row-major order (y, then x). */
  public plots(): IterableIterator<Plot> {
    return this._plots.values();
  }

  /** The plots that pass `test`, in row-major order. */
  public plotsWhere(test: (plot: Plot) => boolean): Plot[] {
    return this._plots.filter(test);
  }

  public inBounds(x: number, y: number): boolean {
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  public get(x: number, y: number): Plot | undefined {
    return this.inBounds(x, y) ? this._plots[y * this.width + x] : undefined;
  }

  public isTillable(x: number, y: number): boolean {
    return this._isTillable(x, y);
  }

  /** May an ornamental stand on this tile (whatever is on it now)? */
  public isPlaceable(x: number, y: number): boolean {
    return this.inBounds(x, y) && (this._isPlaceable ?? this._isTillable)(x, y);
  }

  /** Restores every plot to its untilled default. */
  public reset(): void {
    this._plots.length = 0;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        this._plots.push({ x, y, state: 'untilled', watered: false, crop: null });
      }
    }
  }
}
