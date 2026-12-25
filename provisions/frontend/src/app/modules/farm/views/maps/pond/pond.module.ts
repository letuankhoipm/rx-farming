import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { AquaSharedModule } from '../aqua-shared/aqua-shared.module';
import { PondComponent } from './pond.component';

const routes: Routes = [{ path: '', component: PondComponent }];

/** The Pond / Lake region, loaded when first opened (see `WORLD_ROUTES`). */
@NgModule({
  declarations: [PondComponent],
  imports: [CommonModule, RouterModule.forChild(routes), AquaSharedModule],
})
export class PondModule {}
