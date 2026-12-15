import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { EnvControlComponent } from './env-control.component';

@NgModule({
  declarations: [EnvControlComponent],
  imports: [CommonModule],
  exports: [EnvControlComponent],
})
export class EnvControlModule {}
