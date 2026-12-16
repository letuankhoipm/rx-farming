import { AfterViewInit, Component, ChangeDetectionStrategy, effect, Inject, Injector, HostListener, ViewChild, isDevMode } from '@angular/core';
import { FarmCanvasComponent } from '@components/farm-canvas/farm-canvas.component';
import { seedIcon } from '@core/functions/seed-icon.func';
import { seedLabel } from '@core/functions/seed-option.func';
import { HarvestValue } from '@farming/index';
import { FarmViewEvents, TileRect } from '@render/index';
import { EnvironmentStore, FARM, FarmUiStore, GameSessionService, WarehouseStore } from '@state/index';
import { DemoFarm } from './demo-farm';

/** Apple keyboards use Command as the main shortcut key; Windows and Linux use Ctrl. */
const IS_MAC = /Mac|iPhone|iPad/i.test(navigator.platform);

/** Colour of the hovered plot while the remove tool is on. */
const REMOVE_TINT = 0xff4d4d;

/** Colour of the hovered plot while the harvest tool is on and the crop there is ripe. */
const RIPE_TINT = 0x7cfc5a;

/** The garden screen: turns clicks on the field into farming actions. All state lives in the stores of `@state`. */
@Component({
    selector: 'app-garden',
    templateUrl: './garden.component.html',
    styleUrls: ['./garden.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class GardenComponent implements AfterViewInit {
  /** Dev tools are shown only in development builds. */
  public readonly isDev = isDevMode();

  @ViewChild(FarmCanvasComponent) private readonly _canvas?: FarmCanvasComponent;

  /** What the sickle cut in the drag in progress; shown as one note when the drag ends. */
  private _sweepGain: HarvestValue[] = [];

  constructor(
    @Inject(FARM) public readonly farm: DemoFarm,
    public readonly session: GameSessionService,
    public readonly environment: EnvironmentStore,
    public readonly warehouse: WarehouseStore,
    public readonly ui: FarmUiStore,
    private readonly _injector: Injector,
  ) {}

  /** Cmd + 1 on macOS, Ctrl + 1 elsewhere flips the "Dev: plant mature" switch (development builds only). Reads the physical key, like the toolbar shortcuts. */
  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    const primary = IS_MAC ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    if (!this.isDev || event.repeat || !primary || event.altKey || event.shiftKey) return;
    if (event.code !== 'Digit1' && event.code !== 'Numpad1') return;
    event.preventDefault();
    this.ui.setDevPlantMature(!this.ui.devPlantMature());
  }

  /** W/A/S/D move the map: the renderer camera keeps it within the field. */
  public readonly panView = (dx: number, dy: number): void => this._canvas?.renderer?.camera.panBy(dx, dy);

  ngAfterViewInit(): void {
    const renderer = this._canvas?.renderer;
    if (!renderer) return;
    renderer.setLabels(this.farm.labels);
    // Straight from the renderer, outside the zone: the highlight is drawn by Pixi and needs no change detection.
    renderer.on('tileHover', (tile) => {
      if (this.ui.isHarvesting()) {
        // Only a ripe crop lights up, and only for the single tool: the sickle cuts whatever it passes over.
        if (tile && this.ui.harvestTool() === 'single' && this._isRipe(tile.x, tile.y)) renderer.setHoverTile(tile.x, tile.y, RIPE_TINT);
        else renderer.clearHover();
      } else if (tile) renderer.setHoverTile(tile.x, tile.y, this.ui.isRemoving() ? REMOVE_TINT : undefined);
      else renderer.clearHover();
    });
    effect(() => renderer.setSelectMode(this.ui.isSelecting()), { injector: this._injector });
    effect(() => renderer.setSweepMode(this.ui.isSweeping()), { injector: this._injector });
    effect(() => renderer.setWeather(this.environment.weather(), this.environment.isRaining()), { injector: this._injector });
  }

  /** Demo controller: the renderer only reports clicks; the action is decided here. */
  public onTileClick({ x, y, button }: FarmViewEvents['tileClick']): void {
    if (button !== 0) return;
    const { grid, registry, inventory, planting } = this.farm;
    const plot = grid.get(x, y);
    if (!plot) return;
    if (this.ui.isRemoving()) {
      this._removeAt(x, y);
      return;
    }
    if (this.ui.isCursor()) return;
    if (this.ui.isHarvesting()) {
      // A click on an empty plot or an unripe crop does nothing; the sickle works through `tileSweep` instead.
      if (this.ui.harvestTool() === 'single') this._harvestAt(x, y);
      return;
    }
    if (this.isDev && this.ui.devPlantMature() && this._devPlantMature(x, y)) return;
    if (plot.state === 'untilled') {
      planting.till(x, y);
    } else if (plot.state === 'tilled') {
      const seed = this.ui.selectedSeed();
      if (seed && inventory.count(seed.seedItemId) > 0) {
        planting.plant(x, y, seed.seedItemId);
        return;
      }
      const seedItemId = registry.all()[0].seedItemId;
      inventory.add(seedItemId, 1);
      if (!planting.plant(x, y, seedItemId).ok) inventory.remove(seedItemId, 1);
    } else if (plot.crop?.withered) {
      planting.clearCrop(x, y);
    } else if (this._isRipe(x, y)) {
      this._harvestAt(x, y);
    }
  }

  /** The sickle passed over these tiles: every ripe crop among them is cut now. */
  public onTileSweep({ tiles }: FarmViewEvents['tileSweep']): void {
    if (!this.ui.isSweeping()) return;
    for (const { x, y } of tiles) {
      const result = this._isRipe(x, y) ? this.farm.planting.harvest(x, y) : null;
      if (result?.ok) this._sweepGain.push(result.value);
    }
  }

  /** The drag is over: one note adds up everything it cut. */
  public onSweepEnd(): void {
    const cut = this._sweepGain;
    this._sweepGain = [];
    if (cut.length > 0) this.warehouse.showGain(cut);
  }

  private _isRipe(x: number, y: number): boolean {
    const crop = this.farm.grid.get(x, y)?.crop;
    return !!crop && !crop.withered && crop.stageIndex === this.farm.registry.get(crop.cropId)!.stages.length - 1;
  }

  private _harvestAt(x: number, y: number): void {
    if (!this._isRipe(x, y)) return;
    const result = this.farm.planting.harvest(x, y);
    if (result.ok) this.warehouse.showGain([result.value]);
  }

  /** Harvests every ripe crop at once; the note adds up what they gave. */
  public onHarvestAll(): void {
    this.warehouse.showGain(this.farm.planting.harvestAll());
  }

  public onConfirmRemoval(): void {
    const pending = this.ui.pendingRemoval();
    this.ui.closeRemoval();
    // The question was about this very plant; never remove another one that took its place.
    if (pending && this.farm.grid.get(pending.x, pending.y)?.crop === pending.crop) this.farm.planting.removeCrop(pending.x, pending.y);
  }

  /** Dev only: a drag over several plots plants every free one in the rectangle. */
  public onTileSelect(rect: TileRect): void {
    if (!this.isDev || !this.ui.isSelecting()) return;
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
    const seed = this.ui.selectedSeed();
    const crop = (seed && registry.get(seed.cropId)) || registry.all().find((c) => c.visual?.kind === 'tree') || registry.all()[0];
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
    this.ui.askRemoval({ x, y, crop, label: seedLabel(def.displayName), icon: seedIcon(def), ripe: crop.stageIndex === def.stages.length - 1 });
  }
}
