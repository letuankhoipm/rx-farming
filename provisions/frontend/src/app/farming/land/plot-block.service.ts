import { EventBus } from '../events/planting-events';
import { PlotGrid } from '../model/plot-grid';
import { ActionResult, fail, ok, Plot } from '../model/types';
import { GameMapConfig, MapLayout, PlotBlock, PlotBlockSave, TileAccess, TilePoint } from './land.types';
import { blockId, resolveMapLayout } from './map-layout';

export interface PlotBlockServiceDeps {
  config: GameMapConfig;
  bus: EventBus;
  /**
   * The plots. When given, an unlocked block is a field of soil ready for seeds (its tiles are tilled), and a block that
   * is locked again goes back to grass. Without it the service only says who may use which tile.
   */
  grid?: PlotGrid;
}

/**
 * Who may use which tile. The world is grass; only the playable area can ever be farmed, and only in the blocks that are
 * unlocked. Each unlocked block is a field of soil, ready to sow: the land grows by whole fields, never by single tiles
 * of grass. `PlotGrid` asks `isUsable` before tilling, so a locked tile cannot be used by any action.
 */
export class PlotBlockService {
  public readonly layout: MapLayout;

  private readonly _blocks: PlotBlock[] = [];
  private readonly _byId = new Map<string, PlotBlock>();

