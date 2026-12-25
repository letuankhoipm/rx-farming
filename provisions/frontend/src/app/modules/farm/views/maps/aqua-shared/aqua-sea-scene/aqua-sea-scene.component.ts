import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** The open sea of the sea regions: sky and sun, moving waves, and the plots (the content) floating on the water. */
@Component({
  selector: 'app-aqua-sea-scene',
  templateUrl: './aqua-sea-scene.component.html',
  styleUrls: ['./aqua-sea-scene.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AquaSeaSceneComponent {
  /** Darker, deeper water (offshore). */
  @Input() deep = false;
  /** A storm: grey sky, rain, higher waves. */
  @Input() stormy = false;
}
