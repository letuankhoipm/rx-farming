import { inject, InjectionToken } from '@angular/core';
import { createDemoFarm, DemoFarm, restoreFarm } from '@state/farm/demo-farm';
import { readJson } from '@settings/safe-storage';
import { GAME_MODE } from '../game-mode';
import { InventoryStore } from '../player/inventory.store';
import { PlayerStoreStats } from '../player/player-stats.adapter';
import { PlayerStore } from '../player/player.store';

/** The farming domain of the running game. `PlotGrid` stays its only store of plots: never copy plots into a signal. */
export const FARM = new InjectionToken<DemoFarm>('FARM');

/**
 * The land of the running mode, from its save when there is one, else a new game: one block open, nothing tilled. Crops
 * check and feed the player's level (RXF-019); without a `PlayerStore`, as in some unit tests, every crop is open.
 */
export function createFarm(): DemoFarm {
  const mode = inject(GAME_MODE);
  const player = inject(PlayerStore, { optional: true });
  const farm = createDemoFarm({
    inventory: inject(InventoryStore),
    map: mode.map,
    houseMovable: mode.devTools,
    ...(player && { stats: new PlayerStoreStats(player) }),
  });
  if (mode.saveKey) restoreFarm(farm, readJson(mode.saveKey));
  return farm;
}
