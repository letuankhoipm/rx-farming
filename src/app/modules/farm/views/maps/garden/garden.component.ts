import { AfterViewInit, Component, OnDestroy, OnInit, ChangeDetectionStrategy, NgZone, ViewChild, isDevMode } from '@angular/core';
import { FarmCanvasComponent } from '@components/farm-canvas/farm-canvas.component';
import { createArray } from '@core/functions/array.func';
import { SeedIcon, seedIcon } from '@core/functions/seed-icon.func';
import { buildSeedOptions, seedLabel, SeedOption } from '@core/functions/seed-option.func';
import { calendarDate, CropInstance, HarvestValue } from '@farming/index';
import { buildWarehouseGain, buildWarehouseItems, WarehouseGain, WarehouseItem } from '@modules/warehouse/warehouse-item.func';
import { FarmViewEvents, TileRect } from '@render/index';
import { createDemoFarm, createDevFarm, DemoFarm } from './demo-farm';

/** How often the environment clock moves; short enough that each second of the countdown shows on time. */
const CLOCK_TICK_MS = 250;
/** Colour of the hovered plot while the remove tool is on. */
const REMOVE_TINT = 0xff4d4d;

/** A living plant the player clicked with the remove tool, waiting for an answer. */
interface PendingRemoval {
  x: number;
  y: number;
  crop: CropInstance;
  label: string;
  icon: SeedIcon;
  ripe: boolean;
}

