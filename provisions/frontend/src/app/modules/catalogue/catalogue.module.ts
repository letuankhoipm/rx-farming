import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';
import { CatalogueComponent } from './catalogue.component';

@NgModule({
  declarations: [CatalogueComponent],
  imports: [CommonModule, SeedIconModule],
  exports: [CatalogueComponent],
})
export class CatalogueModule {}
