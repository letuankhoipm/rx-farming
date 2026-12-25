import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** A short message at the top of a region screen (how an action went, what the water did). */
@Component({
  selector: 'app-aqua-notice',
  template: '@if (text) { <div class="rxf--notice" role="status">{{ text }}</div> }',
  styleUrls: ['./aqua-notice.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AquaNoticeComponent {
  @Input() text: string | null = null;
}
