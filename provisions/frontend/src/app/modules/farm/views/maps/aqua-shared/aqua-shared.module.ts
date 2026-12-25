import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AquaActionsComponent } from './aqua-actions/aqua-actions.component';
import { AquaCatchDialogComponent } from './aqua-catch-dialog/aqua-catch-dialog.component';
import { AquaHeaderComponent } from './aqua-header/aqua-header.component';
import { AquaNoticeComponent } from './aqua-notice/aqua-notice.component';
import { AquaPlotPanelComponent } from './aqua-plot-panel/aqua-plot-panel.component';
import { AquaPlotComponent } from './aqua-plot/aqua-plot.component';
import { AquaSeaSceneComponent } from './aqua-sea-scene/aqua-sea-scene.component';
import { AquaStoreComponent } from './aqua-store/aqua-store.component';

const PARTS = [
  AquaActionsComponent,
  AquaCatchDialogComponent,
  AquaHeaderComponent,
  AquaNoticeComponent,
  AquaPlotComponent,
  AquaPlotPanelComponent,
  AquaSeaSceneComponent,
  AquaStoreComponent,
];

/** The pieces the water regions (pond, sea bay, offshore) and the world map share, the Aqua Store among them; each region is a module of its own. */
@NgModule({
  declarations: PARTS,
  exports: PARTS,
  imports: [CommonModule],
})
export class AquaSharedModule {}
