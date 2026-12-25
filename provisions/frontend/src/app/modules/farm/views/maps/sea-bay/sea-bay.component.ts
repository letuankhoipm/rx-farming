import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AquaRegionPage } from '../aqua-shared/aqua-region-page';

/** `/game/<mode>/sea-bay`: the sea bay, floating cages of grouper, oyster racks and seaweed lines. */
@Component({
  selector: 'app-sea-bay',
  templateUrl: './sea-bay.component.html',
  styleUrls: ['./sea-bay.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeaBayComponent extends AquaRegionPage {
  protected readonly regionId = 'sea-bay';
}
