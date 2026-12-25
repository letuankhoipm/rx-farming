import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { GardenModule } from '@modules/farm/views/maps/garden/garden.module';
import { WORLD_ROUTES } from '@modules/farm/views/maps/world-routes';
import { MyLandPageComponent } from './my-land-page.component';

// The garden is the farming land; the world map and the water regions sit next to it (RXF-015).
const routes: Routes = [{ path: '', component: MyLandPageComponent }, ...WORLD_ROUTES];

@NgModule({
  declarations: [MyLandPageComponent],
  imports: [CommonModule, RouterModule.forChild(routes), GardenModule],
})
export class MyLandModule {}
