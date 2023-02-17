import { Component, OnInit } from '@angular/core';
import { createArray } from '@core/functions/array.func';

@Component({
  selector: 'app-cropland',
  templateUrl: './cropland.component.html',
  styleUrls: ['./cropland.component.scss'],
})
export class CroplandComponent implements OnInit {
  public landArr = createArray(1, 60, 1);

  constructor() {}

  ngOnInit(): void {}
}
