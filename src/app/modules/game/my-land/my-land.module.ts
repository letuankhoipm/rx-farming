import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { GardenModule } from '@modules/farm/views/maps/garden/garden.module';
import { MyLandPageComponent } from './my-land-page.component';

const routes: Routes = [{ path: '', component: MyLandPageComponent }];

@NgModule({
  declarations: [MyLandPageComponent],
  imports: [CommonModule, RouterModule.forChild(routes), GardenModule],
})
export class MyLandModule {}
