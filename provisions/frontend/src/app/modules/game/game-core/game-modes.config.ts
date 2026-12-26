import { inject, Provider } from '@angular/core';
import { GAME_MAP_CONFIG, GameMapConfig, mapConfigFrom } from '@farming/index';
import { readJson } from '@settings/safe-storage';
import { GAME_MODE, GameModeConfig, GameModeId, MY_LAND_GUEST_SAVE_KEY, playerSaveKey, SessionStore } from '@state/index';

/** Storage keys. The demo farm keeps everything under `demo-farm:*`, so it never touches the player's save. */
export const GAME_STORAGE_KEYS = {
  /** A guest's land; a signed-in player's is `playerSaveKey(id)`. */
  myLandSave: MY_LAND_GUEST_SAVE_KEY,
  demoSave: 'demo-farm:save',
  /** Map parameters changed in the dev tools; only the demo farm reads them. */
  demoMap: 'demo-farm:map',
} as const;

/** The player's land: the map of `GAME_MAP_CONFIG`, saved under its own key, no dev tools. */
export function myLandMode(saveKey: string = GAME_STORAGE_KEYS.myLandSave): GameModeConfig {
  return { id: 'my-land', map: GAME_MAP_CONFIG, saveKey, devTools: false };
}

/** The player's land of whoever plays: the signed-in player's own save, else the guest's (RXF-012). */
export function currentPlayerLandMode(): GameModeConfig {
  const user = inject(SessionStore).user();
  return myLandMode(user ? playerSaveKey(user.id) : GAME_STORAGE_KEYS.myLandSave);
}

/** The demo farm: the same map unless the dev tools changed it, its own save, dev tools on, every level unlock open. */
export function demoFarmMode(): GameModeConfig {
  return { id: 'demo-farm', map: demoMapConfig(), saveKey: GAME_STORAGE_KEYS.demoSave, devTools: true, unlockAll: true };
}

/** The map of the demo farm: the default one, with what the dev tools changed (bad values keep the default). */
export function demoMapConfig(): GameMapConfig {
  return mapConfigFrom(readJson(GAME_STORAGE_KEYS.demoMap), GAME_MAP_CONFIG);
}

const MODES: Readonly<Record<GameModeId, () => GameModeConfig>> = { 'my-land': currentPlayerLandMode, 'demo-farm': demoFarmMode };

/** For the `providers` of a game route: the layout and every screen under it run in this mode. */
export function provideGameMode(id: GameModeId): Provider {
  return { provide: GAME_MODE, useFactory: MODES[id] };
}
