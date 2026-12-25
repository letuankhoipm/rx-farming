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

  public readonly dialog = this._dialog.asReadonly();
  public readonly selectedSeed = this._selectedSeed.asReadonly();
  /** Bloom colour of the chosen seed (a flower with several), rolled each time a seed is picked, so one drag plants one colour. */
  public readonly seedColor = this._seedColor.asReadonly();
  /** No tool in hand: a click only picks pests off a crop and a drag moves the view. */
  public readonly isCursor = this._isCursor.asReadonly();
  /** While on, a click removes the plant instead of tilling, planting or harvesting. */
  public readonly isRemoving = this._isRemoving.asReadonly();
  /** Dev only: a click, or a drag over several plots, plants the chosen seed already fully grown. */
  public readonly devPlantMature = this._devPlantMature.asReadonly();
  /** The fertilizer or pesticide in hand, picked in the inventory; any other tool puts it away. */
  public readonly supplyInHand = this._supply.asReadonly();
  /** The harvest tool is in hand: a click harvests instead of tilling, planting or clearing. */
  public readonly isHarvesting = this._isHarvesting.asReadonly();
  /** Last harvest tool chosen; it comes back when the player returns to harvesting. */
  public readonly harvestTool = this._harvestTool.asReadonly();
  /** Last remove sub-tool chosen; it comes back when the player returns to removing. */
  public readonly removeTool = this._removeTool.asReadonly();
  /** A drag sweeps over the field: the sickle cuts ripe crops, the shovel removes plants. */
  public readonly sweepCursor = computed<SweepCursor | null>(() => {
    if (this._isHarvesting() && this._harvestTool() === 'area') return 'sickle';
    if (this._isRemoving() && this._removeTool() === 'area') return 'shovel';
    // A seed in hand sows wherever the pointer is pressed and dragged; dev planting drags a rectangle instead.
    if (this._selectedSeed() && !this._isRemoving() && !this._isHarvesting() && !this._devPlantMature()) return 'seed';
    return null;
  });
  public readonly isSweeping = computed(() => this.sweepCursor() !== null);
  /** How many plants "remove all" waits to take away, while it asks the player. */
  public readonly pendingRemoveAll = this._pendingRemoveAll.asReadonly();
  /** The living plants a shovel drag reached; they stay until the player confirms. */
  public readonly pendingAreaRemoval = this._pendingAreaRemoval.asReadonly();
  /** A short message for the player (nothing to remove, out of energy...); it goes away by itself. */
  public readonly notice = this._notice.asReadonly();
  public readonly pendingRemoval = this._pendingRemoval.asReadonly();
  /** The menu (Move / Remove) of the ornamental tree the player clicked. */
  public readonly ornamentMenu = this._ornamentMenu.asReadonly();
  /** The tile of the ornamental tree being moved: the next click on the field puts it down. */
  public readonly movingOrnament = this._movingOrnament.asReadonly();

  /** Dragging selects plots for dev planting only; with the remove tool on it pans the camera. */
  public readonly isSelecting = computed(() => this._devPlantMature() && !this._isRemoving() && !this._isHarvesting());
  /** The control panel is open: the game is paused, so no shortcut or tool works behind it. */
  public readonly panelOpen = this._panelOpen.asReadonly();
  public readonly shortcutsEnabled = computed(() => !this._panelOpen() && !this._dialog() && !this._pendingRemoval() && this._pendingRemoveAll() === null && !this._pendingAreaRemoval());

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
