import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { ConfirmModalModule } from '@components/confirm-modal/confirm-modal.module';
import { AquaSharedModule } from '../aqua-shared/aqua-shared.module';
import { RegionLockDialogComponent } from './region-lock-dialog/region-lock-dialog.component';
import { WorldMapComponent } from './world-map.component';

const routes: Routes = [{ path: '', component: WorldMapComponent }];

/** The world map, loaded when first opened (see `WORLD_ROUTES`). */
@NgModule({
  declarations: [WorldMapComponent, RegionLockDialogComponent],
  imports: [CommonModule, RouterModule.forChild(routes), AquaSharedModule, ConfirmModalModule],
})
export class WorldMapModule {}
