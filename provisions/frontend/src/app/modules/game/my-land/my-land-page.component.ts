import { ChangeDetectionStrategy, Component } from '@angular/core';

/** `/game/my-land`: the player's land. The game screen is the shared `app-garden`; the mode comes from the route. */
@Component({
  selector: 'app-my-land-page',
  templateUrl: './my-land-page.component.html',
  styleUrls: ['./my-land-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class MyLandPageComponent {}