  constructor(private readonly _deps: PlotBlockServiceDeps) {
    this.layout = resolveMapLayout(_deps.config);
    const { playable, blockSize, blockCols, blockRows, landCols, landRows, pathWidth } = this.layout;
    const stride = blockSize + pathWidth;
    for (let row = 0; row < blockRows; row++) {
      for (let col = 0; col < blockCols; col++) {
        const block: PlotBlock = {
          id: blockId(col, row),
          col,
          row,
          x: playable.x + col * stride,
          y: playable.y + row * stride,
          width: Math.min(blockSize, landCols - col * blockSize),
          height: Math.min(blockSize, landRows - row * blockSize),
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

  /** The block that holds the tile; `null` outside the playable area and on a path. */
  public blockAt(x: number, y: number): Readonly<PlotBlock> | null {
    if (!this._inPlayable(x, y)) return null;
    const { playable, blockSize, blockCols, pathWidth } = this.layout;
    const stride = blockSize + pathWidth;
    const dx = x - playable.x;
    const dy = y - playable.y;
    const block = this._blocks[Math.floor(dy / stride) * blockCols + Math.floor(dx / stride)];
    return block && x < block.x + block.width && y < block.y + block.height ? block : null;
  }

  /**
   * The block the next purchase opens: the land grows outward from what the player owns. It is a locked block next to
   * an unlocked one (sharing a side, never only a corner), the closest to a starter block (in blocks, across plus down),
   * the first in row-major order on a tie. With no unlocked land at all, it is the locked block closest to a starter
   * block. `null` once every block is open.
   */
  public nextPurchasableBlock(): Readonly<PlotBlock> | null {
    const locked = this._blocks.filter((b) => b.status !== 'unlocked');
    const open = this._blocks.filter((b) => b.status === 'unlocked');
    const touching = locked.filter((b) => open.some((o) => Math.abs(o.col - b.col) + Math.abs(o.row - b.row) === 1));
    const candidates = touching.length > 0 ? touching : locked;
    const starters = this.layout.starterBlocks.length > 0 ? this.layout.starterBlocks : [{ col: 0, row: 0 }];
    const distance = (b: PlotBlock): number => Math.min(...starters.map((s) => Math.abs(s.col - b.col) + Math.abs(s.row - b.row)));
    // Blocks are row-major, so the first of the nearest is the row-major tie-break.
    return candidates.reduce<PlotBlock | null>((best, b) => (best === null || distance(b) < distance(best) ? b : best), null);
  }

  /** A tile of the paved path between blocks. */
  public isPath(x: number, y: number): boolean {
    return this._inPlayable(x, y) && !this.blockAt(x, y);
  }

  public tileAccess(x: number, y: number): TileAccess {
    const block = this.blockAt(x, y);
    if (block) return block.status === 'unlocked' ? 'available' : 'locked-purchasable';
    return this._inPlayable(x, y) ? 'path' : 'locked';
  }

  private _inPlayable(x: number, y: number): boolean {
    const { x: px, y: py, cols, rows } = this.layout.playable;
    return Number.isInteger(x) && Number.isInteger(y) && x >= px && y >= py && x < px + cols && y < py + rows;
  }

  public isUsable(x: number, y: number): boolean {
    return this.tileAccess(x, y) === 'available';
  }

  /**
   * Opens a block for good, as a field of soil ready to sow. This is the hook for the shop: it does not check or take any
   * price, the caller does that first. Emits `PlotBlockUnlocked` once the soil is ready.
   */
  public unlockPlotBlock(id: string): ActionResult<Readonly<PlotBlock>> {
    const block = this._byId.get(id);
    if (!block) return fail('UNKNOWN_BLOCK');
    if (block.status === 'unlocked') return fail('BLOCK_ALREADY_UNLOCKED');
    block.status = 'unlocked';
    this._prepare(block);
    this._deps.bus.emit({ type: 'PlotBlockUnlocked', blockId: block.id, col: block.col, row: block.row });
    return ok(block);
  }

  /**
   * Dev tools only: closes a block again and its soil goes back to grass. Refused while a plant grows on it, so no crop
   * is ever left on a locked tile. Emits `PlotBlockLocked`.
   */
  public lockPlotBlock(id: string, plotAt: (x: number, y: number) => Readonly<Plot> | undefined = (x, y) => this._deps.grid?.get(x, y)): ActionResult {
    const block = this._byId.get(id);
    if (!block) return fail('UNKNOWN_BLOCK');
    if (block.status !== 'unlocked') return fail('BLOCK_ALREADY_LOCKED');
    if (this._plotsOf(block, plotAt).some((plot) => plot.crop)) return fail('BLOCK_NOT_EMPTY');
    block.status = 'locked-purchasable';
    for (const plot of this._plotsOf(block, (x, y) => this._deps.grid?.get(x, y))) {
      plot.state = 'untilled';
      plot.watered = false;
    }
    this._deps.bus.emit({ type: 'PlotBlockLocked', blockId: block.id, col: block.col, row: block.row });
    return ok();
  }

  /** Back to a new game: only the starter blocks are open, as fields of soil. Emits nothing (a load redraws everything). */
  public reset(): void {
    this._openStarters();
    this.prepareSoil();
  }

  private _openStarters(): void {
    const starters = new Set(this.layout.starterBlocks.map(({ col, row }) => blockId(col, row)));
    for (const block of this._blocks) block.status = starters.has(block.id) ? 'unlocked' : 'locked-purchasable';
  }

  /**
   * Turns the grass of every unlocked block into soil ready to sow; soil and plants already there stay as they are. Call
   * it after a save is loaded (a save from before fields existed has grass there). Emits nothing. Returns how many tiles
   * changed.
   */
  public prepareSoil(): number {
    return this._blocks.reduce((sum, block) => (block.status === 'unlocked' ? sum + this._prepare(block) : sum), 0);
  }

  private _prepare(block: Readonly<PlotBlock>): number {
    let changed = 0;
    for (const plot of this._plotsOf(block, (x, y) => this._deps.grid?.get(x, y))) {
      if (plot.state !== 'untilled') continue;
      plot.state = 'tilled';
      plot.watered = false;
      changed++;
    }
    return changed;
  }

  private _plotsOf<T extends Readonly<Plot>>(block: Readonly<PlotBlock>, plotAt: (x: number, y: number) => T | undefined): T[] {
    const plots: T[] = [];
    for (let y = block.y; y < block.y + block.height; y++) {
      for (let x = block.x; x < block.x + block.width; x++) {
        const plot = plotAt(x, y);
        if (plot) plots.push(plot);
      }
    }
    return plots;
  }

  public toSave(): PlotBlockSave {
    return { unlocked: this._blocks.filter((b) => b.status === 'unlocked').map((b) => b.id) };
  }

  /**
   * Takes the unlocked blocks from a save. Never throws: data that is not a block list keeps a new game's blocks, and
   * ids of blocks this map does not have are dropped. Emits nothing. Returns one message per repair. Load the plots
   * after it, then call `prepareSoil`.
   */
  public restore(data: unknown): string[] {
    this._openStarters();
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
