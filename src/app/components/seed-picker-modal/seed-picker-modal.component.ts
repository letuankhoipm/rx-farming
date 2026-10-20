import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { SeedOption } from '@core/functions/seed-option.func';

@Component({
  selector: 'app-seed-picker-modal',
  templateUrl: './seed-picker-modal.component.html',
  styleUrls: ['./seed-picker-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeedPickerModalComponent {
  public readonly title = 'Choose the plant to seed';

  @Input() open = false;
  @Input() seeds: readonly SeedOption[] = [];
  @Input() selectedCropId: string | null = null;

  @Output() readonly seedSelected = new EventEmitter<SeedOption>();
  @Output() readonly closed = new EventEmitter<void>();

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.close();
  }

  public select(seed: SeedOption): void {
    this.seedSelected.emit(seed);
  }

  public close(): void {
    this.closed.emit();
  }
}
