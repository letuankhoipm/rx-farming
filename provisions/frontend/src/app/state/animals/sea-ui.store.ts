import { computed, Injectable, signal } from '@angular/core';

/** The tools of the Sea bay that stay in hand and are applied to tiles. */
export type SeaToolId = 'stock' | 'feed' | 'harvest' | 'care';

/** What the Care tool does to a tile. */
export type SeaCareTool = 'clean' | 'treat' | 'shelter' | 'aerator';

export type SeaDialog = 'stock' | 'tank' | 'inventory' | 'store';

/**
 * What the Sea bay screen shows and holds (RXF-016): the tool in hand, the species to stock and how many per tile, the
 * tile picked, the dialog open and the tile seen in the Underwater View. Provided by the Sea bay page, so leaving the
 * screen puts everything away. The farm itself is `SeaFarmStore`.
 */
@Injectable()
export class SeaUiStore {
  private readonly _tool = signal<SeaToolId | null>(null);
  private readonly _care = signal<SeaCareTool>('clean');
  private readonly _species = signal<string | null>(null);
  private readonly _count = signal(0);
  private readonly _selected = signal<number | null>(null);
  private readonly _dialog = signal<SeaDialog | null>(null);
  /** The tile the Seed Stock dialog stocks straight away (opened from an empty tile), or null to put the tool in hand. */
  private readonly _stockTarget = signal<number | null>(null);
  private readonly _underwater = signal<number | null>(null);
  private readonly _devOpen = signal(false);

  public readonly tool = this._tool.asReadonly();
  public readonly careTool = this._care.asReadonly();
  public readonly stockSpecies = this._species.asReadonly();
  public readonly stockCount = this._count.asReadonly();
  public readonly selected = this._selected.asReadonly();
  public readonly dialog = this._dialog.asReadonly();
  public readonly stockTarget = this._stockTarget.asReadonly();
  public readonly underwater = this._underwater.asReadonly();
  /** The dev panel is shown (demo farm only). */
  public readonly devOpen = this._devOpen.asReadonly();
  /** A dialog or the Underwater View covers the sea: the toolbar keys wait. */
  public readonly covered = computed(() => this._dialog() !== null || this._underwater() !== null);

  /** Puts a tool in hand; the same tool again puts it away. */
  public toggleTool(tool: SeaToolId): void {
    this._tool.set(this._tool() === tool ? null : tool);
  }

  public setTool(tool: SeaToolId | null): void {
    this._tool.set(tool);
  }

  /** Puts the Care tool in hand with what it does. */
  public setCare(care: SeaCareTool): void {
    this._care.set(care);
    this._tool.set('care');
  }

  /** The species and how many juveniles go into each tile stocked. */
  public chooseStock(speciesId: string, count: number): void {
    this._species.set(speciesId);
    this._count.set(Math.max(1, Math.floor(count)));
  }

  public select(index: number | null): void {
    this._selected.set(index);
  }

  public openDialog(dialog: SeaDialog, stockTarget: number | null = null): void {
    this._dialog.set(dialog);
    this._stockTarget.set(dialog === 'stock' ? stockTarget : null);
  }

  public closeDialog(): void {
    this._dialog.set(null);
    this._stockTarget.set(null);
  }

  public openUnderwater(index: number): void {
    this._selected.set(index);
    this._underwater.set(index);
  }

  public closeUnderwater(): void {
    this._underwater.set(null);
  }

  public toggleDev(): void {
    this._devOpen.update((open) => !open);
  }
}
