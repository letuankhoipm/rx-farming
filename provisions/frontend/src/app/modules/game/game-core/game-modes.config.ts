import { Provider } from '@angular/core';
import { GAME_MAP_CONFIG, GameMapConfig, mapConfigFrom } from '@farming/index';
import { readJson } from '@settings/safe-storage';
import { GAME_MODE, GameModeConfig, GameModeId } from '@state/index';

/** Storage keys. The demo farm keeps everything under `demo-farm:*`, so it never touches the player's save. */
export const GAME_STORAGE_KEYS = {
  myLandSave: 'my-land:save',
  demoSave: 'demo-farm:save',
  /** Map parameters changed in the dev tools; only the demo farm reads them. */
  demoMap: 'demo-farm:map',
} as const;

/** The player's land: the map of `GAME_MAP_CONFIG`, saved under its own key, no dev tools. */
export function myLandMode(): GameModeConfig {
  return { id: 'my-land', map: GAME_MAP_CONFIG, saveKey: GAME_STORAGE_KEYS.myLandSave, devTools: false };
}

/** The demo farm: the same map unless the dev tools changed it, its own save, dev tools on. */
export function demoFarmMode(): GameModeConfig {
  return { id: 'demo-farm', map: demoMapConfig(), saveKey: GAME_STORAGE_KEYS.demoSave, devTools: true };
}

/** The map of the demo farm: the default one, with what the dev tools changed (bad values keep the default). */
export function demoMapConfig(): GameMapConfig {
  return mapConfigFrom(readJson(GAME_STORAGE_KEYS.demoMap), GAME_MAP_CONFIG);
}

const MODES: Readonly<Record<GameModeId, () => GameModeConfig>> = { 'my-land': myLandMode, 'demo-farm': demoFarmMode };

/** For the `providers` of a game route: the layout and every screen under it run in this mode. */
export function provideGameMode(id: GameModeId): Provider {
  return { provide: GAME_MODE, useFactory: MODES[id] };
}
