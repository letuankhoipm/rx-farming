import { Season } from '@farming/index';
import { Container, Sprite } from 'pixi.js';
import { affectedTiles, computeSoilMask } from '../util/autotile.func';
import { tileKey } from '../util/decor.func';
import { ObjectPool } from '../util/object-pool';
import { soilSnowKey } from '../util/season-look.func';
import { RenderContext } from './render-context';

/** Snow of one season at one cover; `null` = bare soil. */
type SnowLevel = { season: Season; cover: number } | null;

interface SnowTile {
  mask: number;
  base: Sprite | null;
  top: Sprite | null;
}

const FADE_KEY = 'soil-snow';

/**
 * Snow lying on the tilled beds. `base` is the snow that lies there; while it changes, `top` holds the other level and
 * fades: in over `base` as more snow settles, out of it as snow melts. More snow only adds to less (`paintSoilSnow`),
 * so the fade never uncovers soil that should stay white.
 */
export class SoilSnowRenderer {
  private readonly _tiles = new Map<string, SnowTile>();
  private readonly _pool: ObjectPool<Sprite>;
  private readonly _baseLayer = new Container();
  private readonly _topLayer = new Container();
  private _base: SnowLevel = null;
  private _top: SnowLevel = null;
  /** Where the snow is heading. */
  private _target: SnowLevel = null;

  constructor(
    layer: Container,
    private readonly _ctx: RenderContext,
  ) {
    layer.addChild(this._baseLayer, this._topLayer);
    this._pool = new ObjectPool(
      () => {
        const sprite = new Sprite();
        sprite.anchor.set(0.5);
        return sprite;
      },
      (sprite) => sprite.removeFromParent(),
      (sprite) => sprite.destroy(),
    );
  }

  /** Beds with snow on them, counting both levels while they fade. */
  public get activeSprites(): number {
    let n = 0;
    this._tiles.forEach(({ base, top }) => (n += (base ? 1 : 0) + (top ? 1 : 0)));
    return n;
  }

  /** The snow that lies on every bed once any fade is over. */
  public get cover(): number {
    return this._target?.cover ?? 0;
  }

  /** Lets snow settle (`settleMs`) or melt (`meltMs`) to `cover`; `now` skips the wait, as when the farm opens. */
  public setCover(season: Season, cover: number, now = false): void {
    const target: SnowLevel = cover > 0 ? { season, cover } : null;
    if (sameLevel(target, this._target)) return;
    const { tweens, config } = this._ctx;
    tweens.complete(FADE_KEY);
    const from = this._base;
    this._target = target;
    if (now || !tweens.enabled) {
      this._base = target;
      this.syncAll();
      return;
    }
    const settles = (target?.cover ?? 0) > (from?.cover ?? 0);
    // Settling: the new snow fades in on top. Melting: what is left lies below, the old snow fades out on top.
    this._base = settles ? from : target;
    this._top = settles ? target : from;
    this._topLayer.alpha = settles ? 0 : 1;
    this.syncAll();
    const { settleMs, meltMs } = config.season.soilSnow;
    tweens.start(
      FADE_KEY,
      settles ? settleMs : meltMs,
      (v) => (this._topLayer.alpha = settles ? v : 1 - v),
      undefined,
      () => {
        this._base = target;
        this._top = null;
        this._topLayer.alpha = 1;
        this.syncAll();
      },
    );
  }

  /** Updates one tile and its neighbours: a new or cleared bed changes their outline. */
  public reconcileWithNeighbours(x: number, y: number): void {
    const { state } = this._ctx;
    for (const tile of affectedTiles(x, y, state.width, state.height)) this.reconcile(tile.x, tile.y);
  }

  public reconcile(x: number, y: number): void {
    const { state, config, projection, textures } = this._ctx;
    const key = tileKey(x, y);
    const bed = !!state.getPlot(x, y) && state.getPlot(x, y)?.state !== 'untilled';
    const tile = this._tiles.get(key) ?? { mask: 0, base: null, top: null };
    const mask = computeSoilMask(x, y, state.width, state.height, (nx, ny) => state.getPlot(nx, ny)?.state !== 'untilled');
    const centre = projection.toScreen((x + 0.5) * config.tileSize, (y + 0.5) * config.tileSize);
    const show = (sprite: Sprite | null, level: SnowLevel, layer: Container): Sprite | null => {
      if (!bed || !level) {
        if (sprite) this._pool.release(sprite);
        return null;
      }
      const snow = sprite ?? this._pool.acquire();
      snow.texture = textures.get(soilSnowKey(mask, level.cover, level.season));
      snow.position.set(centre.x, centre.y);
      if (snow.parent !== layer) layer.addChild(snow);
      return snow;
    };
    tile.mask = mask;
    tile.base = show(tile.base, this._base, this._baseLayer);
    tile.top = show(tile.top, this._top, this._topLayer);
    if (tile.base || tile.top) this._tiles.set(key, tile);
    else this._tiles.delete(key);
  }

  public syncAll(): void {
    const { state } = this._ctx;
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) this.reconcile(x, y);
    }
  }

  public clear(): void {
    this._tiles.forEach(({ base, top }) => [base, top].forEach((sprite) => sprite && this._pool.release(sprite)));
    this._tiles.clear();
  }

  public destroy(): void {
    this._ctx.tweens.cancel(FADE_KEY);
    this.clear();
    this._pool.destroy();
    this._baseLayer.destroy();
    this._topLayer.destroy();
  }
}

function sameLevel(a: SnowLevel, b: SnowLevel): boolean {
  return a === b || (!!a && !!b && a.season === b.season && a.cover === b.cover);
}
