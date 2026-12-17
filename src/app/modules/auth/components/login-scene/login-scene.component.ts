import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

const ROW_TOPS: readonly number[] = [71, 81, 91];
const PLANTS_PER_ROW = 21;
const PLANT_STEP = 8;

/** The pixel-art farm on the left of the login screen, with the title on a wooden sign. Decorative only. */
@Component({
  selector: 'app-login-scene',
  templateUrl: './login-scene.component.html',
  styleUrls: ['./login-scene.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  host: { 'aria-hidden': 'true' },
})
export class LoginSceneComponent {
  @Input() title = '';
  @Input() tagline = '';

  /** Rice rows of the field; every other row is shifted by half a step so the plants do not line up. */
  public readonly rows = ROW_TOPS.map((y, row) => ({
    y,
    plants: Array.from({ length: PLANTS_PER_ROW }, (_, n) => n * PLANT_STEP - (row % 2) * (PLANT_STEP / 2)),
  }));
}
