import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

interface CroplandItem {
  id: number;
  name: string;
  url: string;
  status: string;
  isChit: boolean;
  canHarvest: boolean;
  growthDuration: number;
}

@Component({
    selector: 'app-cropland',
    templateUrl: './cropland.component.html',
    styleUrls: ['./cropland.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class CroplandComponent implements OnInit {
  public listPlant: CroplandItem[] = [
    {
      id: 1,
      name: 'Lily Plant',
      url: 'assets/tree/lily.png',
      status: 'NOT_WATER',
      isChit: false,
      canHarvest: false,
      growthDuration: 200,
    },
    {
      id: 2,
      name: 'Corn Plant',
      url: 'assets/tree/corn.png',
      status: 'WATERED',
      isChit: false,
      canHarvest: false,
      growthDuration: 200,
    },
    {
      id: 3,
      name: 'Small Plant',
      url: 'assets/tree/plant.png',
      status: 'NOT_WATER',
      isChit: true,
      canHarvest: false,
      growthDuration: 200,
    },
  ];

  constructor() {}

  ngOnInit(): void {}
}
