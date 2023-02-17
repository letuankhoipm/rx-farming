import { Component, OnInit } from '@angular/core';
import { createArray } from '@core/functions/array.func';

@Component({
  selector: 'app-garden',
  templateUrl: './garden.component.html',
  styleUrls: ['./garden.component.scss'],
})
export class GardenComponent implements OnInit {
  public landArr = createArray(1, 60, 1);
  constructor() {}

  ngOnInit(): void {}
}
