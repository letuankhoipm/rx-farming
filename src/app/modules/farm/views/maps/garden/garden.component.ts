import { Component, OnInit } from '@angular/core';
import { createArray } from '@core/functions/array.func';

@Component({
  selector: 'app-garden',
  templateUrl: './garden.component.html',
  styleUrls: ['./garden.component.scss'],
})
export class GardenComponent implements OnInit {
  public landArr = createArray(1, 60, 1);
  public isWateringAction = false;
  constructor() {}

  ngOnInit(): void {}

  public onHandleWatering(event: any): void {
    if (!event) return;
    this.isWateringAction = event;
  }
}
