import { computed, Injectable, signal } from '@angular/core';
import { SeedIcon } from '@core/functions/seed-icon.func';
import { SeedOption } from '@core/functions/seed-option.func';
import { CropInstance } from '@farming/index';

/**
 * `region`: a dialog of the world map or of a region screen (they have no toolbar, but Esc and the shortcuts wait for it too).
 * `livestock`: a dialog of the livestock of the farm (RXF-018); `LivestockUiStore` says which.
 */
export type FarmDialog = 'seeds' | 'warehouse' | 'house' | 'shop' | 'inventory' | 'catalogue' | 'region' | 'livestock';

/** A fertilizer or pesticide taken from the inventory: its picture replaces the pointer over the field. */
export interface HeldSupply {
  itemId: string;
  tab: 'fertilizer' | 'pesticide';
  /** Picture of the bag, used as the pointer; `null` keeps the default pointer. */
  image: string | null;
}

/** The sub-tools of Harvest and Remove that stay in hand; "all" is an action and never in hand. */
export type SubTool = 'single' | 'area';
export type HarvestTool = SubTool;
export type RemoveTool = SubTool;

/** Which pointer replaces the mouse while a drag sweeps over the field: the sickle cuts, the shovel removes, the seed bag sows. */
export type SweepCursor = 'sickle' | 'shovel' | 'seed';

const NOTICE_MS = 2500;

/** Living plants the shovel passed over in one drag, waiting for an answer. */
export interface PendingAreaRemoval {
  targets: { x: number; y: number; crop: CropInstance }[];
}

/** A living plant the player clicked with the remove tool, waiting for an answer. */
export interface PendingRemoval {
  x: number;
  y: number;
  crop: CropInstance;
  label: string;
  icon: SeedIcon;
  ripe: boolean;
  /** A decoration: it neither grows nor ripens, so the question says so. */
  ornamental?: boolean;
}

/** The small menu of an ornamental tree: its tile, and where on the screen it was clicked (CSS px). */
export interface OrnamentMenu {
  x: number;
  y: number;
  left: number;
  top: number;
}

/** What the farm UI shows now: the tool in hand, the open dialog, and what waits for the player's answer. */
export interface FarmUiView {
  dialog: FarmDialog | null;
  selectedSeed: SeedOption | null;
  /** Bloom colour of the chosen seed (a flower with several), rolled each time a seed is picked, so one drag plants one colour. */
  seedColor: number | undefined;
  /** No tool in hand: a click only picks pests off a crop and a drag moves the view. */
  isCursor: boolean;
  /** While on, a click removes the plant instead of tilling, planting or harvesting. */
  isRemoving: boolean;
  /** Dev only: a click, or a drag over several plots, plants the chosen seed already fully grown. */
  devPlantMature: boolean;
  /** The fertilizer or pesticide in hand, picked in the inventory; any other tool puts it away. */
  supplyInHand: HeldSupply | null;
  /** The harvest tool is in hand: a click harvests instead of tilling, planting or clearing. */
  isHarvesting: boolean;
  /** Last harvest tool chosen; it comes back when the player returns to harvesting. */
  harvestTool: HarvestTool;
  /** Last remove sub-tool chosen; it comes back when the player returns to removing. */
  removeTool: RemoveTool;
  /** A drag sweeps over the field: the sickle cuts ripe crops, the shovel removes plants. */
  sweepCursor: SweepCursor | null;
  isSweeping: boolean;
  /** The living plants a shovel drag reached; they stay until the player confirms. */
  pendingAreaRemoval: PendingAreaRemoval | null;
  pendingRemoval: PendingRemoval | null;
  /** The menu (Move / Remove) of the ornamental tree the player clicked. */
  ornamentMenu: OrnamentMenu | null;
  /** The tile of the ornamental tree being moved: the next click on the field puts it down. */
  movingOrnament: { x: number; y: number } | null;
  /** Dragging selects plots for dev planting only; with the remove tool on it pans the camera. */
  isSelecting: boolean;
  shortcutsEnabled: boolean;
  /** How many plants "remove all" waits to take away, while it asks the player. */
  pendingRemoveAll: number | null;
  /** A short message for the player (nothing to remove, out of energy...); it goes away by itself. */
  notice: string | null;
  /** The control panel is open: the game is paused, so no shortcut or tool works behind it. */
  panelOpen: boolean;
}

