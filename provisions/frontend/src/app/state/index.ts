import { Provider } from '@angular/core';
import { PlayerHudService } from '@state/player/player-hud.service';
import { AdjustPanelStore } from '@settings/adjust-panel.store';
import { AquaShopStore } from './animals/aqua-shop.store';
import { AquacultureStore } from './animals/aquaculture.store';
import { EnvironmentStore } from './farm/environment.store';
import { FarmSaveService } from './farm/farm-save.service';
import { FarmUiStore } from './farm/farm-ui.store';
import { createFarm, FARM } from './farm/farm.token';
import { GameSessionService } from './farm/game-session.service';
import { InventoryStore } from './player/inventory.store';
import { LandStore } from './farm/land.store';
import { LevelUnlockService } from './shop/level-unlock.service';
import { LivestockStore } from './animals/livestock.store';
import { PlayerStore } from './player/player.store';
import { SeaFarmStore } from './animals/sea-farm.store';
import { ShopSaveService } from './shop/shop-save.service';
import { ShopStore } from './shop/shop.store';
import { WarehouseStore } from './warehouse/warehouse.store';

export * from './animals/aqua-shop.store';
export * from './animals/aquaculture.store';
export * from './player/cloud-save.service';
export * from './farm/dev-tools.store';
export * from './farm/environment.store';
export * from './farm/farm-save.service';
export * from './farm/farm-ui.store';
export * from './farm/farm.token';
export * from './game-mode';
export * from './farm/game-session.service';
export * from './player/inventory.store';
export * from './farm/land.store';
export * from './shop/level-unlock.service';
export * from './animals/livestock-ui.store';
export * from './animals/livestock.store';
export * from './player/local-save-listener';
export * from './player/player-stats.adapter';
export * from './player/player.store';
export * from './player/save-keys';
export * from './animals/sea-farm.store';
export * from './animals/sea-ui.store';
export * from './player/session.store';
export * from './shop/shop-save.service';
export * from './shop/shop.store';
export * from './warehouse/warehouse.store';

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
