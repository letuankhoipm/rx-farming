import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { GardenModule } from '@modules/farm/views/maps/garden/garden.module';
import { WORLD_ROUTES } from '@modules/farm/views/maps/world-routes';
import { DemoFarmPageComponent } from './demo-farm-page.component';
import { DevToolbarComponent } from './dev-toolbar/dev-toolbar.component';

// The garden is the farming land; the world map and the water regions sit next to it (RXF-015).
const routes: Routes = [{ path: '', component: DemoFarmPageComponent }, ...WORLD_ROUTES];

@NgModule({
  declarations: [DemoFarmPageComponent, DevToolbarComponent],
  imports: [CommonModule, RouterModule.forChild(routes), GardenModule],
})
export class DemoFarmModule {}