/** The tool in hand and the open dialog. UI only: nothing here is part of a save. */
@Injectable()
export class FarmUiStore {
  private readonly _dialog = signal<FarmDialog | null>(null);
  private readonly _selectedSeed = signal<SeedOption | null>(null);
  private readonly _seedColor = signal<number | undefined>(undefined);
  private readonly _isCursor = signal(false);
  private readonly _isRemoving = signal(false);
  private readonly _isHarvesting = signal(false);
  private readonly _harvestTool = signal<HarvestTool>('single');
  private readonly _removeTool = signal<RemoveTool>('single');
  private readonly _pendingRemoveAll = signal<number | null>(null);
  private readonly _pendingAreaRemoval = signal<PendingAreaRemoval | null>(null);
  private readonly _notice = signal<string | null>(null);
  private _noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly _devPlantMature = signal(false);
  private readonly _pendingRemoval = signal<PendingRemoval | null>(null);
  private readonly _panelOpen = signal(false);
  private readonly _ornamentMenu = signal<OrnamentMenu | null>(null);
  private readonly _movingOrnament = signal<{ x: number; y: number } | null>(null);
  private readonly _supply = signal<HeldSupply | null>(null);

  private readonly _sweepCursor = computed<SweepCursor | null>(() => {
    if (this._isHarvesting() && this._harvestTool() === 'area') return 'sickle';
    if (this._isRemoving() && this._removeTool() === 'area') return 'shovel';
    // A seed in hand sows wherever the pointer is pressed and dragged; dev planting drags a rectangle instead.
    if (this._selectedSeed() && !this._isRemoving() && !this._isHarvesting() && !this._devPlantMature()) return 'seed';
    return null;
  });
  private readonly _isSweeping = computed(() => this._sweepCursor() !== null);

  private readonly _isSelecting = computed(() => this._devPlantMature() && !this._isRemoving() && !this._isHarvesting());
  private readonly _shortcutsEnabled = computed(() => !this._panelOpen() && !this._dialog() && !this._pendingRemoval() && this._pendingRemoveAll() === null && !this._pendingAreaRemoval());

  private readonly _view = computed<FarmUiView>(() => ({
    dialog: this._dialog(),
    selectedSeed: this._selectedSeed(),
    seedColor: this._seedColor(),
    isCursor: this._isCursor(),
    isRemoving: this._isRemoving(),
    devPlantMature: this._devPlantMature(),
    supplyInHand: this._supply(),
    isHarvesting: this._isHarvesting(),
    harvestTool: this._harvestTool(),
    removeTool: this._removeTool(),
    sweepCursor: this._sweepCursor(),
    isSweeping: this._isSweeping(),
    pendingAreaRemoval: this._pendingAreaRemoval(),
    pendingRemoval: this._pendingRemoval(),
    ornamentMenu: this._ornamentMenu(),
    movingOrnament: this._movingOrnament(),
    isSelecting: this._isSelecting(),
    shortcutsEnabled: this._shortcutsEnabled(),
    pendingRemoveAll: this._pendingRemoveAll(),
    notice: this._notice(),
    panelOpen: this._panelOpen(),
  }));

  /** What the farm UI shows now: the tool in hand, the open dialog, and what waits for the player's answer. */
  public view(): FarmUiView {
    return this._view();
  }

  public openOrnamentMenu(menu: OrnamentMenu): void {
    this._movingOrnament.set(null);
    this._ornamentMenu.set(menu);
  }

  public closeOrnamentMenu(): void {
    this._ornamentMenu.set(null);
  }

  /** Picks the tree up: the menu closes and the next click on the field puts it down. */
  public startMovingOrnament(from: { x: number; y: number }): void {
    this._ornamentMenu.set(null);
    this._movingOrnament.set({ x: from.x, y: from.y });
  }

