import { Component, OnInit, ChangeDetectionStrategy, ViewChild, isDevMode } from '@angular/core';
import { FarmCanvasComponent } from '@components/farm-canvas/farm-canvas.component';
import { createArray } from '@core/functions/array.func';
import { buildSeedOptions, SeedOption } from '@core/functions/seed-option.func';
import { FarmViewEvents, TileRect } from '@render/index';
import { createDemoFarm, DEV_GRID } from './demo-farm';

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
  /** Dev tools are shown only in development builds. */
  public readonly isDev = isDevMode();
  /** Dev mode starts with 12 available plots instead of the whole field. */
  public readonly farm = createDemoFarm(this.isDev ? DEV_GRID : undefined);
  /** Dev only: a click, or a drag over several plots, plants the chosen seed already fully grown. */
  public devPlantMature = false;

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
    if (this.isDev && this.devPlantMature && this._devPlantMature(x, y)) return;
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

  public onToggleDevPlantMature(enabled: boolean): void {
    this.devPlantMature = enabled;
    this._canvas?.renderer?.setSelectMode(enabled);
  }

  /** Dev only: a drag over several plots plants every free one in the rectangle. */
  public onTileSelect(rect: TileRect): void {
    if (!this.isDev || !this.devPlantMature) return;
    let planted = false;
    for (let y = rect.y0; y <= rect.y1; y++) {
      for (let x = rect.x0; x <= rect.x1; x++) planted = this._devPlantMature(x, y, false) || planted;
    }
    if (planted) this._canvas?.renderer?.syncAll();
  }

  /**
   * Dev only: tills the plot if needed, plants the chosen seed (or the first tree) and jumps straight to the last
   * growth stage instead of waiting for days to pass. Returns false when nothing was planted; `sync` redraws the
   * field (skipped by the caller that plants many plots at once).
   */
  private _devPlantMature(x: number, y: number, sync = true): boolean {
    const { grid, registry, inventory, planting } = this.farm;
    const plot = grid.get(x, y);
    if (!plot || plot.crop) return false;
    const crop = (this.selectedSeed && registry.get(this.selectedSeed.cropId)) || registry.all().find((c) => c.visual?.kind === 'tree') || registry.all()[0];
    if (!crop) return false;
    if (plot.state === 'untilled' && !planting.till(x, y).ok) return false;

    inventory.add(crop.seedItemId, 1);
    if (!planting.plant(x, y, crop.seedItemId).ok) {
      inventory.remove(crop.seedItemId, 1);
      return false;
    }
    grid.get(x, y)!.crop!.stageIndex = crop.stages.length - 1;
    if (sync) this._canvas?.renderer?.syncAll();
    return true;
  }

  public onNextDay(): void {
    this.farm.growth.endDay();
  }
}
