/** A tile of the world. */
export interface TilePoint {
  x: number;
  y: number;
}

/** A block by its column and row inside the playable area (block `(0, 0)` is its top-left one). */
export interface BlockCoord {
  col: number;
  row: number;
}

/** Shape of the land; see `GAME_MAP_CONFIG`. */
export interface GameMapConfig {
  /** Size of the world in tiles: grass everywhere. */
  worldCols: number;
  worldRows: number;
  /** Size of the land of the blocks in tiles, paths not counted; the rest of the world stays locked. */
  playableCols: number;
  playableRows: number;
  /** Side of a block in tiles. A playable size that is not a multiple of it ends in smaller blocks. */
  blockSize: number;
  /** Width in tiles of the paved path between two blocks (never farmed). Left out or 0: the blocks touch. */
  pathWidth?: number;
  /** Top-left tile of the playable area, or `'center'` for the middle of the world. */
  playableOrigin: TilePoint | 'center';
  /** Blocks unlocked in a new game. */
  starterBlocks: readonly BlockCoord[];
}

/** A config made consistent: whole numbers, the playable area inside the world, blocks that exist. */
export interface MapLayout {
  worldCols: number;
  worldRows: number;
  blockSize: number;
  /** The playable area in world tiles: the blocks and the paths between them. */
  playable: { x: number; y: number; cols: number; rows: number };
  /** The land of the blocks alone, paths not counted (the config's playable size, cut to the world). */
  landCols: number;
  landRows: number;
  /** Tiles of path between two blocks. */
  pathWidth: number;
  /** How many blocks across and down. */
  blockCols: number;
  blockRows: number;
  starterBlocks: readonly BlockCoord[];
}

/** `unlocked`: its tiles can be used. `locked-purchasable`: inside the playable area, waiting to be bought. */
export type PlotBlockStatus = 'unlocked' | 'locked-purchasable';

export interface PlotBlock {
  /** `block-<col>-<row>`. */
  id: string;
  col: number;
  row: number;
  /** Its tiles, in world coordinates. */
  x: number;
  y: number;
  width: number;
  height: number;
  status: PlotBlockStatus;
}

/**
 * What the player may do with a tile. `available`: inside an unlocked block. `locked-purchasable`: inside a block that
 * can be unlocked. `path`: the paved path between blocks, inside the playable area but never farmed. `locked`: outside
 * the playable area, never usable.
 */
export type TileAccess = 'available' | 'locked-purchasable' | 'path' | 'locked';

/** What the save keeps of the land: the ids of the unlocked blocks. */
export interface PlotBlockSave {
  unlocked: string[];
}
