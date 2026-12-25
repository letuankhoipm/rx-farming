import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { formatDuration } from '../aqua-shared/aqua-format';
import { AquaRegionPage } from '../aqua-shared/aqua-region-page';

/** `/game/<mode>/offshore`: the open sea, cobia cages and pearl oysters, with storms announced ahead. */
@Component({
  selector: 'app-offshore',
  templateUrl: './offshore.component.html',
  styleUrls: ['./offshore.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class OffshoreComponent extends AquaRegionPage {
  protected readonly regionId = 'offshore';

  /** The storm banner: how long until it comes, or until it passes. */
  public readonly stormText = computed(() => {
    const region = this.region();
    if (!region) return '';
    const time = formatDuration(region.stormInMs ?? 0);
    return this.i18n.t(region.storm === 'storm' ? 'storm.raging' : 'storm.warning', { time });
  });
}
