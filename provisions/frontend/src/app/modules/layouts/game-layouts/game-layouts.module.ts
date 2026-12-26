import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameLayoutsComponent } from './game-layouts.component';
import { RouterModule, Routes } from '@angular/router';
import { GameLoadingModule } from '@components/game-loading/game-loading.module';
import { HudResourcesModule } from '@components/hud-resources/hud-resources.module';
import { HudLevelUpModule } from '@components/hud-level-up/hud-level-up.module';
import { GameAdjustModule } from '@components/game-adjust/game-adjust.module';
import { devOnlyGuard } from '@modules/game/game-core/dev-only.guard';
import { provideGameMode } from '@modules/game/game-core/game-modes.config';
import { playerGuard } from '@modules/game/game-core/player.guard';
import { SaveSyncBadgeModule } from '@components/save-sync-badge/save-sync-badge.module';

/**
 * Each game route has a layout of its own, with the mode in its route `providers`: going from one to the other ends one
 * game and starts the other, so the player's land and the demo farm never share state or saves. Both get the HUD, the
 * loading screen and `Esc` → `<app-game-adjust>` (which pauses the game) from the layout.
 */
const routes: Routes = [
  {
    path: 'my-land',
    // A signed-in player (whose cloud save is then put in place) or a guest; anyone else signs in first.
    canActivate: [playerGuard],
    component: GameLayoutsComponent,
    providers: [provideGameMode('my-land')],
    children: [{ path: '', loadChildren: () => import('@modules/game/my-land/my-land.module').then((mod) => mod.MyLandModule) }],
  },
  {
    path: 'demo-farm',
    // Development builds only; a production build is sent to /game/my-land.
    canMatch: [devOnlyGuard],
    component: GameLayoutsComponent,
    providers: [provideGameMode('demo-farm')],
    children: [{ path: '', loadChildren: () => import('@modules/game/demo-farm/demo-farm.module').then((mod) => mod.DemoFarmModule) }],
  },
  // The old address of the game screen.
  { path: 'grass-land', redirectTo: 'my-land', pathMatch: 'full' },
  { path: '', redirectTo: 'my-land', pathMatch: 'full' },
];

@NgModule({
  declarations: [GameLayoutsComponent],
  imports: [CommonModule, RouterModule.forChild(routes), HudResourcesModule, HudLevelUpModule, GameLoadingModule, GameAdjustModule, SaveSyncBadgeModule],
})
export class GameLayoutsModule {}
