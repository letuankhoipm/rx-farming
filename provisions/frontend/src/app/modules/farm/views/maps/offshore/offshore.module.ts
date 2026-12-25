import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { AquaSharedModule } from '../aqua-shared/aqua-shared.module';
import { OffshoreComponent } from './offshore.component';

const routes: Routes = [{ path: '', component: OffshoreComponent }];

/** The Offshore region, loaded when first opened (see `WORLD_ROUTES`). */
@NgModule({
  declarations: [OffshoreComponent],
  imports: [CommonModule, RouterModule.forChild(routes), AquaSharedModule],
})
export class OffshoreModule {}
