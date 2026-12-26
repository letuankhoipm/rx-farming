import { AfterViewInit, Component, ChangeDetectionStrategy, computed, effect, ElementRef, Inject, Injector, HostListener, NgZone, OnDestroy, ViewChild, isDevMode, signal, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AmbienceService } from '@audio/index';
import { FarmCanvasComponent } from '@components/farm-canvas/farm-canvas.component';
import { canRemove, removableTiles, removeTarget } from './remove-target.func';
import { isEditableTarget } from '@core/input/pan-controller.func';
import { seedIcon } from '@core/functions/seed-icon.func';
import { SeedOption, seedLabel } from '@core/functions/seed-option.func';
import { CropDefinition, CropInstance, FailureReason, HarvestValue, isOrnamentalCrop, TilePoint } from '@farming/index';
import { PlacementFailure } from '@render/structures';
import { buildSupplyGroups, fertilizerEffect } from '@state/shop/inventory-item.func';
import { FarmViewEvents, TileRect } from '@render/index';
import { AdjustPanelStore, HotkeyStore, I18nService, SettingsStore, TranslationKey } from '@settings/index';
import { DevToolsStore, EnvironmentStore, FARM, FarmUiStore, GAME_MODE, GameModeConfig, GameSessionService, LivestockStore, LivestockUiStore, WarehouseStore } from '@state/index';
import { gameUrl, WORLD_MAP_PATH } from '../world-routes';
import { DemoFarm } from '@state/farm/demo-farm';
import { LivestockController } from './livestock/livestock-controller.service';

/** Colour of the hovered plot while the remove tool is on. */
const REMOVE_TINT = 0xff4d4d;

/** Colour of the hovered plot while the harvest tool is on and the crop there is ripe. */
const RIPE_TINT = 0x7cfc5a;

/** Colour of the hovered tile while an ornamental tree is carried: where it may go down. */
const PLACE_TINT = 0x7cfc5a;

/**
 * The game screen of every game route: turns clicks on the field into farming actions. All state lives in the stores of
 * `@state`. Only tiles of unlocked blocks answer; a click on locked land gets a small shake or flash and nothing else.
 */
