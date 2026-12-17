import { Season } from '@farming/index';
import { Container, Sprite } from 'pixi.js';
import { affectedTiles, computeSoilMask, soilTextureKey, wetSoilTextureKey } from '../util/autotile.func';
import { tileKey } from '../util/decor.func';
import { ObjectPool } from '../util/object-pool';
import { Easings } from '../core/tween-manager';
import { seasonKey } from '../util/season-look.func';
import { RenderContext } from './render-context';

export type SoilHint = 'till' | 'water';

interface SoilEntry {
  soil: Sprite | null;
  wet: Sprite | null;
  mask: number;
}

const NO_MASK = -1;

/** Tilled/watered soil. At most two sprites per tile (soil + its watered look on top), both pooled and created lazily. */
export class SoilRenderer {
  private readonly _entries = new Map<string, SoilEntry>();
  private readonly _soilPool: ObjectPool<Sprite>;
  private readonly _wetPool: ObjectPool<Sprite>;
  private _season: Season = 'spring';

  constructor(
    private readonly _layer: Container,
    private readonly _ctx: RenderContext,
  ) {
    const make = () => {
      const sprite = new Sprite();
      sprite.anchor.set(0.5);
      return sprite;
    };
    const reset = (sprite: Sprite) => {
      sprite.removeFromParent();
      sprite.alpha = 1;
      sprite.scale.set(1);
    };
    const dispose = (sprite: Sprite) => sprite.destroy();
    this._soilPool = new ObjectPool(make, reset, dispose);
    this._wetPool = new ObjectPool(make, reset, dispose);
  }

  public get activeSoilSprites(): number {
    let n = 0;
    this._entries.forEach((e) => (n += e.soil ? 1 : 0));
    return n;
  }

  public get activeWetSprites(): number {
    let n = 0;
    this._entries.forEach((e) => (n += e.wet ? 1 : 0));
    return n;
  }

  /** Updates one tile and its in-bounds neighbours (their autotile mask may change); only `(x, y)` animates. */
  public reconcileWithNeighbours(x: number, y: number, hint?: SoilHint): void {
    const { state } = this._ctx;
    for (const tile of affectedTiles(x, y, state.width, state.height)) {
      this.reconcile(tile.x, tile.y, tile.x === x && tile.y === y ? hint : undefined);
    }
  }

  public reconcile(x: number, y: number, hint?: SoilHint): void {
    const { state, config, textures, tweens, projection } = this._ctx;
    const key = tileKey(x, y);
    const plot = state.getPlot(x, y);
    const hasSoil = !!plot && plot.state !== 'untilled';
    let entry = this._entries.get(key);

    if (!hasSoil) {
      if (entry) this._releaseEntry(key, entry);
      return;
    }
    entry ??= { soil: null, wet: null, mask: NO_MASK };
    this._entries.set(key, entry);

    const center = projection.toScreen((x + 0.5) * config.tileSize, (y + 0.5) * config.tileSize);
    const mask = computeSoilMask(x, y, state.width, state.height, (nx, ny) => state.getPlot(nx, ny)?.state !== 'untilled');

    if (!entry.soil) {
      entry.soil = this._soilPool.acquire();
      entry.soil.position.set(center.x, center.y);
      this._layer.addChild(entry.soil);
      if (hint === 'till') {
        const sprite = entry.soil;
        const start = config.animation.tillStartScale;
        tweens.start(`soil:${key}`, config.animation.tillMs, (v) => {
          sprite.scale.set(start + (1 - start) * v);
          sprite.alpha = v;
        }, Easings.easeOutQuad);
      }
    }
    if (entry.mask !== mask) {
      entry.soil.texture = textures.get(this._soilKey(mask));
      if (entry.wet) entry.wet.texture = textures.get(this._wetKey(mask));
      entry.mask = mask;
    }

    const wantWet = plot.watered;
    if (wantWet) {
      const fadingOut = !!entry.wet && tweens.isActive(`wet:${key}`);
      if (!entry.wet) {
        entry.wet = this._wetPool.acquire();
        entry.wet.texture = textures.get(this._wetKey(mask));
        entry.wet.position.set(center.x, center.y);
        this._layer.addChild(entry.wet);
        const wet = entry.wet;
        tweens.start(`wet:${key}`, hint === 'water' ? config.animation.waterFadeMs : 0, (v) => (wet.alpha = v * config.wetOverlayAlpha));
      } else if (fadingOut) {
        tweens.cancel(`wet:${key}`);
        entry.wet.alpha = config.wetOverlayAlpha;
      }
    } else if (entry.wet && !tweens.isActive(`wet:${key}`)) {
      this._wetPool.release(entry.wet);
      entry.wet = null;
    }
  }

  /** The grass around the beds changes with the season. */
  public setSeason(season: Season): void {
    if (season === this._season) return;
    this._season = season;
    this._entries.forEach(({ soil, wet, mask }) => {
      if (soil) soil.texture = this._ctx.textures.get(this._soilKey(mask));
      if (wet) wet.texture = this._ctx.textures.get(this._wetKey(mask));
    });
  }

  /** Day rollover: fades every wet overlay out, then returns it to the pool. */
  public fadeOutWet(): void {
    const { config, tweens, state } = this._ctx;
    this._entries.forEach((entry, key) => {
      const wet = entry.wet;
      if (!wet) return;
      const [x, y] = key.split(',').map(Number);
      if (state.getPlot(x, y)?.watered) return;
      const from = wet.alpha;
      tweens.start(`wet:${key}`, config.animation.dayEndFadeMs, (v) => (wet.alpha = from * (1 - v)), Easings.linear, () => {
        if (entry.wet === wet && !state.getPlot(x, y)?.watered) {
          this._wetPool.release(wet);
          entry.wet = null;
        }
      });
    });
  }

  public syncAll(): void {
    const { state } = this._ctx;
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) this.reconcile(x, y);
    }
  }

  public clear(): void {
    this._entries.forEach((entry, key) => this._releaseEntry(key, entry));
    this._entries.clear();
  }

  public destroy(): void {
    this.clear();
    this._soilPool.destroy();
    this._wetPool.destroy();
  }

  private _soilKey(mask: number): string {
    return seasonKey(soilTextureKey(mask), this._season);
  }

  private _wetKey(mask: number): string {
    return seasonKey(wetSoilTextureKey(mask), this._season);
  }

  private _releaseEntry(key: string, entry: SoilEntry): void {
    this._ctx.tweens.cancel(`soil:${key}`);
    this._ctx.tweens.cancel(`wet:${key}`);
    if (entry.soil) this._soilPool.release(entry.soil);
    if (entry.wet) this._wetPool.release(entry.wet);
    this._entries.delete(key);
  }
}
