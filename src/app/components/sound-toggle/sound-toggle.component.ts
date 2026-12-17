import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

/** Button that switches the sound off and on. */
@Component({
  selector: 'app-sound-toggle',
  templateUrl: './sound-toggle.component.html',
  styleUrls: ['./sound-toggle.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SoundToggleComponent {
  @Input({ required: true }) muted!: boolean;
  @Output() toggled = new EventEmitter<void>();
}
