import { Calendar, CropDefinition, CropRegistry, Plot, PlotGrid, Season } from '@farming/index';

/** Events the renderer emits; it never performs game actions itself. */
export interface FarmViewEvents {
  tileHover: { x: number; y: number } | null;
  tileClick: { x: number; y: number; button: number };
  /** Live rectangle while dragging in select mode; `null` once the drag ends or is cancelled. */
  tileSelecting: TileRect | null;
  /** A finished drag in select mode. A plain click still arrives as `tileClick`. */
  tileSelect: TileRect;
  /** Tiles the sickle reached since the last event, never one twice in a drag; only in sweep mode. */
  tileSweep: { tiles: { x: number; y: number }[] };
  /** `true` while a sweep drag is held, `false` once it ends or is cancelled. */
  sweeping: boolean;
  /** `true` while a drag pans the camera, `false` once it ends or is cancelled. */
  panning: boolean;
  /** A lightning strike: `power` (0..1) is how near it is; the thunder is due after `thunderDelayMs`. */
  lightning: { power: number; thunderDelayMs: number };
}

/** A name written on the ground, ending at tile `(x, y)`. */
export interface TileLabel {
  x: number;
  y: number;
  text: string;
}

/** Inclusive tile rectangle, normalised so `x0 <= x1` and `y0 <= y1`. */
export interface TileRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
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
