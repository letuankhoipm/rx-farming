import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SoundToggleComponent } from './sound-toggle.component';

@NgModule({
  declarations: [SoundToggleComponent],
  imports: [CommonModule],
  exports: [SoundToggleComponent],
})
export class SoundToggleModule {}
