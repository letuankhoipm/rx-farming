import { Component, EventEmitter, OnInit, Output, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'app-toolbar',
    templateUrl: './toolbar.component.html',
    styleUrls: ['./toolbar.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ToolbarComponent implements OnInit {
  @Output() $watering = new EventEmitter<boolean>();
  @Output() $seeding = new EventEmitter<boolean>();
  @Output() $harvesting = new EventEmitter<boolean>();

  constructor() {}

  ngOnInit(): void {}

  public onWatering(): void {
    this.$watering.emit(true);
  }

  public onSeeding(): void {
    this.$seeding.emit(true);
  }
}
