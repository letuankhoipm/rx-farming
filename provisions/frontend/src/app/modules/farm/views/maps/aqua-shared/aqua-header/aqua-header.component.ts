import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { I18nService } from '@settings/index';

/** The title card of a region screen, below the player HUD: the region's name, Back to map, the Aqua Store and the catch to sell. */
@Component({
  selector: 'app-aqua-header',
  templateUrl: './aqua-header.component.html',
  styleUrls: ['./aqua-header.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AquaHeaderComponent {
  @Input({ required: true }) title!: string;
  /** Units of produce waiting to be sold; null hides the catch button (the map). */
  @Input() catchCount: number | null = null;
  /** Shows the button of the Aqua Store. */
  @Input() store = false;

  @Output() readonly back = new EventEmitter<void>();
  @Output() readonly openCatch = new EventEmitter<void>();
  @Output() readonly openStore = new EventEmitter<void>();

  constructor(public readonly i18n: I18nService) {}
}
