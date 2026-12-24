import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild } from '@angular/core';
import { I18nService } from '@settings/index';

/**
 * What the door of the house says until the inside exists: a placeholder dialog. `closed` is the hook to replace with
 * the scene inside, sleeping through the night and saving the game.
 */
@Component({
  selector: 'app-house-door-dialog',
  templateUrl: './house-door-dialog.component.html',
  styleUrls: ['./house-door-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class HouseDoorDialogComponent {
  @Input() open = false;
  @Output() readonly closed = new EventEmitter<void>();

  @ViewChild('okButton')
  public set okButton(button: ElementRef<HTMLButtonElement> | undefined) {
    button?.nativeElement.focus();
  }

  constructor(public readonly i18n: I18nService) {}

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.closed.emit();
  }
}