  public stopMovingOrnament(): void {
    this._movingOrnament.set(null);
  }

  public setPanelOpen(open: boolean): void {
    this._panelOpen.set(open);
  }

  public openDialog(dialog: FarmDialog): void {
    this._isHarvesting.set(false);
    this._dialog.set(dialog);
  }

  /** The Shop icon and its shortcut: opens the shop, or closes it when it is already open. */
  /** The Inventory button and its shortcut: opens the inventory, or closes it when it is already open. */
  public toggleInventory(): void {
    if (this._dialog() === 'inventory') this.closeDialog();
    else this.openDialog('inventory');
  }

  /** The Catalogue button and its shortcut: opens the catalogue, or closes it when it is already open. */
  public toggleCatalogue(): void {
    if (this._dialog() === 'catalogue') this.closeDialog();
    else this.openDialog('catalogue');
  }

  public toggleShop(): void {
    if (this._dialog() === 'shop') this.closeDialog();
    else this.openDialog('shop');
  }

  public closeDialog(): void {
    this._dialog.set(null);
  }

  public selectSeed(seed: SeedOption): void {
    this._selectedSeed.set(seed);
    this._seedColor.set(seed.colors && seed.colors > 1 ? Math.floor(Math.random() * seed.colors) : undefined);
    this._supply.set(null);
    this._isCursor.set(false);
    this._isRemoving.set(false);
    this._isHarvesting.set(false);
    this.closeDialog();
  }

  /** Takes a fertilizer or pesticide in hand from the inventory: every other tool, the seed included, is put away. */
  public selectSupply(supply: HeldSupply): void {
    this._supply.set(supply);
    this._selectedSeed.set(null);
    this._seedColor.set(undefined);
    this._devPlantMature.set(false);
    this._isCursor.set(false);
    this._isRemoving.set(false);
    this._isHarvesting.set(false);
    this.closeDialog();
  }

  /** Puts every tool away, the chosen seed included. */
  public selectCursor(): void {
    this._supply.set(null);
    this._selectedSeed.set(null);
    this._seedColor.set(undefined);
    this._devPlantMature.set(false);
    this._isRemoving.set(false);
    this._isHarvesting.set(false);
    this._isCursor.set(true);
  }

  public setRemoving(enabled: boolean): void {
    this._isRemoving.set(enabled);
    if (!enabled) return;
    this._isHarvesting.set(false);
    this._supply.set(null);
  }

  public setRemoveTool(tool: RemoveTool): void {
    this._removeTool.set(tool);
  }

  /** Takes the harvest tool in hand, with the sub-tool it had last (single the first time). */
  public selectHarvest(): void {
    this._isHarvesting.set(true);
    this._isRemoving.set(false);
    this._isCursor.set(false);
    this._supply.set(null);
  }

  public setHarvestTool(tool: HarvestTool): void {
    this._harvestTool.set(tool);
  }

  public setDevPlantMature(enabled: boolean): void {
    this._devPlantMature.set(enabled);
    if (enabled) this._supply.set(null);
    // Without a seed to plant, switching off leaves no tool in hand.
    this._isCursor.set(!enabled && !this._selectedSeed());
  }

  public askRemoveAll(count: number): void {
    this._pendingRemoveAll.set(count);
  }

  public closeRemoveAll(): void {
    this._pendingRemoveAll.set(null);
  }

  public askAreaRemoval(removal: PendingAreaRemoval): void {
    this._pendingAreaRemoval.set(removal);
  }

  public closeAreaRemoval(): void {
    this._pendingAreaRemoval.set(null);
  }

  public showNotice(text: string): void {
    if (this._noticeTimer) clearTimeout(this._noticeTimer);
    this._notice.set(text);
    this._noticeTimer = setTimeout(() => this._notice.set(null), NOTICE_MS);
  }

  public askRemoval(removal: PendingRemoval): void {
    this._pendingRemoval.set(removal);
  }

  public closeRemoval(): void {
    this._pendingRemoval.set(null);
  }
}
