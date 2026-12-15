import { EventBus } from '../events/planting-events';
import { PlotGrid } from '../model/plot-grid';

export interface WateringServiceDeps {
  grid: PlotGrid;
  bus: EventBus;
}

/** Waters the field for the player: free of charge, and the only way a plot becomes watered. */
export class WateringService {
  private readonly _grid: PlotGrid;
  private readonly _bus: EventBus;

  constructor(deps: WateringServiceDeps) {
    this._grid = deps.grid;
    this._bus = deps.bus;
  }

  /**
   * Waters every living crop and returns how many there were. Crops that are still wet count too, so each round is
   * announced on the bus. Withered crops never recover and are skipped.
   */
  public waterAll(): number {
    let count = 0;
    for (const plot of this._grid.plots) {
      if (!plot.crop || plot.crop.withered) continue;
      plot.watered = true;
      this._bus.emit({ type: 'PlotWatered', x: plot.x, y: plot.y });
      count++;
    }
    return count;
  }
}
