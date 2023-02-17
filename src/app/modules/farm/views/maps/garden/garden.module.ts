import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GardenComponent } from './garden.component';
import { RouterModule, Routes } from '@angular/router';
import { CroplandModule } from '@core/components/cropland/cropland.module';
import { ToolbarModule } from '@components/toolbar/toolbar.module';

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
  ],
})
export class GardenModule {}
