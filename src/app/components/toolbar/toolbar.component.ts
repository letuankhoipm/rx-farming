import { Component, EventEmitter, OnInit, Output } from '@angular/core';

@Component({
  selector: 'app-toolbar',
  templateUrl: './toolbar.component.html',
  styleUrls: ['./toolbar.component.scss'],
})
export class ToolbarComponent implements OnInit {
  @Output() $watering = new EventEmitter<boolean>();
  @Output() $harvesting = new EventEmitter<boolean>();

  constructor() {}

  ngOnInit(): void {}

  public onWatering(): void {
    this.$watering.emit(true);
  }
}
