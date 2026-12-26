import { computed, effect, Injectable, signal } from '@angular/core';
import { FarmUiStore } from '../farm/farm-ui.store';

/** What the farm screen's toolbar works on: crops (the farm toolbar) or livestock (RXF-018). */
export type FarmMode = 'crops' | 'livestock';

/** The livestock tools that stay in hand and are applied to pens. */
export type LivestockToolId = 'build' | 'buy' | 'feed' | 'clean' | 'treat' | 'collect';

export type LivestockDialog = 'build' | 'buy' | 'barn' | 'pen';

/**
 * What the livestock side of the farm screen shows and holds (RXF-018): the mode, the tool in hand, the pen type to
 * build, the species to buy, the pen picked and the dialog open. Provided by the farm page, so leaving the screen puts
 * everything away. A livestock dialog also opens the farm's `livestock` dialog, so Esc and the crop shortcuts wait for it
 * as for any other. The livestock itself is `LivestockStore`.
 */
@Injectable()
export class LivestockUiStore {
  private readonly _mode = signal<FarmMode>('crops');
  private readonly _tool = signal<LivestockToolId | null>(null);
  private readonly _buildType = signal<string | null>(null);
  private readonly _buySpecies = signal<string | null>(null);
  private readonly _selected = signal<number | null>(null);
  private readonly _dialog = signal<LivestockDialog | null>(null);

  public readonly mode = this._mode.asReadonly();
  private readonly _isLivestock = computed(() => this._mode() === 'livestock');

  public tool(): LivestockToolId | null {
    return this._tool();
  }

  public buildType(): string | null {
    return this._buildType();
  }

  public buySpecies(): string | null {
    return this._buySpecies();
  }

  public selected(): number | null {
    return this._selected();
  }

  public dialog(): LivestockDialog | null {
    return this._dialog();
  }

  public isLivestock(): boolean {
    return this._isLivestock();
  }

  constructor(private readonly _farmUi: FarmUiStore) {
    // Another dialog of the farm took the screen (or Esc closed it): ours is gone too.
    effect(() => {
      if (this._farmUi.view().dialog !== 'livestock' && this._dialog() !== null) this._dialog.set(null);
    });
  }

  /** Switches the toolbar; every tool of the side left is put away. */
  public setMode(mode: FarmMode): void {
    if (this._mode() === mode) return;
    this._mode.set(mode);
    this._tool.set(null);
    this.closeDialog();
    if (mode === 'livestock') this._farmUi.selectCursor();
  }

  /** Puts a tool in hand; the same tool again puts it away. */
  public toggleTool(tool: LivestockToolId): void {
    this.setTool(this._tool() === tool ? null : tool);
  }

  public setTool(tool: LivestockToolId | null): void {
    this._tool.set(tool);
  }

  /** Takes the Build tool in hand with the pen type to build. */
  public chooseBuild(typeId: string): void {
    this._buildType.set(typeId);
    this._tool.set('build');
    this.closeDialog();
  }

  /** Takes the Buy Animals tool in hand with the species to buy: each pen clicked gets one. */
  public chooseBuy(speciesId: string): void {
    this._buySpecies.set(speciesId);
    this._tool.set('buy');
    this.closeDialog();
  }

  public select(penId: number | null): void {
    this._selected.set(penId);
  }

  public openDialog(dialog: LivestockDialog, penId: number | null = null): void {
    if (penId !== null) this._selected.set(penId);
    this._dialog.set(dialog);
    this._farmUi.openDialog('livestock');
  }

  /** The dialog's button and its shortcut: opens it, or closes it when it is already open. */
  public toggleDialog(dialog: LivestockDialog): void {
    if (this._dialog() === dialog) this.closeDialog();
    else this.openDialog(dialog);
  }

  public closeDialog(): void {
    if (this._dialog() === null) return;
    this._dialog.set(null);
    if (this._farmUi.view().dialog === 'livestock') this._farmUi.closeDialog();
  }
}
