import { Provider } from '@angular/core';
import { AdjustPanelStore } from '@settings/adjust-panel.store';
import { EnvironmentStore } from './environment.store';
import { FarmUiStore } from './farm-ui.store';
import { createFarm, FARM } from './farm.token';
import { GameSessionService } from './game-session.service';
import { InventoryStore } from './inventory.store';
import { WarehouseStore } from './warehouse.store';

export * from './environment.store';
export * from './farm-ui.store';
export * from './farm.token';
export * from './game-session.service';
export * from './inventory.store';
export * from './player.store';
export * from './warehouse.store';

/** One running game. `GameLayoutsComponent` provides it, so every screen inside shares it and leaving the game ends it. */
export const GAME_STATE_PROVIDERS: Provider[] = [
  InventoryStore,
  { provide: FARM, useFactory: createFarm },
  EnvironmentStore,
  WarehouseStore,
  FarmUiStore,
  GameSessionService,
  AdjustPanelStore,
];
