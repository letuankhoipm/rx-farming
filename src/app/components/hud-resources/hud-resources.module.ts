import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HudCurrencyComponent } from './hud-currency/hud-currency.component';
import { HudXpBarComponent } from './hud-xp-bar/hud-xp-bar.component';
import { HudResourcesComponent } from './hud-resources.component';

@NgModule({
  declarations: [HudResourcesComponent, HudCurrencyComponent, HudXpBarComponent],
  imports: [CommonModule],
  exports: [HudResourcesComponent],
})
export class HudResourcesModule {}
