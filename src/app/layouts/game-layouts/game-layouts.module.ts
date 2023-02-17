import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameLayoutsComponent } from './game-layouts.component';
import { RouterModule, Routes } from '@angular/router';
import { ToolbarModule } from '@components/toolbar/toolbar.module';

const routes: Routes = [
  {
    path: 'grass-land',
    loadChildren: () =>
      import('@modules/farm/views/maps/garden/garden.module').then(
        (mod) => mod.GardenModule
      ),
  },
];

@NgModule({
  declarations: [GameLayoutsComponent],
  imports: [CommonModule, RouterModule.forChild(routes)],
})
export class GameLayoutsModule {}
