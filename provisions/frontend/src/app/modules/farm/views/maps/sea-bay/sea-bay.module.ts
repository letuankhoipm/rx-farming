import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { ConfirmModalModule } from '@components/confirm-modal/confirm-modal.module';
import { InputModule } from '@core/input/input.module';
import { AquaSharedModule } from '../aqua-shared/aqua-shared.module';
import { SeaBayComponent } from './sea-bay.component';
import { SeaDevPanelComponent } from './sea-dev-panel/sea-dev-panel.component';
import { SeaGridComponent } from './sea-grid/sea-grid.component';
import { SeaInventoryDialogComponent } from './sea-inventory-dialog/sea-inventory-dialog.component';
import { SeaStockDialogComponent } from './sea-stock-dialog/sea-stock-dialog.component';
import { SeaTankDialogComponent } from './sea-tank-dialog/sea-tank-dialog.component';
import { SeaToolbarComponent } from './sea-toolbar/sea-toolbar.component';
import { SeaUnderwaterComponent } from './underwater/sea-underwater.component';
import { SeaSurfaceComponent } from './surface/sea-surface.component';
import { SeaWeatherHudComponent } from './weather/sea-weather-hud/sea-weather-hud.component';

const routes: Routes = [{ path: '', component: SeaBayComponent }];

/** The parts of the Sea bay screen, for the page and its specs. */
export const SEA_BAY_PARTS = [
  SeaGridComponent,
  SeaToolbarComponent,
  SeaStockDialogComponent,
  SeaInventoryDialogComponent,
  SeaTankDialogComponent,
  SeaUnderwaterComponent,
  SeaDevPanelComponent,
  SeaSurfaceComponent,
  SeaWeatherHudComponent,
];

/** The parts of the Sea bay screen, without its route: the specs declare the page with them. */
@NgModule({
  declarations: SEA_BAY_PARTS,
  exports: SEA_BAY_PARTS,
  imports: [CommonModule, InputModule],
})
export class SeaBayPartsModule {}

/** The Sea bay region (RXF-016), loaded when first opened (see `WORLD_ROUTES`). */
@NgModule({
  declarations: [SeaBayComponent],
  imports: [CommonModule, RouterModule.forChild(routes), AquaSharedModule, ConfirmModalModule, SeaBayPartsModule],
})
export class SeaBayModule {}
