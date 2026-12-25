import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { I18nService, TranslationKey } from '@settings/index';
import { FarmMode } from '@state/index';

const MODES: readonly { id: FarmMode; labelKey: TranslationKey; iconSrc: string }[] = [
  { id: 'crops', labelKey: 'livestock.mode.crops', iconSrc: '/assets/icons/livestock/mode-crops.svg' },
  { id: 'livestock', labelKey: 'livestock.mode.livestock', iconSrc: '/assets/icons/livestock/mode-livestock.svg' },
];

/** Crops | Livestock, above the toolbar: which toolbar the farm shows (RXF-018). */
@Component({
  selector: 'app-farm-mode-switch',
  templateUrl: './farm-mode-switch.component.html',
  styleUrls: ['./farm-mode-switch.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class FarmModeSwitchComponent {
  @Input() mode: FarmMode = 'crops';
  @Output() readonly changed = new EventEmitter<FarmMode>();

  public readonly modes = MODES;

  constructor(public readonly i18n: I18nService) {}
}
