import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild } from '@angular/core';

/** Asks the player before an action that cannot be undone. The content goes between the tags; closing it any other way cancels. */
@Component({
  selector: 'app-confirm-modal',
  templateUrl: './confirm-modal.component.html',
  styleUrls: ['./confirm-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ConfirmModalComponent {
  @Input() open = false;
  @Input({ required: true }) title!: string;
  @Input() confirmLabel = 'OK';
  @Input() cancelLabel = 'Cancel';
  @Input() closeLabel = 'Close';

  @Output() readonly confirmed = new EventEmitter<void>();
  @Output() readonly cancelled = new EventEmitter<void>();

  /** The safe choice gets the focus when the dialog appears. */
  @ViewChild('cancelButton')
  public set cancelButton(button: ElementRef<HTMLButtonElement> | undefined) {
    button?.nativeElement.focus();
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.cancelled.emit();
  }
}
