import { Component, OnInit, ChangeDetectionStrategy, ViewChild } from '@angular/core';
import { FarmCanvasComponent } from '@components/farm-canvas/farm-canvas.component';
import { createArray } from '@core/functions/array.func';
import { buildSeedOptions, SeedOption } from '@core/functions/seed-option.func';
import { FarmViewEvents } from '@render/index';
import { createDemoFarm } from './demo-farm';

@Component({
    selector: 'app-garden',
    templateUrl: './garden.component.html',
    styleUrls: ['./garden.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class GardenComponent implements OnInit {
  public landArr = createArray(1, 60, 1);
  public isWateringAction = false;
  public isSeedPickerOpen = false;
  public availableSeeds: SeedOption[] = [];
  public selectedSeed: SeedOption | null = null;
  public readonly farm = createDemoFarm();

  @ViewChild(FarmCanvasComponent) private readonly _canvas?: FarmCanvasComponent;

  constructor() {}

  ngOnInit(): void {}

  public onHandleWatering(event: any): void {
    if (!event) return;
    this.isWateringAction = event;
  }

  public onOpenSeedPicker(): void {
    this.availableSeeds = buildSeedOptions(this.farm.registry, this.farm.inventory);
    this.isSeedPickerOpen = true;
  }

  public onSeedSelected(seed: SeedOption): void {
    this.selectedSeed = seed;
    this.isSeedPickerOpen = false;
  }

  public onCloseSeedPicker(): void {
    this.isSeedPickerOpen = false;
  }

  public onTileHover(tile: FarmViewEvents['tileHover']): void {
    if (tile) this._canvas?.renderer?.setHoverTile(tile.x, tile.y);
    else this._canvas?.renderer?.clearHover();
  }

  /** Demo controller: the renderer only reports clicks; the action is decided here. */
  public onTileClick({ x, y, button }: FarmViewEvents['tileClick']): void {
    if (button !== 0) return;
    const { grid, registry, inventory, planting } = this.farm;
    const plot = grid.get(x, y);
    if (!plot) return;
    if (plot.state === 'untilled') {
      planting.till(x, y);
    } else if (plot.state === 'tilled') {
      if (this.selectedSeed && inventory.count(this.selectedSeed.seedItemId) > 0) {
        planting.plant(x, y, this.selectedSeed.seedItemId);
        return;
      }
      const seedItemId = registry.all()[0].seedItemId;
      inventory.add(seedItemId, 1);
      if (!planting.plant(x, y, seedItemId).ok) inventory.remove(seedItemId, 1);
    } else if (plot.crop?.withered) {
      planting.clearCrop(x, y);
    } else if (plot.crop && plot.crop.stageIndex === registry.get(plot.crop.cropId)!.stages.length - 1) {
      planting.harvest(x, y);
    } else {
      planting.water(x, y);
    }
  }

  public onNextDay(): void {
    this.farm.growth.endDay();
  }
}
