import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameAdjustComponent } from './game-adjust.component';
import { GameAdjustHotkeysComponent } from './tabs/game-adjust-hotkeys/game-adjust-hotkeys.component';
import { GameAdjustSettingsComponent } from './tabs/game-adjust-settings/game-adjust-settings.component';

@NgModule({
  declarations: [GameAdjustComponent, GameAdjustHotkeysComponent, GameAdjustSettingsComponent],
  imports: [CommonModule],
  exports: [GameAdjustComponent],
})
export class GameAdjustModule {}
