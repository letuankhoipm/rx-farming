import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SeedPickerModalComponent } from './seed-picker-modal.component';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';

@NgModule({
  declarations: [SeedPickerModalComponent],
  imports: [CommonModule, SeedIconModule],
  exports: [SeedPickerModalComponent],
})
export class SeedPickerModalModule {}
