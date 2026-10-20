import { Calendar, CropDefinition, CropRegistry, Plot, PlotGrid, Season } from '@farming/index';

/** Events the renderer emits; it never performs game actions itself. */
export interface FarmViewEvents {
  tileHover: { x: number; y: number } | null;
  tileClick: { x: number; y: number; button: number };
}

/** Read-only view of the farm used by the renderer. */
export interface ReadonlyFarmState {
  readonly width: number;
  readonly height: number;
  /** `undefined` when out of bounds. */
  getPlot(x: number, y: number): Readonly<Plot> | undefined;
  getCropDefinition(cropId: string): Readonly<CropDefinition> | undefined;
  /** Every crop definition, used to pre-generate placeholder textures. */
  getCropDefinitions(): readonly Readonly<CropDefinition>[];
  /** Current season; only needed by the optional seasonal tree visuals. */
  getSeason?(): Season | undefined;
}

export function createFarmState(grid: PlotGrid, registry: CropRegistry, calendar?: Pick<Calendar, 'currentSeason'>): ReadonlyFarmState {
  return {
    width: grid.width,
    height: grid.height,
    getPlot: (x, y) => grid.get(x, y),
    getCropDefinition: (cropId) => registry.get(cropId),
    getCropDefinitions: () => registry.all(),
    getSeason: () => calendar?.currentSeason,
  };
}
