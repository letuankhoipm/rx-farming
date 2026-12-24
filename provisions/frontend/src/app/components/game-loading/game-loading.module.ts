import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameLoadingComponent } from './game-loading.component';

@NgModule({
  declarations: [GameLoadingComponent],
  imports: [CommonModule],
  exports: [GameLoadingComponent],
})
export class GameLoadingModule {}
