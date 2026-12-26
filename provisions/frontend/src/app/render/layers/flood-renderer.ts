import { hasSoil } from '@farming/index';
import { Container, Sprite } from 'pixi.js';
import { Easings } from '../core/tween-manager';
import { FloodLevel, floodTextureKey } from '../assets/autotile.func';
import { isMature } from '../assets/crop-texture-key.func';
import { tileKey } from '../assets/decor.func';
import { ObjectPool } from '../core/object-pool';
import { hashUnit } from '@core/graphics/seeded-random.func';
import { FloodJoints } from './flood-joints';
import { RenderContext } from '../core/render-context';

interface FloodEntry {
  sprite: Sprite;
  /** Frames this pool runs ahead of the others, so a field does not ripple in step. Not used while it is `joined`. */
  offset: number;
  /** Its water runs on into a neighbour's. */
  joined: boolean;
  /** Where the water is heading; `null` = draining away. */
  target: FloodLevel | null;
  /** Texture set on show: the larger pool while the water moves between two levels. */
  shown: FloodLevel;
  textureKey: string;
  /** Side of the pool over the tile's, and its opacity (0..1), right now. */
  side: number;
  opacity: number;
}

const OFFSET_SALT = 61;
/** A plot's level decides about joints up to this many plots away. */
const JOINT_RANGE = 1;

/**
 * Rippling water standing on the plots of living `visual.flooded` crops (rice): spreads on planting, recedes to a puddle
 * once the crop can be harvested, and drains when it withers or goes. While the field is flooded (a storm), all soil is
 * under water. The water of plots side by side runs together (`FloodJoints`).
 */
export class FloodRenderer {
  private readonly _entries = new Map<string, FloodEntry>();
  private readonly _pool: ObjectPool<Sprite>;
  private readonly _joints: FloodJoints;
  private _step = 0;
  private _flooded = false;

  constructor(
    private readonly _layer: Container,
    private readonly _ctx: RenderContext,
  ) {
    this._pool = new ObjectPool(
      () => {
        const sprite = new Sprite();
        sprite.anchor.set(0.5);
        return sprite;
      },
      (sprite) => {
        sprite.removeFromParent();
        sprite.alpha = 1;
        sprite.scale.set(1);
      },
      (sprite) => sprite.destroy(),
    );
    this._joints = new FloodJoints(_layer, _ctx, (x, y) => this._levelOf(x, y));
  }

  public get activePools(): number {
    return this._entries.size;
  }

  /** Pieces of water over the banks between joined plots. */
  public get activeJoints(): number {
    return this._joints.active;
  }

  /** Puts all soil under water, or lets it drain again. */
  public setFlooded(flooded: boolean): void {
    if (flooded === this._flooded) return;
    this._flooded = flooded;
    this.syncAll();
  }

  public reconcile(x: number, y: number): void {
    if (this._reconcilePool(x, y)) this._join(x - JOINT_RANGE, y - JOINT_RANGE, x + JOINT_RANGE, y + JOINT_RANGE);
  }

  public syncAll(): void {
    const { state } = this._ctx;
    let changed = false;
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) changed = this._reconcilePool(x, y) || changed;
    }
    if (changed) this._join(0, 0, state.width - 1, state.height - 1);
  }

  /** Returns whether the plot's water is heading for another level. */
  private _reconcilePool(x: number, y: number): boolean {
    const key = tileKey(x, y);
    const level = this._levelOf(x, y);
    const entry = this._entries.get(key) ?? (level && this._appear(key, x, y, level));
    if (!entry || entry.target === level) return false;
    this._flow(key, entry, level);
    return true;
  }

  private _join(x0: number, y0: number, x1: number, y1: number): void {
    this._joints.reconcile(x0, y0, x1, y1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const entry = this._entries.get(tileKey(x, y));
        if (entry) entry.joined = this._joints.joins(x, y);
      }
    }
  }

  /** Moves the ripples; they stand still while animations are off. */
  public update(timeMs: number): void {
    const { config, tweens } = this._ctx;
    const step = tweens.enabled ? Math.floor(timeMs / config.flood.frameMs) : 0;
    if (step === this._step) return;
    this._step = step;
    this._entries.forEach((entry) => this._show(entry));
    this._joints.update(step);
  }

  public clear(): void {
    this._joints.clear();
    this._entries.forEach((entry, key) => {
      this._ctx.tweens.cancel(`flood:${key}`);
      this._pool.release(entry.sprite);
    });
    this._entries.clear();
  }

  public destroy(): void {
    this.clear();
    this._pool.destroy();
    this._joints.destroy();
  }

  private _levelOf(x: number, y: number): FloodLevel | null {
    const { state } = this._ctx;
    const plot = state.getPlot(x, y);
    if (this._flooded && hasSoil(plot)) return 'storm';
    const crop = plot?.crop;
    const definition = crop && state.getCropDefinition(crop.cropId);
    if (!crop || crop.withered || !definition?.visual?.flooded) return null;
    return isMature(crop, definition) ? 'ripe' : 'growing';
  }

  private _appear(key: string, x: number, y: number, level: FloodLevel): FloodEntry {
    const { config, projection } = this._ctx;
    const sprite = this._pool.acquire();
    const center = projection.toScreen((x + 0.5) * config.tileSize, (y + 0.5) * config.tileSize);
    sprite.position.set(center.x, center.y);
    this._layer.addChild(sprite);
    const offset = Math.floor(hashUnit(OFFSET_SALT, x, y) * config.flood.frames);
    const entry: FloodEntry = { sprite, offset, joined: false, target: null, shown: level, textureKey: '', side: this._side(level) * config.flood.startScale, opacity: 0 };
    this._entries.set(key, entry);
    return entry;
  }

  /** Moves the water from wherever it is now to `target`. */
  private _flow(key: string, entry: FloodEntry, target: FloodLevel | null): void {
    const { config, tweens } = this._ctx;
    const from = { side: entry.side, opacity: entry.opacity };
    const to = target ? { side: this._side(target), opacity: 1 } : { side: from.side * config.flood.startScale, opacity: 0 };
    tweens.cancel(`flood:${key}`);
    entry.target = target;
    if (target && to.side >= from.side) entry.shown = target;
    const step = (v: number) => {
      entry.side = from.side + (to.side - from.side) * v;
      entry.opacity = from.opacity + (to.opacity - from.opacity) * v;
      this._show(entry);
    };
    const storm = target === 'storm' || entry.shown === 'storm';
    tweens.start(`flood:${key}`, storm ? config.flood.stormFillMs : config.flood.fillMs, step, Easings.easeOutQuad, () => {
      if (target) {
        entry.shown = target;
        this._show(entry);
        return;
      }
      this._pool.release(entry.sprite);
      this._entries.delete(key);
    });
  }

  private _side(level: FloodLevel): number {
    return Math.sqrt(this._ctx.config.flood.cover[level]);
  }

  private _show(entry: FloodEntry): void {
    const { frames, alpha } = this._ctx.config.flood;
    entry.sprite.alpha = alpha * entry.opacity;
    entry.sprite.scale.set(entry.side / this._side(entry.shown));
    const key = floodTextureKey(entry.shown, (this._step + (entry.joined ? 0 : entry.offset)) % frames);
    if (key === entry.textureKey) return;
    entry.textureKey = key;
    entry.sprite.texture = this._ctx.textures.get(key);
  }
}
