import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AquaRegionPage } from '../aqua-shared/aqua-region-page';

/** `/game/<mode>/pond`: the pond, fresh water with net enclosures of tilapia and shrimp. */
@Component({
  selector: 'app-pond',
  templateUrl: './pond.component.html',
  styleUrls: ['./pond.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class PondComponent extends AquaRegionPage {
  protected readonly regionId = 'pond';
}
