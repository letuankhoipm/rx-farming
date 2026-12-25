import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FarmModeSwitchComponent } from './farm-mode-switch/farm-mode-switch.component';
import { LivestockBarnDialogComponent } from './livestock-barn-dialog/livestock-barn-dialog.component';
import { LivestockBuildDialogComponent } from './livestock-build-dialog/livestock-build-dialog.component';
import { LivestockBuyDialogComponent } from './livestock-buy-dialog/livestock-buy-dialog.component';
import { LivestockPanelComponent } from './livestock-panel/livestock-panel.component';
import { LivestockPenDialogComponent } from './livestock-pen-dialog/livestock-pen-dialog.component';
import { LivestockToolbarComponent } from './livestock-toolbar/livestock-toolbar.component';

const LIVESTOCK_PARTS = [
  FarmModeSwitchComponent,
  LivestockToolbarComponent,
  LivestockBuildDialogComponent,
  LivestockBuyDialogComponent,
  LivestockBarnDialogComponent,
  LivestockPenDialogComponent,
  LivestockPanelComponent,
];

/** The livestock side of the farm screen (RXF-018). The page provides `LivestockUiStore` and `LivestockController`. */
@NgModule({
  declarations: LIVESTOCK_PARTS,
  exports: LIVESTOCK_PARTS,
  imports: [CommonModule],
})
export class LivestockModule {}
