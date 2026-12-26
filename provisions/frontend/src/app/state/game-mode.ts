import { InjectionToken } from '@angular/core';
import { GAME_MAP_CONFIG, GameMapConfig } from '@farming/index';

export type GameModeId = 'my-land' | 'demo-farm';

/** What makes one game route differ from another; the screens and the domain are the same. */
export interface GameModeConfig {
  id: GameModeId;
  /** Shape of the land. */
  map: GameMapConfig;
  /** `localStorage` key of the save; `null` keeps nothing (a game that ends with the page). */
  saveKey: string | null;
  /** The dev controls of the garden (season debug, plant mature). */
  devTools: boolean;
  /** Everything that needs a level is open, whatever the player's level (the demo farm). The level still counts XP. */
  unlockAll?: boolean;
}

/**
 * The mode of the running game, provided by its route (see `GAME_MODES` in `@modules/game/game-core`). Without a route,
 * as in unit tests, it is the player's land with no save, so nothing is read from or written to storage.
 */
export const GAME_MODE = new InjectionToken<GameModeConfig>('GAME_MODE', {
  providedIn: 'root',
  factory: () => ({ id: 'my-land', map: GAME_MAP_CONFIG, saveKey: null, devTools: false }),
});
