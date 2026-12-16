import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameLayoutsComponent } from './game-layouts.component';
import { RouterModule, Routes } from '@angular/router';
import { ToolbarModule } from '@components/toolbar/toolbar.module';
import { HudResourcesModule } from '@components/hud-resources/hud-resources.module';
import { PlayerHudService } from '@components/hud-resources/player-hud.service';
import { PlayerStore } from '@state/index';

const routes: Routes = [
  {
    path: '',
    component: GameLayoutsComponent,
    children: [
      {
        path: 'grass-land',
        loadChildren: () =>
          import('@modules/farm/views/maps/garden/garden.module').then(
            (mod) => mod.GardenModule
          ),
      },
      { path: '', redirectTo: 'grass-land', pathMatch: 'full' },
    ],
  },
];

@NgModule({
  declarations: [GameLayoutsComponent],
  imports: [CommonModule, RouterModule.forChild(routes), HudResourcesModule],
  providers: [PlayerStore, { provide: PlayerHudService, useExisting: PlayerStore }],
})
export class GameLayoutsModule {}
