import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { SeedIcon } from '@core/functions/seed-icon.func';

/** Picture of a crop; a crop without an image file gets a plain fruit in its own colours. */
@Component({
  selector: 'app-seed-icon',
  templateUrl: './seed-icon.component.html',
  styleUrls: ['./seed-icon.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeedIconComponent {
  @Input({ required: true }) icon!: SeedIcon;

  public failedImage: string | null = null;
}
