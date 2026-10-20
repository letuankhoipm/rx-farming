import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { SeedIcon } from '@core/functions/seed-icon.func';

/** Small SVG picture of a tree or plant, drawn from the colours and form of a `SeedIcon`. */
@Component({
  selector: 'app-seed-icon',
  templateUrl: './seed-icon.component.html',
  styleUrls: ['./seed-icon.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeedIconComponent {
  /** Banana-style leaves: centre, then pairs fanning out and drooping. */
  public readonly frondPaths = ['M32 30 Q10 22 8 44', 'M32 30 Q54 22 56 44', 'M32 30 Q20 8 6 24', 'M32 30 Q44 8 58 24', 'M32 30 Q32 6 32 8'];

  @Input({ required: true }) icon!: SeedIcon;
}
