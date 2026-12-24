import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';
import { WarehouseComponent } from './warehouse.component';

@NgModule({
  declarations: [WarehouseComponent],
  imports: [CommonModule, SeedIconModule],
  exports: [WarehouseComponent],
})
export class WarehouseModule {}
