import { Component, Input, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { createArray } from '@core/functions/array.func';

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
  @Input() isWatering: boolean = false;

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

  private _selectedItem: CroplandItem = {
    id: 0,
    name: '',
    url: '',
    status: '',
    isChit: false,
    canHarvest: false,
    growthDuration: 0,
  };

  constructor() {}

  ngOnInit(): void {}

  public onClick(item: CroplandItem): void {
    this._selectedItem = item;
    if (this.isWatering) {
      this._onHandleWatering();
    }
  }

  private _onHandleWatering(): void {
    this.listPlant = this.listPlant.map((p: CroplandItem) => ({
      ...p,
      status: p.id === this._selectedItem.id ? 'WATERED' : p.status,
    }));
  }
}
