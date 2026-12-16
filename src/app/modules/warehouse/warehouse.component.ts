import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { WarehouseGain, WarehouseItem } from './warehouse-item.func';

/** Most entries in one column of the harvest note. */
export const GAIN_COLUMN_SIZE = 6;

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

  /** Rows of the harvest note: it fills a column of up to `GAIN_COLUMN_SIZE`, then starts the next. */
  public gainRows(count: number): string {
    return `repeat(${Math.max(1, Math.min(count, GAIN_COLUMN_SIZE))}, auto)`;
  }

  public close(): void {
    this.closed.emit();
  }
}
