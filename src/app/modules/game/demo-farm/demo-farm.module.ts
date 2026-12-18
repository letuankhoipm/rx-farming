import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { GardenModule } from '@modules/farm/views/maps/garden/garden.module';
import { DemoFarmPageComponent } from './demo-farm-page.component';
import { DevToolbarComponent } from './dev-toolbar/dev-toolbar.component';

const routes: Routes = [{ path: '', component: DemoFarmPageComponent }];

@NgModule({
  declarations: [DemoFarmPageComponent, DevToolbarComponent],
  imports: [CommonModule, RouterModule.forChild(routes), GardenModule],
})
export class DemoFarmModule {}
