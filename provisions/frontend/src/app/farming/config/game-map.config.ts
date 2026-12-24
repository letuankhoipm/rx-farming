import { BlockCoord, GameMapConfig } from '../land/land.types';

/**
 * The map of the player's land. Every number of the land lives here: the world of grass, the playable area inside it,
 * the size of a block, and the blocks a new player starts with. Changing the land is a change here only.
 */
export const GAME_MAP_CONFIG: GameMapConfig = {
  // Grass drawn all over; everything outside the playable area is locked for good.
  worldCols: 64,
  worldRows: 48,
  // The only land that can ever be used: 24 x 16 = 384 tiles, paths not counted.
  playableCols: 24,
  playableRows: 16,
  // The land splits into blocks of 8 x 8 (3 x 2 = 6 blocks).
  blockSize: 8,
  // A path of split stone, one tile wide, between two blocks: the playable area is 26 x 17 with it.
  pathWidth: 1,
  // `'center'` puts the playable area in the middle of the world; `{ x, y }` is its top-left tile.
  playableOrigin: 'center',
  // One block of 64 tiles, the same for every new player; the others wait to be unlocked.
  starterBlocks: [{ col: 0, row: 0 }] satisfies BlockCoord[],
};
