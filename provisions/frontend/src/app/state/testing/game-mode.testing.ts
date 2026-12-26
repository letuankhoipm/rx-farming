import { Provider } from '@angular/core';
import { firstBlocks, GameMapConfig } from '@farming/index';
import { GAME_MODE, GameModeConfig } from '../game-mode';

/** For specs about farming, not land: a 24 x 16 world that is all playable and all unlocked, tile (0, 0) at its corner. */
export const OPEN_FIELD_MAP: GameMapConfig = {
  worldCols: 24,
  worldRows: 16,
  playableCols: 24,
  playableRows: 16,
  blockSize: 8,
  pathWidth: 0,
  playableOrigin: { x: 0, y: 0 },
  starterBlocks: firstBlocks(6, 3, 2),
};

/** The open field with the dev tools on, every level unlock open (as on the demo farm) and no save. */
export const OPEN_FIELD_MODE: GameModeConfig = { id: 'demo-farm', map: OPEN_FIELD_MAP, saveKey: null, devTools: true, unlockAll: true };

export const provideOpenField = (): Provider => ({ provide: GAME_MODE, useValue: OPEN_FIELD_MODE });
