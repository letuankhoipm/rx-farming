import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { WarehouseGain, WarehouseItem } from './warehouse-item.func';

/** The warehouse: a dialog with the produce in stock, and a short "+N" note after each harvest. Display only. */
@Component({
  selector: 'app-warehouse',
  templateUrl: './warehouse.component.html',
  styleUrls: ['./warehouse.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class WarehouseComponent {
  @Input() open = false;
  @Input() items: readonly WarehouseItem[] = [];
  /** The latest harvest; each new one replaces the note on screen. */
  @Input() gain: WarehouseGain | null = null;

  @Output() readonly closed = new EventEmitter<void>();

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.close();
  }

  public close(): void {
    this.closed.emit();
  }
}
