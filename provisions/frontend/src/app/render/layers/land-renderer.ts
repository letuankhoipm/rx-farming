import { PlotBlock, TileAccess } from '@farming/index';
import { Container, Graphics, Sprite } from 'pixi.js';
import { LOCK_KEY } from '../assets/placeholder-texture-factory';
import { RenderContext } from '../core/render-context';

const NUDGE_KEY = 'land:nudge';
const FLASH_KEY = 'land:flash';
/** Back-and-forth swings of the lock when a locked block is clicked. */
const NUDGE_SWINGS = 3;

/**
 * Locked land. Grass outside the playable area gets a darker veil and nothing else; a block waiting to be unlocked gets
 * a lighter veil, a frame and a lock. Everything flat lies in `plane`, which the renderer skews like the hover overlay;
 * the locks stand upright in `icons`. Three Graphics in all, whatever the size of the world.
 */
export class LandRenderer {
  private readonly _veil = new Graphics();
  private readonly _frames = new Graphics();
  private readonly _grid = new Graphics();
  private readonly _flash = new Graphics();
  private readonly _locks = new Map<string, Sprite>();
  private _gridVisible = false;

  constructor(
    private readonly _plane: Container,
    private readonly _icons: Container,
    private readonly _ctx: RenderContext,
  ) {
    for (const g of [this._veil, this._frames, this._grid, this._flash]) {
      g.eventMode = 'none';
      _plane.addChild(g);
    }
    this._grid.visible = false;
    this._flash.visible = false;
    _icons.eventMode = 'none';
  }

  public get lockCount(): number {
    return this._locks.size;
  }

  /** Redraws from state: on load, and whenever a block opens or closes. */
  public build(): void {
    const { state, config, textures, projection } = this._ctx;
    const look = config.land;
    const size = config.tileSize;
    this._veil.clear();
    this._frames.clear();
    this._clearLocks();
    if (this._gridVisible) this._drawGrid();
    if (!state.getTileAccess) return;

    // One rectangle per run of equal tiles in a row: a few hundred at most, filled in two batches.
    this._fillRuns('locked', look.lockedColor, look.lockedAlpha);
    this._fillRuns('locked-purchasable', look.purchasableColor, look.purchasableAlpha);

    const inset = look.borderWidth / 2;
    for (const block of this._waiting()) {
      this._frames.rect(block.x * size + inset, block.y * size + inset, block.width * size - look.borderWidth, block.height * size - look.borderWidth);
      const lock = new Sprite(textures.get(LOCK_KEY));
      const centre = projection.toScreen((block.x + block.width / 2) * size, (block.y + block.height / 2) * size);
      lock.anchor.set(0.5);
      lock.scale.set(look.lockScale);
      lock.position.set(centre.x, centre.y);
      this._icons.addChild(lock);
      this._locks.set(block.id, lock);
    }
    if (this._locks.size > 0) this._frames.stroke({ width: look.borderWidth, color: look.borderColor, alpha: look.borderAlpha });
  }

  /** A click on land that cannot be used: the lock of a block shakes, a tile outside the area flashes. */
  public nudge(x: number, y: number): void {
    const access = this._ctx.state.getTileAccess?.(x, y);
    if (access === 'locked-purchasable') this._shake(x, y);
    else if (access === 'locked') this._flashTile(x, y);
  }

  /** Dev tools: lines around every tile of the world. */
  public setGridVisible(visible: boolean): void {
    this._gridVisible = visible;
    this._grid.visible = visible;
    if (visible) this._drawGrid();
    else this._grid.clear();
  }

  public destroy(): void {
    this._ctx.tweens.cancel(FLASH_KEY);
    this._clearLocks();
    for (const g of [this._veil, this._frames, this._grid, this._flash]) g.destroy();
  }

  private _waiting(): readonly Readonly<PlotBlock>[] {
    return (this._ctx.state.getPlotBlocks?.() ?? []).filter((block) => block.status === 'locked-purchasable');
  }

  private _fillRuns(access: TileAccess, color: number, alpha: number): void {
    const { state, config } = this._ctx;
    const size = config.tileSize;
    let any = false;
    for (let y = 0; y < state.height; y++) {
      let start = -1;
      for (let x = 0; x <= state.width; x++) {
        const inside = x < state.width && state.getTileAccess!(x, y) === access && !state.isLotTile?.(x, y);
        if (inside && start < 0) start = x;
        if (!inside && start >= 0) {
          this._veil.rect(start * size, y * size, (x - start) * size, size);
          start = -1;
          any = true;
        }
      }
    }
    if (any) this._veil.fill({ color, alpha });
  }

  private _drawGrid(): void {
    const { state, config } = this._ctx;
    const size = config.tileSize;
    const { gridColor, gridAlpha, gridWidth } = config.land;
    const g = this._grid;
    g.clear();
    for (let x = 0; x <= state.width; x++) g.moveTo(x * size, 0).lineTo(x * size, state.height * size);
    for (let y = 0; y <= state.height; y++) g.moveTo(0, y * size).lineTo(state.width * size, y * size);
    g.stroke({ width: gridWidth, color: gridColor, alpha: gridAlpha });
  }

  private _shake(x: number, y: number): void {
    const block = this._waiting().find((b) => x >= b.x && y >= b.y && x < b.x + b.width && y < b.y + b.height);
    const lock = block && this._locks.get(block.id);
    if (!block || !lock) return;
    const key = `${NUDGE_KEY}:${block.id}`;
    const { tweens, config } = this._ctx;
    tweens.complete(key);
    const home = lock.x;
    const { nudgeMs, nudgePx } = config.land;
    tweens.start(key, nudgeMs, (v) => {
      if (!lock.destroyed) lock.x = home + Math.round(Math.sin(v * Math.PI * 2 * NUDGE_SWINGS) * (1 - v) * nudgePx);
    });
  }

  private _flashTile(x: number, y: number): void {
    const { tweens, config } = this._ctx;
    const size = config.tileSize;
    const { flashColor, flashAlpha, nudgeMs } = config.land;
    const flash = this._flash;
    // Ends the flash before, whose end would hide this one.
    tweens.complete(FLASH_KEY);
    flash.clear().rect(x * size, y * size, size, size).fill({ color: flashColor });
    flash.visible = true;
    tweens.start(
      FLASH_KEY,
      nudgeMs,
      (v) => (flash.alpha = flashAlpha * (1 - v)),
      undefined,
      () => (flash.visible = false),
    );
  }

  private _clearLocks(): void {
    this._locks.forEach((lock, id) => {
      this._ctx.tweens.cancel(`${NUDGE_KEY}:${id}`);
      lock.destroy();
    });
    this._locks.clear();
  }
}
