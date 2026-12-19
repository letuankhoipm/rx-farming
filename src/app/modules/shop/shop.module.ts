import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';
import { ShopComponent } from './shop.component';

@NgModule({
  declarations: [ShopComponent],
  imports: [CommonModule, SeedIconModule],
  exports: [ShopComponent],
})
export class ShopModule {}
