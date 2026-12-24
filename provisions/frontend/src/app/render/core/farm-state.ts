import { Calendar, CropDefinition, CropRegistry, Plot, PlotBlock, PlotBlockService, PlotGrid, Season, TileAccess, TilePoint } from '@farming/index';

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
  /** Who may use the tile; absent means every tile is available and no land is drawn locked. */
  getTileAccess?(x: number, y: number): TileAccess;
  /** The blocks of the playable area; those waiting to be unlocked get a frame and a lock. */
  getPlotBlocks?(): readonly Readonly<PlotBlock>[];
  /** A tile of a lot (a house and its forecourt): it is cleared of the veil of locked land. */
  isLotTile?(x: number, y: number): boolean;
  /** Tile the camera opens on; absent means the middle of the farm. */
  getFocusTile?(): TilePoint;
}

/** What the view reads of the land. */
export type LandSource = Pick<PlotBlockService, 'tileAccess' | 'blocks' | 'playableCenter'>;

export function createFarmState(
  grid: PlotGrid,
  registry: CropRegistry,
  calendar?: Pick<Calendar, 'currentSeason'>,
  land?: LandSource,
  isLotTile?: (x: number, y: number) => boolean,
  focusTile?: () => TilePoint,
): ReadonlyFarmState {
  const landView: Partial<ReadonlyFarmState> = land
    ? { getTileAccess: (x, y) => land.tileAccess(x, y), getPlotBlocks: () => land.blocks, getFocusTile: () => land.playableCenter }
    : {};
  return {
    ...landView,
    ...(isLotTile ? { isLotTile } : {}),
    ...(focusTile ? { getFocusTile: focusTile } : {}),
    width: grid.width,
    height: grid.height,
    getPlot: (x, y) => grid.get(x, y),
    getCropDefinition: (cropId) => registry.get(cropId),
    getCropDefinitions: () => registry.all(),
    getSeason: () => calendar?.currentSeason,
  };
}
