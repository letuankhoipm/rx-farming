import { Component, ElementRef, EventEmitter, HostListener, Input, OnInit, Output, QueryList, ViewChildren, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'app-toolbar',
    templateUrl: './toolbar.component.html',
    styleUrls: ['./toolbar.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ToolbarComponent implements OnInit {
  /** Items in stock, shown on the WAREHOUSE button. */
  @Input() warehouseCount = 0;
  /** Whether the remove tool is on. */
  @Input() removing = false;
  /** Whether the cursor (no tool) is on. */
  @Input() cursor = false;
  /** Off while a dialog covers the toolbar. */
  @Input() shortcutsEnabled = true;

  @Output() $seeding = new EventEmitter<boolean>();
  @Output() $harvesting = new EventEmitter<boolean>();
  @Output() $warehouse = new EventEmitter<boolean>();
  /** Asks to turn the remove tool on (`true`) or off. */
  @Output() $remove = new EventEmitter<boolean>();

  @ViewChildren('tool') private readonly _tools!: QueryList<ElementRef<HTMLButtonElement>>;

  /** Puts every tool away. */
  @Output() $cursor = new EventEmitter<boolean>();

  constructor() {}

  ngOnInit(): void {}

  /** Keys 1-9 press the tool at that position. Reads the physical key: some layouts type letters on the number row. */
  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    if (!this.shortcutsEnabled || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
    if (digit) this._tools.get(Number(digit) - 1)?.nativeElement.click();
  }

  public onSeeding(): void {
    this.$seeding.emit(true);
  }

  public onHarvesting(): void {
    this.$harvesting.emit(true);
  }

  public onWarehouse(): void {
    this.$warehouse.emit(true);
  }

  public onRemove(): void {
    this.$remove.emit(!this.removing);
  }

  public onCursor(): void {
    this.$cursor.emit(true);
  }
}
