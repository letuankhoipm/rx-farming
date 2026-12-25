import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GardenComponent } from './garden.component';
import { LivestockModule } from './livestock/livestock.module';
import { CroplandModule } from '@core/components/cropland/cropland.module';
import { ConfirmModalModule } from '@components/confirm-modal/confirm-modal.module';
import { EnvControlModule } from '@components/env-control/env-control.module';
import { ToolbarModule } from '@components/toolbar/toolbar.module';
import { InputModule } from '@core/input/input.module';
import { FarmCanvasModule } from '@components/farm-canvas/farm-canvas.module';
import { CatalogueModule } from '@modules/catalogue/catalogue.module';
import { InventoryModule } from '@modules/inventory/inventory.module';
import { ShopModule } from '@modules/shop/shop.module';
import { WarehouseModule } from '@modules/warehouse/warehouse.module';
import { SeasonDebugModule } from '@components/season-debug/season-debug.module';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';
import { SoundToggleModule } from '@components/sound-toggle/sound-toggle.module';
import { HouseDoorDialogModule } from '@components/house-door-dialog/house-door-dialog.module';
import { SeedPickerModalModule } from '@components/seed-picker-modal/seed-picker-modal.module';

/** The game screen shared by the game routes (`MyLandModule`, `DemoFarmModule`): they differ only by their mode and page. */
@NgModule({
  declarations: [GardenComponent],
  exports: [GardenComponent],
  imports: [
    CommonModule,
    CroplandModule,
    ToolbarModule,
    ConfirmModalModule,
    EnvControlModule,
    FarmCanvasModule,
    HouseDoorDialogModule,
    InputModule,
    SeasonDebugModule,
    SeedIconModule,
    SeedPickerModalModule,
    SoundToggleModule,
    WarehouseModule,
    ShopModule,
    InventoryModule,
    CatalogueModule,
    LivestockModule,
  ],
})
export class GardenModule {}
