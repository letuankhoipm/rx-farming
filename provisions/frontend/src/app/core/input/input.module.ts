import { NgModule } from '@angular/core';
import { KeyboardPanDirective } from './keyboard-pan.directive';

@NgModule({
  declarations: [KeyboardPanDirective],
  exports: [KeyboardPanDirective],
})
export class InputModule {}