@Component({
    selector: 'app-garden',
    templateUrl: './garden.component.html',
    styleUrls: ['./garden.component.scss'],
    providers: [AmbienceService, LivestockUiStore, LivestockController],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class GardenComponent implements AfterViewInit, OnDestroy {
  /** Dev tools are shown only in development builds, and only in a mode that has them (the demo farm). */
  public readonly isDev: boolean;
  /** The debug tools of the demo farm, when its page provides them. */
  private readonly _dev = inject(DevToolsStore, { optional: true });
  /** The pointer is over a block waiting to be unlocked: its tooltip shows. */
  public readonly lockTip = signal(false);
  /** Every crop of the game for the catalogue, read once: `registry.all()` makes a new array on each call. */
  public readonly catalogueCrops: readonly CropDefinition[];
  private readonly _router = inject(Router);
  /** The pens and animals of the farm (RXF-018), drawn on the map and run from the livestock toolbar. */
  public readonly livestock = inject(LivestockStore);
  public readonly livestockUi = inject(LivestockUiStore);
  private readonly _livestockCtl = inject(LivestockController);
  private readonly _modeId: GameModeConfig['id'];

  @ViewChild(FarmCanvasComponent) private readonly _canvas?: FarmCanvasComponent;

  /** What the sickle cut in the drag in progress; shown as one note when the drag ends. */
  private _sweepGain: HarvestValue[] = [];
  /** The shovel already told the player it ran out of energy in this drag. */
  private _sweepStopped = false;
  /** Living plants the shovel passed over in this drag; only withered ones go at once. */
  private _sweepLiving: { x: number; y: number; crop: CropInstance }[] = [];
  /** Why the seed bag stopped sowing in this drag (out of seeds, energy...); told once, when the drag ends. */
  private _sowStopped: SowStop | null = null;
  private readonly _offHouse: (() => void)[] = [];
  /** Tile under the pointer: stands in for the farmer until a character walks the map. */
  private _pointerTile: TilePoint | null = null;
  /** Where the house would go while the dev tools place it (centred on the pointer). */
  private _placeOrigin: TilePoint | null = null;
  /** Last pointer position on the screen (CSS px): the menu of an ornamental tree opens there. */
  private _pointer = { left: 0, top: 0 };

  constructor(
    @Inject(FARM) public readonly farm: DemoFarm,
    public readonly session: GameSessionService,
    public readonly environment: EnvironmentStore,
    public readonly warehouse: WarehouseStore,
    public readonly ui: FarmUiStore,
    public readonly ambience: AmbienceService,
    public readonly panel: AdjustPanelStore,
    public readonly i18n: I18nService,
    private readonly _hotkeys: HotkeyStore,
    @Inject(GAME_MODE) mode: GameModeConfig,
    private readonly _settings: SettingsStore,
    private readonly _injector: Injector,
    private readonly _zone: NgZone,
    private readonly _host: ElementRef<HTMLElement>,
  ) {
    this.isDev = isDevMode() && mode.devTools;
    this.catalogueCrops = this.farm.registry.all();
    this._modeId = mode.id;
  }

  /** The farming land is one region of the world map (RXF-015). */
  public openWorldMap(): void {
    void this._router.navigateByUrl(gameUrl(this._modeId, WORLD_MAP_PATH));
  }

  /** H flips the "Dev: plant mature" switch (development builds only). Reads the physical key, like the toolbar shortcuts. */
  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    if (!this.isDev || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.code !== 'KeyH' || isEditableTarget(event.target)) return;
    event.preventDefault();
    this.ui.setDevPlantMature(!this.ui.view().devPlantMature);
  }

  /**
   * The Interact key uses the door of the house when the farmer stands near it. No character walks the map yet, so the
   * pointer is the farmer; `HouseService.interactDoor` takes any tile, so a character can call it the same way.
   */
  @HostListener('document:keydown', ['$event'])
  public onInteractKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || isEditableTarget(event.target)) return;
    if (this._hotkeys.actionFor(event.code) !== 'interact' || !this.ui.view().shortcutsEnabled || !this._pointerTile) return;
    // The dialog opens from the `houseDoorInteracted` event, so a character can trigger the same thing.
    if (this.farm.house.interactDoor(this._pointerTile)) event.preventDefault();
  }

  /** Escape closes the menu of an ornamental tree, puts a carried one back, or puts the remove tool away (the dialogs have their own Escape and switch the shortcuts off). */
  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.ui.view().ornamentMenu) this.ui.closeOrnamentMenu();
    else if (this.ui.view().movingOrnament) this._stopMoving();
    else if (this.ui.view().isRemoving && this.ui.view().shortcutsEnabled) this.ui.selectCursor();
    else if (this.livestockUi.isLivestock() && this.livestockUi.tool() && this.ui.view().shortcutsEnabled) this.livestockUi.setTool(null);
  }

  /** W/A/S/D move the map: the renderer camera keeps it within the field. */
  public readonly panView = (dx: number, dy: number): void => this._canvas?.renderer?.camera.panBy(dx, dy);

  ngAfterViewInit(): void {
    effect(() => this.ambience.setScene(this.environment.blend(), this.environment.weather(), this.environment.isNight()), { injector: this._injector });
    effect(() => this.ambience.setVolumes(this._settings.volumes()), { injector: this._injector });
    const renderer = this._canvas?.renderer;
    if (!renderer) return;
    // The control panel pauses the animations; the clock is paused by the game session.
    effect(() => renderer.setPaused(this.panel.isOpen()), { injector: this._injector });
    effect(() => renderer.setTargetWidth(this._settings.renderWidth()), { injector: this._injector });
    renderer.setLabels(this.farm.labels);
    effect(() => renderer.setNight(this.environment.isNight()), { injector: this._injector });
    const house = this.farm.house;
    const off = house.on('houseDoorInteracted', () => this._zone.run(() => this.ui.openDialog('house')));
    this._offHouse.push(off);
    house.announce();
    const dev = this._dev;
    if (dev) {
      effect(() => renderer.setGridVisible(dev.gridVisible()), { injector: this._injector });
      effect(() => renderer.setPerfVisible(dev.perfVisible()), { injector: this._injector });
      effect(() => { if (!dev.housePlacing()) renderer.setHousePreview(null); }, { injector: this._injector });
    }
    // The tooltip of a locked block follows the pointer without change detection.
    this._zone.runOutsideAngular(() => {
      this._host.nativeElement.addEventListener('pointermove', this._onPointerMove);
      this._host.nativeElement.addEventListener('pointerdown', this._onPointerMove);
    });
    // Straight from the renderer, outside the zone: the highlight is drawn by Pixi and needs no change detection.
    renderer.on('tileHover', (tile) => {
      this._dev?.setHoverTile(tile);
      this._pointerTile = tile ? { x: tile.x, y: tile.y } : null;
      // In the demo farm the roof fades for the pointer too, so the effect can be seen without a character.
      if (this.isDev) renderer.setHouseActors(tile ? [tile] : []);
      if (this._dev?.housePlacing() && house.movable) {
        this._previewHouse(tile);
        renderer.clearHover();
        return;
      }
      // In Livestock mode the pens take the hover (and the footprint of the pen to build follows the pointer).
      if (this._livestockCtl.hover(tile, renderer)) {
        this.lockTip.set(false);
        return;
      }
      const access = tile ? this.farm.blocks.tileAccess(tile.x, tile.y) : null;
      this.lockTip.set(access === 'locked-purchasable');
      if (tile && this.ui.view().movingOrnament) {
        // The carried tree: green where it may go down, red where it may not.
        renderer.setHoverTile(tile.x, tile.y, this._canPlaceOrnament(tile.x, tile.y) ? PLACE_TINT : REMOVE_TINT);
      } else if (tile && this._ornamentalSeed() && this.farm.grid.isPlaceable(tile.x, tile.y)) {
        // An ornamental seed can go on grass too, so that lights up as well.
        renderer.setHoverTile(tile.x, tile.y, undefined);
      } else if (!tile || access !== 'available') {
        // Only land that can be used lights up.
        renderer.clearHover();
      } else if (this.ui.view().isHarvesting) {
        // Only a ripe crop lights up, and only for the single tool: the sickle cuts whatever it passes over.
        if (tile && this.ui.view().harvestTool === 'single' && this._isRipe(tile.x, tile.y)) renderer.setHoverTile(tile.x, tile.y, RIPE_TINT);
        else renderer.clearHover();
      } else if (this.ui.view().isRemoving) {
        // Only a plant that can be removed turns red, and only for the single tool: the shovel works on whatever it passes over.
        if (tile && this.ui.view().removeTool === 'single' && canRemove(this.farm.grid, tile.x, tile.y).ok) renderer.setHoverTile(tile.x, tile.y, REMOVE_TINT);
        else renderer.clearHover();
      } else if (tile) renderer.setHoverTile(tile.x, tile.y, undefined);
      else renderer.clearHover();
    });
    effect(() => { if (!this.livestockUi.isLivestock() || this.livestockUi.tool() !== 'build') this._livestockCtl.clearPreview(renderer); }, { injector: this._injector });
    renderer.on('lightning', ({ power, thunderDelayMs }) => this.ambience.thunder(power, thunderDelayMs));
    // `view()` changes with every UI field; these follow only the one flag each.
    const isSelecting = computed(() => this.ui.view().isSelecting);
    const isSweeping = computed(() => this.ui.view().isSweeping);
    effect(() => renderer.setSelectMode(isSelecting()), { injector: this._injector });
    effect(() => renderer.setSweepMode(isSweeping()), { injector: this._injector });
    effect(() => renderer.setSeason(this.environment.blend()), { injector: this._injector });
    effect(() => renderer.setWeather(this.environment.weather(), this.environment.isRaining()), { injector: this._injector });
  }

  public ngOnDestroy(): void {
    this._offHouse.splice(0).forEach((off) => off());
    this._host.nativeElement.removeEventListener('pointermove', this._onPointerMove);
    this._host.nativeElement.removeEventListener('pointerdown', this._onPointerMove);
  }

  private readonly _onPointerMove = (event: PointerEvent): void => {
    this._pointer = { left: event.clientX, top: event.clientY };
    const style = this._host.nativeElement.style;
    style.setProperty('--rxf-tip-x', `${event.clientX}px`);
    style.setProperty('--rxf-tip-y', `${event.clientY}px`);
  };

  /** Dev: the footprint follows the pointer, green where the house may stand and red where it may not. */
  private _previewHouse(tile: TilePoint | null): void {
    const renderer = this._canvas?.renderer;
    if (!renderer) return;
    if (!tile) {
      this._placeOrigin = null;
      renderer.setHousePreview(null);
      return;
    }
    const { footprint } = this.farm.house.config;
    this._placeOrigin = { x: tile.x - Math.floor(footprint.cols / 2), y: tile.y - Math.floor(footprint.rows / 2) };
    renderer.setHousePreview(this._placeOrigin, this.farm.house.validate(this._placeOrigin).ok);
  }

  /** Dev: puts the house down where the footprint shows, or says why it cannot stand there. */
  private _dropHouse(x: number, y: number): void {
    this._previewHouse({ x, y });
    const origin = this._placeOrigin;
    if (!origin) return;
    const result = this.farm.house.moveTo(origin);
    if (!result.ok) {
      this.ui.showNotice(this.i18n.t(`house.badPlace.${result.reason}` satisfies `house.badPlace.${PlacementFailure}`));
      return;
    }
    this._dev?.setHousePlacing(false);
    this._canvas?.renderer?.setHousePreview(null);
  }

  /** Demo controller: the renderer only reports clicks; the action is decided here. */
  public onTileClick({ x, y, button }: FarmViewEvents['tileClick']): void {
    if (button === 2 && this.ui.view().isRemoving) {
      // A right click that did not drag puts the remove tool away; dragging with it still pans.
      this.ui.selectCursor();
      return;
    }
    if (button === 2 && this.livestockUi.isLivestock() && this.livestockUi.tool()) {
      this.livestockUi.setTool(null);
      return;
    }
    if (button !== 0) return;
    if (this._dev?.housePlacing() && this.farm.house.movable) {
      this._dropHouse(x, y);
      return;
    }
    if (this.ui.view().ornamentMenu) {
      // A click anywhere else on the field only closes the menu.
      this.ui.closeOrnamentMenu();
      return;
    }
    if (this.ui.view().movingOrnament) {
      this._dropOrnament(x, y);
      return;
    }
    // Livestock mode takes every click; in Crops mode a click on a pen opens its detail view.
    if (this._livestockCtl.click(x, y, this._canvas?.renderer ?? undefined)) return;
    if (!this.ui.view().isRemoving && !this.ui.view().isHarvesting && this._isOrnamental(x, y)) {
      this.ui.openOrnamentMenu({ x, y, ...this._pointer });
      return;
    }
    const ornamental = this._ornamentalSeed();
    if (ornamental && this.farm.grid.isPlaceable(x, y) && !this.farm.grid.get(x, y)?.crop) {
      // An ornamental goes on grass or soil alike, outside the blocks too; dev planting puts the same grown tree.
      if (this.ui.view().devPlantMature && this.isDev) this._devPlantMature(x, y);
      else this._plantOrnament(x, y, ornamental.seedItemId);
      return;
    }
    if (this.ui.view().isRemoving && this.ui.view().removeTool === 'single' && this._isOrnamental(x, y)) {
      // An ornamental may stand on grass outside the blocks; the shovel still reaches it.
      this._removeAt(x, y);
      return;
    }
    if (!this.farm.blocks.isUsable(x, y)) {
      // Locked land: no action and no error, only a hint that it is closed.
      this._canvas?.renderer?.nudgeTile(x, y);
      this.lockTip.set(this.farm.blocks.tileAccess(x, y) === 'locked-purchasable');
      return;
    }
    const { grid, registry, inventory, planting } = this.farm;
    const plot = grid.get(x, y);
    if (!plot) return;
    if (this.ui.view().isRemoving) {
      // The shovel works through `tileSweep`; only the single tool answers a click.
      if (this.ui.view().removeTool === 'single') this._removeAt(x, y);
      return;
    }
    const supply = this.ui.view().supplyInHand;
    // A supply in hand takes the click whatever the plot holds: a pesticide sprays (instead of picking by hand), a
    // fertilizer goes on the crop.
    if (supply) {
      if (supply.tab === 'pesticide') this._spray(x, y, supply.itemId);
      else this._fertilize(x, y, supply.itemId);
      return;
    }
    // Picking pests off needs no tool, so it works with the cursor too.
    if (!this.ui.view().isHarvesting && plot.crop?.pestDays !== undefined) {
      this._removePests(x, y);
      return;
    }
    if (this.ui.view().isCursor) return;
    if (this.ui.view().isHarvesting) {
      // A click on an empty plot or an unripe crop does nothing; the sickle works through `tileSweep` instead.
      if (this.ui.view().harvestTool === 'single') this._harvestAt(x, y);
      return;
    }
    if (this.isDev && this.ui.view().devPlantMature && this._devPlantMature(x, y)) return;
    if (plot.state === 'untilled') {
      planting.till(x, y);
    } else if (plot.state === 'tilled') {
      const seed = this.ui.view().selectedSeed;
      if (seed && inventory.count(seed.seedItemId) > 0) {
        planting.plant(x, y, seed.seedItemId, this.ui.view().seedColor);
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
  public onTileSweep({ tiles: reached }: FarmViewEvents['tileSweep']): void {
    // An ornamental seed may go on grass outside the blocks too.
    const ornamentalSeed = this.ui.view().sweepCursor === 'seed' && !!this._ornamentalSeed();
    const tiles = reached.filter(({ x, y }) => (ornamentalSeed ? this.farm.grid.isPlaceable(x, y) : this.farm.blocks.isUsable(x, y)));
    if (this.ui.view().isRemoving && this.ui.view().removeTool === 'area') {
      this._sweepRemove(tiles);
      return;
    }
    if (this.ui.view().sweepCursor === 'seed') {
      this._sow(tiles);
      return;
    }
    if (!this.ui.view().isHarvesting || this.ui.view().harvestTool !== 'area') return;
    for (const { x, y } of tiles) {
      const result = this._isRipe(x, y) ? this.farm.planting.harvest(x, y) : null;
      if (result?.ok) this._sweepGain.push(result.value);
    }
  }

  /** The drag is over: one note adds up everything it cut. */
  public onSweepEnd(): void {
    this._sweepStopped = false;
    const stopped = this._sowStopped;
    this._sowStopped = null;
    if (stopped) this.ui.showNotice(this.i18n.t(SOW_STOP_KEYS[stopped]));
    const living = this._sweepLiving;
    this._sweepLiving = [];
    // Only while the shovel is still in hand: leaving the tool mid-drag drops what it had reached.
    if (living.length > 0 && this.ui.view().isRemoving && this.ui.view().removeTool === 'area') this.ui.askAreaRemoval({ targets: living });
    const cut = this._sweepGain;
    this._sweepGain = [];
    if (cut.length > 0) this.warehouse.showGain(cut);
  }

  /**
   * The seed bag passed over these tiles: the chosen seed goes into every free plot of soil among them (a plant already
   * there is left alone, though its pests are picked off as a click would). The bag stops at the first reason that holds
   * for every other plot too (out of seeds, energy, season or level).
   */
  private _sow(tiles: readonly { x: number; y: number }[]): void {
    const seed = this.ui.view().selectedSeed;
    const { grid, planting, pests } = this.farm;
    if (!seed) return;
    for (const { x, y } of tiles) {
      if (this._sowStopped) return;
      const plot = grid.get(x, y);
      if (!plot) continue;
      if (plot.crop) {
        if (plot.crop.pestDays !== undefined) pests.remove(x, y);
        continue;
      }
      if (plot.state === 'untilled' && !this._ornamentalSeed() && !planting.till(x, y).ok) {
        this._sowStopped = 'INSUFFICIENT_ENERGY';
        return;
      }
      const result = planting.plant(x, y, seed.seedItemId, this.ui.view().seedColor);
      if (!result.ok && isSowStop(result.reason)) this._sowStopped = result.reason;
    }
  }

  /** Name of a supply, in the language of the UI; also once none is left in stock (every catalogue item counts as one). */
  private _supplyName(itemId: string): string {
    const item = buildSupplyGroups(() => 1).flatMap((group) => group.items).find((entry) => entry.itemId === itemId);
    return item ? item.name[this.i18n.language] || item.name.en : itemId;
  }

  private _isRipe(x: number, y: number): boolean {
    const crop = this.farm.grid.get(x, y)?.crop;
    const definition = crop && this.farm.registry.get(crop.cropId);
    // An ornamental is always grown but bears nothing.
    return !!crop && !!definition && !definition.ornamental && !crop.withered && crop.stageIndex === definition.stages.length - 1;
  }

  private _isOrnamental(x: number, y: number): boolean {
    return isOrnamentalCrop(this.farm.registry, this.farm.grid.get(x, y)?.crop);
  }

  /** The seed in hand, when it is an ornamental. */
  private _ornamentalSeed(): SeedOption | null {
    const seed = this.ui.view().selectedSeed;
    return seed && this.farm.registry.get(seed.cropId)?.ornamental ? seed : null;
  }

  /** May the carried tree go down here (its own tile included)? */
  private _canPlaceOrnament(x: number, y: number): boolean {
    const from = this.ui.view().movingOrnament;
    const plot = this.farm.grid.get(x, y);
    if (!plot || !from) return false;
    return (from.x === x && from.y === y) || (!plot.crop && this.farm.grid.isPlaceable(x, y));
  }

  private _plantOrnament(x: number, y: number, seedItemId: string): void {
    const result = this.farm.planting.plant(x, y, seedItemId);
    if (!result.ok && isSowStop(result.reason)) this.ui.showNotice(this.i18n.t(SOW_STOP_KEYS[result.reason]));
  }

  /** Menu: picks the tree up; the next click puts it down. */
  public onMoveOrnament(): void {
    const menu = this.ui.view().ornamentMenu;
    if (!menu) return;
    this.ui.startMovingOrnament(menu);
    this.ui.showNotice(this.i18n.t('ornament.moveHint'));
  }

  /** Menu: asks first, like the shovel does. */
  public onRemoveOrnament(): void {
    const menu = this.ui.view().ornamentMenu;
    this.ui.closeOrnamentMenu();
    if (menu) this._removeAt(menu.x, menu.y);
  }

  /** Puts the carried tree down, or says why it cannot go there (and keeps carrying it). */
  private _dropOrnament(x: number, y: number): void {
    const from = this.ui.view().movingOrnament;
    if (!from) return;
    const result = this.farm.planting.moveCrop(from.x, from.y, x, y);
    if (!result.ok) {
      const reason = result.reason === 'TILE_OCCUPIED' ? 'TILE_OCCUPIED' : 'TILE_NOT_PLACEABLE';
      this.ui.showNotice(this.i18n.t(`ornament.badPlace.${reason}`));
      if (result.reason === 'NO_CROP' || result.reason === 'NOT_MOVABLE') this._stopMoving();
      return;
    }
    this._stopMoving();
  }

  private _stopMoving(): void {
    this.ui.stopMovingOrnament();
    this._canvas?.renderer?.clearHover();
  }

  private _harvestAt(x: number, y: number): void {
    if (!this._isRipe(x, y)) return;
    const result = this.farm.planting.harvest(x, y);
    if (result.ok) this.warehouse.showGain([result.value]);
  }

  /**
   * One unit of the pesticide kills the pests of one crop. A plot without pests uses nothing. Once the last unit is gone
   * the empty bag is put away, so the next click is a normal one again.
   */
  private _spray(x: number, y: number, itemId: string): void {
    const name = this._supplyName(itemId);
    const result = this.farm.pests.spray(x, y, itemId);
    if (!result.ok) {
      if (result.reason === 'NO_ITEM_IN_INVENTORY') {
        this.ui.selectCursor();
        this.ui.showNotice(this.i18n.t('inv.noneLeft', { name }));
      } else {
        this.ui.showNotice(this.i18n.t('inv.noPests'));
      }
      return;
    }
    if (this.farm.inventory.count(itemId) === 0) {
      this.ui.selectCursor();
      this.ui.showNotice(this.i18n.t('inv.usedUp', { name }));
    }
  }

  /**
   * One unit of the fertilizer goes on one crop and works for the days the shop lists. The notice says what it does, as
   * nothing on the field shows it; a refused click uses nothing. Once the last unit is gone the empty bag is put away.
   */
  private _fertilize(x: number, y: number, itemId: string): void {
    const name = this._supplyName(itemId);
    const effect = fertilizerEffect(itemId);
    const crop = this.farm.grid.get(x, y)?.crop;
    const result = effect ? this.farm.fertilizer.apply(x, y, itemId, effect) : ({ ok: false, reason: 'NOT_FERTILIZABLE' } as const);
    if (!result.ok) {
      if (result.reason === 'NO_ITEM_IN_INVENTORY') {
        this.ui.selectCursor();
        this.ui.showNotice(this.i18n.t('inv.noneLeft', { name }));
      } else if (result.reason === 'ALREADY_FERTILIZED') {
        this.ui.showNotice(this.i18n.t('inv.alreadyFertilized', { days: crop?.fertilizer?.daysLeft ?? 0 }));
      } else if (result.reason === 'NOT_FERTILIZABLE' && effect?.kind === 'growth' && crop && !isOrnamentalCrop(this.farm.registry, crop)) {
        this.ui.showNotice(this.i18n.t('inv.ripe', { name }));
      } else {
        this.ui.showNotice(this.i18n.t('inv.noCrop'));
      }
      return;
    }
    if (this.farm.inventory.count(itemId) === 0) {
      this.ui.selectCursor();
      this.ui.showNotice(this.i18n.t('inv.usedUp', { name }));
    } else {
      this.ui.showNotice(this.i18n.t('inv.fertilized', { name, days: effect!.days }));
    }
  }

  private _removePests(x: number, y: number): void {
    const result = this.farm.pests.remove(x, y);
    if (!result.ok && result.reason === 'INSUFFICIENT_ENERGY') this.ui.showNotice('Not enough energy to pick the pests off.');
  }

  /** Nets over every living crop, against the storm of tomorrow. */
  public onCoverCrops(): void {
    const result = this.farm.covers.coverAll();
    if (!result.ok && result.reason === 'INSUFFICIENT_ENERGY') this.ui.showNotice('Not enough energy to cover more crops.');
    this.environment.refresh();
  }

  /** Takes every animal into its shelter, against the storm (RXF-018). */
  public onShelterAnimals(): void {
    const result = this.livestock.run({ kind: 'shelterAll', sheltered: true });
    if (result.ok) this.ui.showNotice(this.i18n.t('livestock.done.shelter'));
  }

  /** Harvests every ripe crop at once; the note adds up what they gave. */
  public onHarvestAll(): void {
    this.warehouse.showGain(this.farm.planting.harvestAll());
  }

  public onConfirmRemoval(): void {
    const pending = this.ui.view().pendingRemoval;
    this.ui.closeRemoval();
    // The question was about this very plant; never remove another one that took its place.
    if (pending && this.farm.grid.get(pending.x, pending.y)?.crop === pending.crop) this.farm.planting.removeCrop(pending.x, pending.y);
  }

  /** Dev only: a drag over several plots plants every free one in the rectangle. */
  public onTileSelect(rect: TileRect): void {
    if (!this.isDev || !this.ui.view().isSelecting) return;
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
    const seed = this.ui.view().selectedSeed;
    const crop = (seed && registry.get(seed.cropId)) || registry.all().find((c) => c.visual?.kind === 'tree') || registry.all()[0];
    if (!crop) return false;
    // An ornamental is planted grown and may stand on grass; anything else needs a tilled tile of an open block.
    if (!(crop.ornamental ? grid.isPlaceable(x, y) : this.farm.blocks.isUsable(x, y))) return false;
    if (!crop.ornamental && plot.state === 'untilled' && !planting.till(x, y).ok) return false;

    inventory.add(crop.seedItemId, 1);
    if (!planting.plant(x, y, crop.seedItemId, seed ? this.ui.view().seedColor : undefined).ok) {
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
    const { grid, registry } = this.farm;
    const check = canRemove(grid, x, y);
    if (!check.ok) {
      this.ui.showNotice(check.reason === 'PROTECTED' ? 'This plant is protected.' : 'Nothing to remove here.');
      return;
    }
    const { crop } = check;
    if (crop.withered) {
      this._remove(x, y);
      return;
    }
    const def = registry.get(crop.cropId)!;
    this.ui.askRemoval({ x, y, crop, label: seedLabel(def.displayName), icon: seedIcon(def), ripe: crop.stageIndex === def.stages.length - 1, ornamental: def.ornamental === true });
  }

  /** Every removal goes through here, so the energy shortage is told the same way by all three sub-tools. */
  private _remove(x: number, y: number): boolean {
    const result = removeTarget(this.farm.planting, this.farm.grid, x, y);
    if (!result.ok && result.reason === 'INSUFFICIENT_ENERGY') this.ui.showNotice('Not enough energy to remove more plants.');
    return result.ok;
  }

  /** The shovel passed over these tiles: withered plants go at once (it stops at the first one it has no energy for), living ones wait for the end of the drag. */
  private _sweepRemove(tiles: readonly { x: number; y: number }[]): void {
    for (const { x, y } of tiles) {
      const check = canRemove(this.farm.grid, x, y);
      if (!check.ok) continue;
      if (!check.crop.withered) {
        this._sweepLiving.push({ x, y, crop: check.crop });
        continue;
      }
      if (this._sweepStopped) continue;
      if (!this._remove(x, y)) this._sweepStopped = true;
    }
  }

  /** The player agreed: takes the living plants the drag reached, unless another plant took the place of one. */
  public onConfirmAreaRemoval(): void {
    const pending = this.ui.view().pendingAreaRemoval;
    this.ui.closeAreaRemoval();
    for (const { x, y, crop } of pending?.targets ?? []) {
      if (this.farm.grid.get(x, y)?.crop === crop && !this._remove(x, y)) break;
    }
  }

  /** "Remove all" clears the plants of the field; ornamental trees are decorations and stay. */
  private readonly _keepOrnaments = { isProtected: (crop: Readonly<CropInstance>) => isOrnamentalCrop(this.farm.registry, crop) };

  /** "Remove all": asks first, because it cannot be undone. */
  public onRemoveAll(): void {
    const count = removableTiles(this.farm.grid, this._keepOrnaments).length;
    if (count === 0) this.ui.showNotice('Nothing to remove.');
    else this.ui.askRemoveAll(count);
  }

  public onConfirmRemoveAll(): void {
    this.ui.closeRemoveAll();
    // Each removal emits `CropCleared`, so the renderer fades the plants out one by one; it stops at the first refusal.
    for (const { x, y } of removableTiles(this.farm.grid, this._keepOrnaments)) {
      if (!this._remove(x, y)) break;
    }
  }
}

/** The reasons a seed drag stops for good: they hold for every plot it would reach next. */
const SOW_STOP_KEYS = {
  NO_SEED_IN_INVENTORY: 'sow.noSeeds',
  INSUFFICIENT_ENERGY: 'sow.noEnergy',
  WRONG_SEASON: 'sow.wrongSeason',
  LEVEL_TOO_LOW: 'sow.levelTooLow',
} as const satisfies Partial<Record<FailureReason, TranslationKey>>;

type SowStop = keyof typeof SOW_STOP_KEYS;

function isSowStop(reason: FailureReason): reason is SowStop {
  return reason in SOW_STOP_KEYS;
}
