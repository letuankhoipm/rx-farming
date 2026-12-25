import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { AquaSharedModule } from '../aqua-shared/aqua-shared.module';
import { SeaBayComponent } from './sea-bay.component';

const routes: Routes = [{ path: '', component: SeaBayComponent }];

/** The Sea bay region, loaded when first opened (see `WORLD_ROUTES`). */
@NgModule({
  declarations: [SeaBayComponent],
  imports: [CommonModule, RouterModule.forChild(routes), AquaSharedModule],
})
export class SeaBayModule {}
