import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FarmCanvasComponent } from './farm-canvas.component';

@NgModule({
  declarations: [FarmCanvasComponent],
  imports: [CommonModule],
  exports: [FarmCanvasComponent],
})
export class FarmCanvasModule {}
