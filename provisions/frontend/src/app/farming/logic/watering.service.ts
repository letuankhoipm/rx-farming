import { EventBus } from '../events/planting-events';
import { PlotGrid } from '../land/plot-grid';
import { CropDefinition, isOrnamentalCrop } from '../model/types';

export interface WateringServiceDeps {
  grid: PlotGrid;
  bus: EventBus;
  /** Ornamentals need no water and are skipped; without it every crop is watered. */
  registry?: { get(cropId: string): CropDefinition | undefined };
}

/** Waters the field for the player: free of charge, and the only way a plot becomes watered. */
export class WateringService {
  private readonly _grid: PlotGrid;
  private readonly _bus: EventBus;
  private readonly _registry: WateringServiceDeps['registry'];

  constructor(deps: WateringServiceDeps) {
    this._grid = deps.grid;
    this._bus = deps.bus;
    this._registry = deps.registry;
  }

  /**
   * Waters every living crop and returns how many there were. Crops that are still wet count too, so each round is
   * announced on the bus. Withered crops never recover and are skipped. While the field is `flooded`, all soil gets wet:
   * empty plots and those of withered crops too.
   */
  public waterAll(flooded = false): number {
    let count = 0;
    for (const plot of this._grid.plots()) {
      if (isOrnamentalCrop(this._registry, plot.crop)) continue;
      const living = plot.crop !== null && !plot.crop.withered;
      if (!living && !(flooded && plot.state !== 'untilled')) continue;
      plot.watered = true;
      this._bus.emit({ type: 'PlotWatered', x: plot.x, y: plot.y });
      if (living) count++;
    }
    return count;
  }
}
