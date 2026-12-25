import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ConfirmModalModule } from '@components/confirm-modal/confirm-modal.module';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';
import { WarehouseComponent } from './warehouse.component';

@NgModule({
  declarations: [WarehouseComponent],
  imports: [CommonModule, ConfirmModalModule, SeedIconModule],
  exports: [WarehouseComponent],
})
export class WarehouseModule {}
