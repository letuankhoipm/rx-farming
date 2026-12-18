import { EventBus } from '../events/planting-events';
import { ActionResult, fail, ok, Plot } from '../model/types';
import { GameMapConfig, MapLayout, PlotBlock, PlotBlockSave, TileAccess, TilePoint } from './land.types';
import { blockId, resolveMapLayout } from './map-layout';

export interface PlotBlockServiceDeps {
  config: GameMapConfig;
  bus: EventBus;
}

/**
 * Who may use which tile. The world is grass; only the playable area can ever be farmed, and only in the blocks that are
 * unlocked. `PlotGrid` asks `isUsable` before tilling, so a locked tile cannot be used by any action.
 */
export class PlotBlockService {
  public readonly layout: MapLayout;

  private readonly _blocks: PlotBlock[] = [];
  private readonly _byId = new Map<string, PlotBlock>();

  constructor(private readonly _deps: PlotBlockServiceDeps) {
    this.layout = resolveMapLayout(_deps.config);
    const { playable, blockSize, blockCols, blockRows } = this.layout;
    for (let row = 0; row < blockRows; row++) {
      for (let col = 0; col < blockCols; col++) {
        const x = playable.x + col * blockSize;
        const y = playable.y + row * blockSize;
        const block: PlotBlock = {
          id: blockId(col, row),
          col,
          row,
          x,
          y,
          width: Math.min(blockSize, playable.x + playable.cols - x),
          height: Math.min(blockSize, playable.y + playable.rows - y),
          status: 'locked-purchasable',
        };
        this._blocks.push(block);
        this._byId.set(block.id, block);
      }
    }
    this.reset();
  }

  /** Every block of the playable area, row-major. */
  public get blocks(): readonly Readonly<PlotBlock>[] {
    return this._blocks;
  }

  /** Tiles that can be used right now. */
  public get usableTileCount(): number {
    return this._blocks.reduce((sum, b) => (b.status === 'unlocked' ? sum + b.width * b.height : sum), 0);
  }

  /** The middle of the playable area: where the camera opens. */
  public get playableCenter(): TilePoint {
    const { x, y, cols, rows } = this.layout.playable;
    return { x: x + Math.floor(cols / 2), y: y + Math.floor(rows / 2) };
  }

  public getBlock(id: string): Readonly<PlotBlock> | undefined {
    return this._byId.get(id);
  }

  /** The block that holds the tile; `null` outside the playable area. */
  public blockAt(x: number, y: number): Readonly<PlotBlock> | null {
    const { playable, blockSize, blockCols } = this.layout;
    const dx = x - playable.x;
    const dy = y - playable.y;
    if (!Number.isInteger(x) || !Number.isInteger(y) || dx < 0 || dy < 0 || dx >= playable.cols || dy >= playable.rows) return null;
    return this._blocks[Math.floor(dy / blockSize) * blockCols + Math.floor(dx / blockSize)];
  }

  public tileAccess(x: number, y: number): TileAccess {
    const block = this.blockAt(x, y);
    if (!block) return 'locked';
    return block.status === 'unlocked' ? 'available' : 'locked-purchasable';
  }

  public isUsable(x: number, y: number): boolean {
    return this.tileAccess(x, y) === 'available';
  }

  /**
   * Opens a block for good. This is the hook for the shop: it does not check or take any price, the caller does that
   * first. Emits `PlotBlockUnlocked`.
   */
  public unlockPlotBlock(id: string): ActionResult<Readonly<PlotBlock>> {
    const block = this._byId.get(id);
    if (!block) return fail('UNKNOWN_BLOCK');
    if (block.status === 'unlocked') return fail('BLOCK_ALREADY_UNLOCKED');
    block.status = 'unlocked';
    this._deps.bus.emit({ type: 'PlotBlockUnlocked', blockId: block.id, col: block.col, row: block.row });
    return ok(block);
  }

  /**
   * Dev tools only: closes a block again. Refused while anything is on its soil, so no crop is ever left on a locked
   * tile. Emits `PlotBlockLocked`.
   */
  public lockPlotBlock(id: string, plotAt: (x: number, y: number) => Readonly<Plot> | undefined): ActionResult {
    const block = this._byId.get(id);
    if (!block) return fail('UNKNOWN_BLOCK');
    if (block.status !== 'unlocked') return fail('BLOCK_ALREADY_LOCKED');
    for (let y = block.y; y < block.y + block.height; y++) {
      for (let x = block.x; x < block.x + block.width; x++) {
        const plot = plotAt(x, y);
        if (plot && (plot.state !== 'untilled' || plot.crop)) return fail('BLOCK_NOT_EMPTY');
      }
    }
    block.status = 'locked-purchasable';
    this._deps.bus.emit({ type: 'PlotBlockLocked', blockId: block.id, col: block.col, row: block.row });
    return ok();
  }

  /** Back to a new game: only the starter blocks are open. Emits nothing (a load redraws everything). */
  public reset(): void {
    const starters = new Set(this.layout.starterBlocks.map(({ col, row }) => blockId(col, row)));
    for (const block of this._blocks) block.status = starters.has(block.id) ? 'unlocked' : 'locked-purchasable';
  }

  public toSave(): PlotBlockSave {
    return { unlocked: this._blocks.filter((b) => b.status === 'unlocked').map((b) => b.id) };
  }

  /**
   * Takes the unlocked blocks from a save. Never throws: data that is not a block list keeps a new game's blocks, and
   * ids of blocks this map does not have are dropped. Emits nothing. Returns one message per repair.
   */
  public restore(data: unknown): string[] {
    this.reset();
    const unlocked = (data as Partial<PlotBlockSave> | null)?.unlocked;
    if (data === undefined || data === null) return [];
    if (!Array.isArray(unlocked)) return [`Invalid land blocks ${JSON.stringify(data)}; a new game's blocks are open`];
    const repairs: string[] = [];
    const ids = new Set<string>();
    for (const id of unlocked) {
      if (typeof id === 'string' && this._byId.has(id)) ids.add(id);
      else repairs.push(`Unknown land block ${JSON.stringify(id)}; dropped`);
    }
    for (const block of this._blocks) block.status = ids.has(block.id) ? 'unlocked' : 'locked-purchasable';
    return repairs;
  }
}