@Component({
    selector: 'app-garden',
    templateUrl: './garden.component.html',
    styleUrls: ['./garden.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class GardenComponent implements OnInit, AfterViewInit, OnDestroy {
  public landArr = createArray(1, 60, 1);
  public isSeedPickerOpen = false;
  public availableSeeds: SeedOption[] = [];
  public selectedSeed: SeedOption | null = null;
  public isWarehouseOpen = false;
  public warehouseItems: WarehouseItem[] = [];
  public warehouseGain: WarehouseGain | null = null;
  /** While on, a click removes the plant instead of tilling, planting or harvesting. */
  public isRemoving = false;
  public pendingRemoval: PendingRemoval | null = null;
  /** Dev tools are shown only in development builds. */
  public readonly isDev = isDevMode();
  /** Dev mode starts with the crop samples on a field that fills the screen. */
  public readonly farm = this.isDev ? createDevFarm() : createDemoFarm();
  /** Dev only: a click, or a drag over several plots, plants the chosen seed already fully grown. */
  public devPlantMature = false;
  /** No tool in hand: a click changes nothing and a drag moves the view. Dev mode starts this way, to look at the samples. */
  public isCursor = this.isDev;

  /** What the `env-control` HUD shows. */
  public env = envView(this.farm);

  @ViewChild(FarmCanvasComponent) private readonly _canvas?: FarmCanvasComponent;

  private _clockTimer: ReturnType<typeof setInterval> | null = null;
  private _lastTick = 0;
  private _offHarvested: (() => void) | null = null;

  constructor(private readonly _zone: NgZone) {}

  ngOnInit(): void {
    this._offHarvested = this.farm.bus.on('CropHarvested', () => this._refreshWarehouse());
    document.addEventListener('visibilitychange', this._onVisibility);
    this._onVisibility();
  }

  ngOnDestroy(): void {
    this._offHarvested?.();
    document.removeEventListener('visibilitychange', this._onVisibility);
    this._stopClock();
  }

  ngAfterViewInit(): void {
    this._canvas?.renderer?.setLabels(this.farm.labels);
    this._updateSelectMode();
    this._showWeather();
  }

  /** All produce in stock. */
  public get warehouseCount(): number {
    return this.warehouseItems.reduce((sum, item) => sum + item.count, 0);
  }

  public onOpenSeedPicker(): void {
    this.availableSeeds = buildSeedOptions(this.farm.registry, this.farm.inventory);
    this.isSeedPickerOpen = true;
  }

  public onSeedSelected(seed: SeedOption): void {
    this.selectedSeed = seed;
    this.isSeedPickerOpen = false;
    this.isCursor = false;
    this.onToggleRemove(false);
  }

  public onCloseSeedPicker(): void {
    this.isSeedPickerOpen = false;
  }

  public onTileHover(tile: FarmViewEvents['tileHover']): void {
    if (tile) this._canvas?.renderer?.setHoverTile(tile.x, tile.y, this.isRemoving ? REMOVE_TINT : undefined);
    else this._canvas?.renderer?.clearHover();
  }

  /** Demo controller: the renderer only reports clicks; the action is decided here. */
  public onTileClick({ x, y, button }: FarmViewEvents['tileClick']): void {
    if (button !== 0) return;
    const { grid, registry, inventory, planting } = this.farm;
    const plot = grid.get(x, y);
    if (!plot) return;
    if (this.isRemoving) {
      this._removeAt(x, y);
      return;
    }
    if (this.isCursor) return;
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
      const result = planting.harvest(x, y);
      if (result.ok) this._showGain([result.value]);
    }
  }

  /** Harvests every ripe crop at once; the note adds up what they gave. */
  public onHarvestAll(): void {
    this._showGain(this.farm.planting.harvestAll());
  }

  public onToggleRemove(enabled: boolean): void {
    this.isRemoving = enabled;
    this._updateSelectMode();
  }

  /** Puts every tool away, the chosen seed included. */
  public onSelectCursor(): void {
    this.selectedSeed = null;
    this.devPlantMature = false;
    this.isCursor = true;
    this.onToggleRemove(false);
  }

  public onConfirmRemoval(): void {
    const pending = this.pendingRemoval;
    this.pendingRemoval = null;
    // The question was about this very plant; never remove another one that took its place.
    if (pending && this.farm.grid.get(pending.x, pending.y)?.crop === pending.crop) this.farm.planting.removeCrop(pending.x, pending.y);
  }

  public onToggleDevPlantMature(enabled: boolean): void {
    this.devPlantMature = enabled;
    // Without a seed to plant, switching off leaves no tool in hand.
    this.isCursor = !enabled && !this.selectedSeed;
    this._updateSelectMode();
  }

  /** Dev only: a drag over several plots plants every free one in the rectangle. */
  public onTileSelect(rect: TileRect): void {
    if (!this.isDev || !this.devPlantMature || this.isRemoving) return;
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
    const planted = grid.get(x, y)!.crop!;
    planted.stageIndex = crop.stages.length - 1;
    // A crop that sets fruit clusters (banana bunches) rolls them now, as growth would on ripening.
    this.farm.growth.setFruit(planted);
    if (sync) this._canvas?.renderer?.syncAll();
    return true;
  }

  public onNextDay(): void {
    this.farm.growth.endDay();
    this._refreshEnvironment();
  }

  /** Dev only: a storm right away instead of waiting for one. */
  public onDevStartStorm(): void {
    this.farm.environment.startStorm();
    this._refreshEnvironment();
  }

  private _refreshEnvironment(): void {
    this.env = envView(this.farm);
    this._showWeather();
  }

  /** A dead plant goes at once; any other one only after the player confirms. */
  private _removeAt(x: number, y: number): void {
    const { grid, registry, planting } = this.farm;
    const crop = grid.get(x, y)?.crop;
    if (!crop) return;
    if (crop.withered) {
      planting.removeCrop(x, y);
      return;
    }
    const def = registry.get(crop.cropId)!;
    this.pendingRemoval = { x, y, crop, label: seedLabel(def.displayName), icon: seedIcon(def), ripe: crop.stageIndex === def.stages.length - 1 };
  }

  /** Dragging selects plots for dev planting only; with the remove tool on it pans the camera. */
  private _updateSelectMode(): void {
    this._canvas?.renderer?.setSelectMode(this.devPlantMature && !this.isRemoving);
  }

  /** The harvest already added the items to the inventory; the warehouse only has to show them. */
  private _refreshWarehouse(): void {
    this.warehouseItems = buildWarehouseItems(this.farm.registry, this.farm.inventory);
  }

  private _showGain(harvested: readonly HarvestValue[]): void {
    this.warehouseGain = buildWarehouseGain((this.warehouseGain?.id ?? 0) + 1, harvested, this.farm.registry);
  }

  /** A hidden tab pauses the game: the timer is released and the hidden time does not count. */
  private readonly _onVisibility = (): void => {
    if (document.hidden) this._stopClock();
    else this._startClock();
  };

  private _startClock(): void {
    if (this._clockTimer !== null) return;
    this._lastTick = performance.now();
    // Outside the zone, so a tick that changes nothing on screen costs no change detection.
    this._clockTimer = this._zone.runOutsideAngular(() => setInterval(() => this._tickClock(), CLOCK_TICK_MS));
  }

  private _stopClock(): void {
    if (this._clockTimer === null) return;
    clearInterval(this._clockTimer);
    this._clockTimer = null;
  }

  private _showWeather(): void {
    const { weather, isRaining } = this.farm.environment;
    this._canvas?.renderer?.setWeather(weather, isRaining);
  }

  private _tickClock(): void {
    const now = performance.now();
    this.farm.environment.advance(now - this._lastTick);
    this._lastTick = now;
    this._showWeather();
    const next = envView(this.farm);
    if (JSON.stringify(next) !== JSON.stringify(this.env)) this._zone.run(() => (this.env = next));
  }
}

function envView({ environment, calendar }: DemoFarm) {
  const { weather, isRaining, timeOfDay, wateringCountdown, wateringInterval } = environment;
  return { date: calendarDate(calendar.currentDay), weather, isRaining, timeOfDay, wateringCountdown, wateringInterval };
}
