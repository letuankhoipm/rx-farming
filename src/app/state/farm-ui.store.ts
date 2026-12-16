import { computed, Injectable, isDevMode, signal } from '@angular/core';
import { SeedIcon } from '@core/functions/seed-icon.func';
import { SeedOption } from '@core/functions/seed-option.func';
import { CropInstance } from '@farming/index';

export type FarmDialog = 'seeds' | 'warehouse';

/** The two harvest tools that stay in hand; "harvest all" is an action and never in hand. */
export type HarvestTool = 'single' | 'area';

/** A living plant the player clicked with the remove tool, waiting for an answer. */
export interface PendingRemoval {
  x: number;
  y: number;
  crop: CropInstance;
  label: string;
  icon: SeedIcon;
  ripe: boolean;
}

/** The tool in hand and the open dialog. UI only: nothing here is part of a save. */
@Injectable()
export class FarmUiStore {
  private readonly _dialog = signal<FarmDialog | null>(null);
  private readonly _selectedSeed = signal<SeedOption | null>(null);
  private readonly _isCursor = signal(isDevMode());
  private readonly _isRemoving = signal(false);
  private readonly _isHarvesting = signal(false);
  private readonly _harvestTool = signal<HarvestTool>('single');
  private readonly _devPlantMature = signal(false);
  private readonly _pendingRemoval = signal<PendingRemoval | null>(null);

  public readonly dialog = this._dialog.asReadonly();
  public readonly selectedSeed = this._selectedSeed.asReadonly();
  /** No tool in hand: a click changes nothing and a drag moves the view. Dev mode starts this way, to look at the samples. */
  public readonly isCursor = this._isCursor.asReadonly();
  /** While on, a click removes the plant instead of tilling, planting or harvesting. */
  public readonly isRemoving = this._isRemoving.asReadonly();
  /** Dev only: a click, or a drag over several plots, plants the chosen seed already fully grown. */
  public readonly devPlantMature = this._devPlantMature.asReadonly();
  /** The harvest tool is in hand: a click harvests instead of tilling, planting or clearing. */
  public readonly isHarvesting = this._isHarvesting.asReadonly();
  /** Last harvest tool chosen; it comes back when the player returns to harvesting. */
  public readonly harvestTool = this._harvestTool.asReadonly();
  /** The sickle is in hand: a drag cuts every ripe crop it passes over. */
  public readonly isSweeping = computed(() => this._isHarvesting() && this._harvestTool() === 'area');
  public readonly pendingRemoval = this._pendingRemoval.asReadonly();

  /** Dragging selects plots for dev planting only; with the remove tool on it pans the camera. */
  public readonly isSelecting = computed(() => this._devPlantMature() && !this._isRemoving() && !this._isHarvesting());
  public readonly shortcutsEnabled = computed(() => !this._dialog() && !this._pendingRemoval());

  public openDialog(dialog: FarmDialog): void {
    this._isHarvesting.set(false);
    this._dialog.set(dialog);
  }

  public closeDialog(): void {
    this._dialog.set(null);
  }

  public selectSeed(seed: SeedOption): void {
    this._selectedSeed.set(seed);
    this._isCursor.set(false);
    this._isRemoving.set(false);
    this._isHarvesting.set(false);
    this.closeDialog();
  }

  /** Puts every tool away, the chosen seed included. */
  public selectCursor(): void {
    this._selectedSeed.set(null);
    this._devPlantMature.set(false);
    this._isRemoving.set(false);
    this._isHarvesting.set(false);
    this._isCursor.set(true);
  }

  public setRemoving(enabled: boolean): void {
    this._isRemoving.set(enabled);
    if (enabled) this._isHarvesting.set(false);
  }

  /** Takes the harvest tool in hand, with the sub-tool it had last (single the first time). */
  public selectHarvest(): void {
    this._isHarvesting.set(true);
    this._isRemoving.set(false);
    this._isCursor.set(false);
  }

  public setHarvestTool(tool: HarvestTool): void {
    this._harvestTool.set(tool);
  }

  public setDevPlantMature(enabled: boolean): void {
    this._devPlantMature.set(enabled);
    // Without a seed to plant, switching off leaves no tool in hand.
    this._isCursor.set(!enabled && !this._selectedSeed());
  }

  public askRemoval(removal: PendingRemoval): void {
    this._pendingRemoval.set(removal);
  }

  public closeRemoval(): void {
    this._pendingRemoval.set(null);
  }
}
