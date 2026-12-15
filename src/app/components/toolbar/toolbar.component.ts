import { Component, EventEmitter, Input, OnInit, Output, ChangeDetectionStrategy } from '@angular/core';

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

  @Output() $seeding = new EventEmitter<boolean>();
  @Output() $harvesting = new EventEmitter<boolean>();
  @Output() $warehouse = new EventEmitter<boolean>();
  /** Asks to turn the remove tool on (`true`) or off. */
  @Output() $remove = new EventEmitter<boolean>();

  constructor() {}

  ngOnInit(): void {}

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
}
