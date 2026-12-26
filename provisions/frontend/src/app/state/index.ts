import { Provider } from '@angular/core';
import { PlayerHudService } from '@components/hud-resources/player-hud.service';
import { AdjustPanelStore } from '@settings/adjust-panel.store';
import { AquaShopStore } from './aqua-shop.store';
import { AquacultureStore } from './aquaculture.store';
import { EnvironmentStore } from './environment.store';
import { FarmSaveService } from './farm-save.service';
import { FarmUiStore } from './farm-ui.store';
import { createFarm, FARM } from './farm.token';
import { GameSessionService } from './game-session.service';
import { InventoryStore } from './inventory.store';
import { LandStore } from './land.store';
import { LevelUnlockService } from './level-unlock.service';
import { LivestockStore } from './livestock.store';
import { PlayerStore } from './player.store';
import { SeaFarmStore } from './sea-farm.store';
import { ShopSaveService } from './shop-save.service';
import { ShopStore } from './shop.store';
import { WarehouseStore } from './warehouse.store';

export * from './aqua-shop.store';
export * from './aquaculture.store';
export * from './cloud-save.service';
export * from './dev-tools.store';
export * from './environment.store';
export * from './farm-save.service';
export * from './farm-ui.store';
export * from './farm.token';
export * from './game-mode';
export * from './game-session.service';
export * from './inventory.store';
export * from './land.store';
export * from './level-unlock.service';
export * from './livestock-ui.store';
export * from './livestock.store';
export * from './local-save-listener';
export * from './player-stats.adapter';
export * from './player.store';
export * from './save-keys';
export * from './sea-farm.store';
export * from './sea-ui.store';
export * from './session.store';
export * from './shop-save.service';
export * from './shop.store';
export * from './warehouse.store';

/**
 * One running game. `GameLayoutsComponent` provides it, so every screen inside shares it and leaving the game ends it.
 * Each game route has its own layout, so `/game/my-land` and `/game/demo-farm` never share a store.
 */
export const GAME_STATE_PROVIDERS: Provider[] = [
  InventoryStore,
  { provide: FARM, useFactory: createFarm },
  EnvironmentStore,
  WarehouseStore,
  LandStore,
  FarmUiStore,
  GameSessionService,
  FarmSaveService,
  AdjustPanelStore,
  PlayerStore,
  ShopStore,
  AquacultureStore,
  SeaFarmStore,
  AquaShopStore,
  LivestockStore,
  LevelUnlockService,
  ShopSaveService,
  { provide: PlayerHudService, useExisting: PlayerStore },
];
