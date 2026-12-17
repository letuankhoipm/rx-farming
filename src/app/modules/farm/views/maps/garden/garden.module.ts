import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GardenComponent } from './garden.component';
import { RouterModule, Routes } from '@angular/router';
import { CroplandModule } from '@core/components/cropland/cropland.module';
import { ConfirmModalModule } from '@components/confirm-modal/confirm-modal.module';
import { EnvControlModule } from '@components/env-control/env-control.module';
import { ToolbarModule } from '@components/toolbar/toolbar.module';
import { InputModule } from '@core/input/input.module';
import { FarmCanvasModule } from '@components/farm-canvas/farm-canvas.module';
import { WarehouseModule } from '@modules/warehouse/warehouse.module';
import { SeasonDebugModule } from '@components/season-debug/season-debug.module';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';
import { SoundToggleModule } from '@components/sound-toggle/sound-toggle.module';
import { SeedPickerModalModule } from '@components/seed-picker-modal/seed-picker-modal.module';

const routes: Routes = [
  {
    path: '',
    component: GardenComponent,
  },
];

@NgModule({
  declarations: [GardenComponent],
  imports: [
    CommonModule,
    CroplandModule,
    RouterModule.forChild(routes),
    ToolbarModule,
    ConfirmModalModule,
    EnvControlModule,
    FarmCanvasModule,
    InputModule,
    SeasonDebugModule,
    SeedIconModule,
    SeedPickerModalModule,
    SoundToggleModule,
    WarehouseModule,
  ],
})
export class GardenModule {}
