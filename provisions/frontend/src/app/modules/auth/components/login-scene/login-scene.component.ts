import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** The title of the login screen on a wooden sign, hung over the pixel-art farm background. Decorative only. */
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
}
