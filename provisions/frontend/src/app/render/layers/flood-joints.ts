import { Container, Sprite } from 'pixi.js';
import { FLOOD_JOINTS, FloodJoint, floodJointKey, floodJointRipples, FloodLevel } from '../assets/autotile.func';
import { ObjectPool } from '../core/object-pool';
import { RenderContext } from '../core/render-context';

interface JointEntry {
  joint: FloodJoint;
  sprite: Sprite;
  /** Level of the plots it joins; `null` = on its way out. */
  target: FloodLevel | null;
  shown: FloodLevel;
  textureKey: string;
  /** 0..1, right now. */
  opacity: number;
}

const KINDS = Object.keys(FLOOD_JOINTS) as FloodJoint[];
const NEIGHBOURS: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** Joints lie over the pools. The water of one side covers the shore lines of another where they cross. */
const Z_INDEX: Readonly<Record<FloodJoint, number>> = { east_shore: 1, south_shore: 1, east: 2, south: 2, corner: 2 };

/**
 * Water over the banks between flooded plots. Wherever two plots of the same level lie side by side the bank between them
 * goes under, and so does every corner where all four banks did, so a field is one sheet of water with a bank only around
 * it. Puddles of ripe plants never join.
 */
export class FloodJoints {
  private readonly _entries = new Map<string, JointEntry>();
  private readonly _pool: ObjectPool<Sprite>;
  private _step = 0;

  constructor(
    private readonly _layer: Container,
    private readonly _ctx: RenderContext,
    private readonly _levelOf: (x: number, y: number) => FloodLevel | null,
  ) {
    this._layer.sortableChildren = true;
    this._pool = new ObjectPool(
      () => {
        const sprite = new Sprite();
        sprite.anchor.set(0.5);
        return sprite;
      },
      (sprite) => {
        sprite.removeFromParent();
        sprite.alpha = 1;
      },
      (sprite) => sprite.destroy(),
    );
  }

  public get active(): number {
    return this._entries.size;
  }

  /** Whether the water of a plot runs on into a neighbour's. */
  public joins(x: number, y: number): boolean {
    return NEIGHBOURS.some(([dx, dy]) => this._between(x, y, x + dx, y + dy) !== null);
  }

  /** Brings the joints of the plots in a rectangle in line with the water levels. */
  public reconcile(x0: number, y0: number, x1: number, y1: number): void {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) KINDS.forEach((joint) => this._reconcile(x, y, joint));
    }
  }

  public update(step: number): void {
    this._step = step;
    this._entries.forEach((entry) => this._show(entry));
  }

  public clear(): void {
    this._entries.forEach((entry, key) => {
      this._ctx.tweens.cancel(tweenKey(key));
      this._pool.release(entry.sprite);
    });
    this._entries.clear();
  }

  public destroy(): void {
    this.clear();
    this._pool.destroy();
  }

  private _reconcile(x: number, y: number, joint: FloodJoint): void {
    const key = `${joint}:${x},${y}`;
    const level = this._wanted(x, y, joint);
    const entry = this._entries.get(key) ?? (level && this._appear(key, x, y, joint, level));
    if (entry && entry.target !== level) this._flow(key, entry, level);
  }

  private _wanted(x: number, y: number, joint: FloodJoint): FloodLevel | null {
    if (joint === 'east') return this._between(x, y, x + 1, y);
    if (joint === 'south') return this._between(x, y, x, y + 1);
    // With open water at both ends there is no bank left to end against.
    if (joint === 'east_shore') return this._wanted(x, y - 1, 'corner') && this._wanted(x, y, 'corner') ? null : this._between(x, y, x + 1, y);
    if (joint === 'south_shore') return this._wanted(x - 1, y, 'corner') && this._wanted(x, y, 'corner') ? null : this._between(x, y, x, y + 1);
    const level = this._between(x, y, x + 1, y);
    return level && this._between(x, y, x, y + 1) && this._between(x + 1, y, x + 1, y + 1) && this._between(x, y + 1, x + 1, y + 1) ? level : null;
  }

  /** Level of the water over the bank between two neighbouring plots; `null` when the bank stands. */
  private _between(ax: number, ay: number, bx: number, by: number): FloodLevel | null {
    const level = this._levelOf(ax, ay);
    return level && level !== 'ripe' && this._levelOf(bx, by) === level ? level : null;
  }

  private _appear(key: string, x: number, y: number, joint: FloodJoint, level: FloodLevel): JointEntry {
    const { config, projection } = this._ctx;
    const { u, v } = FLOOD_JOINTS[joint];
    const sprite = this._pool.acquire();
    const centre = projection.toScreen((x + u) * config.tileSize, (y + v) * config.tileSize);
    sprite.position.set(centre.x, centre.y);
    sprite.zIndex = Z_INDEX[joint];
    this._layer.addChild(sprite);
    const entry: JointEntry = { joint, sprite, target: null, shown: level, textureKey: '', opacity: 0 };
    this._entries.set(key, entry);
    return entry;
  }

  /**
   * The bank goes under once the pools beside it are full, and shows again as soon as one of them falls. Between two
   * levels the larger joint, that of the smaller pools, stays until the pools are done.
   */
  private _flow(key: string, entry: JointEntry, target: FloodLevel | null): void {
    const { config, tweens } = this._ctx;
    const { cover } = config.flood;
    const fillMs = target === 'storm' || entry.shown === 'storm' ? config.flood.stormFillMs : config.flood.fillMs;
    const from = entry.opacity;
    const to = target ? 1 : 0;
    tweens.cancel(tweenKey(key));
    entry.target = target;
    if (target && (from === 0 || cover[target] < cover[entry.shown])) entry.shown = target;
    const step = (v: number) => {
      entry.opacity = from + (to - from) * v;
      this._show(entry);
    };
    const done = () => {
      if (target) {
        entry.shown = target;
        this._show(entry);
        return;
      }
      this._pool.release(entry.sprite);
      this._entries.delete(key);
    };
    tweens.start(tweenKey(key), fillMs / 2, step, undefined, done, target ? fillMs : 0);
  }

  private _show(entry: JointEntry): void {
    entry.sprite.alpha = entry.opacity;
    const key = floodJointKey(entry.shown, entry.joint, floodJointRipples(entry.joint) ? this._step % this._ctx.config.flood.frames : 0);
    if (key === entry.textureKey) return;
    entry.textureKey = key;
    entry.sprite.texture = this._ctx.textures.get(key);
  }
}

function tweenKey(key: string): string {
  return `flood-joint:${key}`;
}
