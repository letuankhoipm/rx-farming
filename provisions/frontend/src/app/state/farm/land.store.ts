import { computed, Inject, Injectable, OnDestroy, signal } from '@angular/core';
import { ActionResult, PlotBlock, TileAccess } from '@farming/index';
import { DemoFarm } from '@state/farm/demo-farm';
import { FARM } from './farm.token';

export interface LandCounts {
  readonly owned: number;
  readonly forSale: number;
}

/**
 * The blocks of land as a signal, for screens that list them (dev tools today, the shop later). `PlotBlockService` stays
 * the store; this follows its `PlotBlockUnlocked` / `PlotBlockLocked` events.
 */
@Injectable()
export class LandStore implements OnDestroy {
  private readonly _blocks = signal<readonly Readonly<PlotBlock>[]>([]);
  private readonly _off: (() => void)[];

  /** Tiles that can be used right now. */
  public readonly usableTiles = computed(() => this._blocks().reduce((sum, b) => (b.status === 'unlocked' ? sum + b.width * b.height : sum), 0));

  public blocks(): readonly Readonly<PlotBlock>[] {
    return this._blocks();
  }

  /** How many blocks the player owns, and how many the shop can still sell. */
  public counts(): LandCounts {
    return this._counts();
  }

  constructor(@Inject(FARM) private readonly _farm: DemoFarm) {
    this._refresh();
    this._off = [_farm.bus.on('PlotBlockUnlocked', () => this._refresh()), _farm.bus.on('PlotBlockLocked', () => this._refresh())];
  }

  /** Not a signal: hover asks it for every tile the pointer crosses. */
  public tileAccess(x: number, y: number): TileAccess {
    return this._farm.blocks.tileAccess(x, y);
  }

  private readonly _counts = computed<LandCounts>(() => {
    const blocks = this._blocks();
    return {
      owned: blocks.filter((b) => b.status === 'unlocked').length,
      forSale: blocks.filter((b) => b.status === 'locked-purchasable').length,
    };
  });
  /** Side of a block in tiles. */
  public get blockSize(): number {
    return this._farm.blocks.layout.blockSize;
  }

  /** The block the next purchase opens: next to the land already owned (see `PlotBlockService.nextPurchasableBlock`). */
  public nextBlock(): Readonly<PlotBlock> | null {
    return this._farm.blocks.nextPurchasableBlock();
  }

  /** The hook for the shop: opens a block once its price is paid (the caller takes the price). */
  public unlock(id: string): ActionResult<Readonly<PlotBlock>> {
    return this._farm.blocks.unlockPlotBlock(id);
  }

  /** Dev tools only: closes a block without plants again; its soil goes back to grass. */
  public lock(id: string): ActionResult {
    return this._farm.blocks.lockPlotBlock(id);
  }

  public ngOnDestroy(): void {
    this._off.forEach((off) => off());
  }

  private _refresh(): void {
    this._blocks.set(this._farm.blocks.blocks.map((block) => ({ ...block })));
  }
}
