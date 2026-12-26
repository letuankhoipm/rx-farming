import { CropInstance, Season, TreeStageState, TreeVisualState } from '@farming/index';
import { Container } from 'pixi.js';
import { Easings } from '../core/tween-manager';
import { Gust, swayAngles } from '../core/wind';
import { RenderContext } from '../core/render-context';
import { lerpColor } from '@core/graphics/color.func';
import { tileKey } from '../assets/decor.func';
import { ObjectPool } from '../core/object-pool';
import { hashUnit } from '@core/graphics/seeded-random.func';
import { resolveTreeState, textureStateOf, TreeCropDefinition } from '../assets/tree-state.func';
import { FruitSprite } from './fruit-sprite';
import { FruitExit, TreeView } from './tree-view';

/** Why a plot is being redrawn: the crop renderer passes it on so a tree can animate the change. */
export type CropHint = 'plant' | 'stage' | 'wither' | 'harvest' | 'clear';

interface TreeEntry {
  view: TreeView;
  state: TreeVisualState;
  key: string;
  /** Sway phase offset so neighbouring trees don't move in lock-step. */
  phase: number;
  /** Fruit the crop set when it ripened (`CropInstance.fruitCount`); undefined shows `fruit.maxVisible`. */
  fruits?: number;
  /** Growth stage the plant is at, which a withered climber keeps showing. */
  stage?: TreeStageState;
}

const NO_TINT = 0xffffff;
const FULL_TURN = Math.PI * 2;
const SWAY_SALT = 31;

/**
 * Tree views, pooled and keyed by tile. Mirrors `CropRenderer`: state is read from the crop and definition through
 * the pure resolver, the final look is applied first, and animations are cosmetic layers on top that any later
 * event completes before it starts.
 * TODO(spec): per-apple idle sway (`FruitSprite.idleSway`) is not driven yet; only the crown sways.
 */
export class TreeRenderer {
  private readonly _entries = new Map<string, TreeEntry>();
  /** Views animating out, with the tween key that owns them. */
  private readonly _leaving = new Map<TreeView, string>();
  private readonly _fruitPool: ObjectPool<FruitSprite>;
  private readonly _pool: ObjectPool<TreeView>;
  private _season: Season | undefined;
  private _leaveId = 0;
  private _swayStopped = false;
  /** Which of the groups of trees that take turns swaying moves in this frame. */
  private _swayTurn = 0;

  constructor(
    private readonly _layer: Container,
    private readonly _ctx: RenderContext,
  ) {
    this._layer.sortableChildren = true;
    this._fruitPool = new ObjectPool(
      () => new FruitSprite(_ctx.tweens, _ctx.textures, _ctx.config),
      (fruit) => fruit.resetState(),
      (fruit) => fruit.destroy(),
    );
    this._pool = new ObjectPool(
      () => new TreeView(_ctx, this._fruitPool),
      (view) => view.reset(),
      (view) => view.destroy({ children: true }),
    );
  }

  /** Views on screen (planted or still animating out). */
  public get activeViews(): number {
    return this._entries.size + this._leaving.size;
  }

  public get pool(): ObjectPool<TreeView> {
    return this._pool;
  }

  public get fruitPool(): ObjectPool<FruitSprite> {
    return this._fruitPool;
  }

  public viewAt(x: number, y: number): TreeView | undefined {
    return this._entries.get(tileKey(x, y))?.view;
  }

  public upsert(x: number, y: number, crop: Readonly<CropInstance>, definition: Readonly<TreeCropDefinition>, hint?: CropHint): void {
    const { projection } = this._ctx;
    const key = tileKey(x, y);
    const state = resolveTreeState(crop, definition);
    const stage = definition.visual.stageStates[crop.stageIndex];
    const season = this._activeSeason();
    let entry = this._entries.get(key);

    if (!entry) {
      const view = this._pool.acquire();
      view.bind(definition.visual, x, y, crop.plantedOnDay);
      view.colorIndex = crop.colorIndex ?? 0;
      const stand = projection.standPoint(x, y);
      view.position.set(stand.x, stand.y);
      view.zIndex = projection.depth(x, y);
      this._layer.addChild(view);
      view.setState(state, season, crop.fruitCount, stage);
      entry = { view, state, key, phase: hashUnit(this._ctx.config.worldSeed, x, y, SWAY_SALT) * FULL_TURN, fruits: crop.fruitCount, stage };
      this._entries.set(key, entry);
      if (hint === 'plant') this._plantPop(entry);
      return;
    }

    this._settle(entry);
    entry.view.colorIndex = crop.colorIndex ?? 0;
    const previous = entry.state;
    entry.state = state;
    entry.fruits = crop.fruitCount;
    entry.stage = stage;
    const view = entry.view;

    if (hint === undefined) {
      view.setState(state, season, entry.fruits, stage);
    } else if (state === previous) {
      return;
    } else if (state === 'withered') {
      this._wither(entry, season);
    } else if (previous === 'fruiting') {
      view.detachFruits(this._harvestExit(), this._ctx.config.tree.appleStaggerMs);
      view.setState(state, season, entry.fruits);
    } else {
      view.setState(state, season, entry.fruits);
      if (textureStateOf(previous) !== textureStateOf(state)) this._pulse(entry);
      if (state === 'fruiting') view.popInFruits(this._ctx.config.tree.appleStaggerMs);
    }
  }

  /** Removes the tree on a tile: picked apples (on harvest) then a fade, or instantly. Safe when nothing is there. */
  public remove(x: number, y: number, hint?: CropHint, instant = false): void {
    const key = tileKey(x, y);
    const entry = this._entries.get(key);
    if (!entry) return;
    this._entries.delete(key);
    this._settle(entry);
    const view = entry.view;
    const { tweens, config } = this._ctx;

    const tweenKey = `tree-out:${this._leaveId++}`;
    this._leaving.set(view, tweenKey);
    const finish = () => {
      if (this._leaving.delete(view)) this._pool.release(view);
    };
    if (instant) {
      finish();
      return;
    }

    let delay = 0;
    if (hint === 'harvest' && view.fruitCount > 0) {
      const { appleStaggerMs, applePickMs, appleFallMs } = config.tree;
      delay = (view.fruitCount - 1) * appleStaggerMs + (config.tree.enableAppleFall ? appleFallMs : applePickMs);
      view.detachFruits(this._harvestExit(), appleStaggerMs);
    }
    tweens.start(tweenKey, config.animation.clearFadeMs, (v) => (view.alpha = 1 - v), Easings.linear, finish, delay);
  }

  /**
   * Crown sway for every living tree past its first (sapling) state, and for every living tree in a strong wind, which also bends the trunk unless it is tied to a support. One shared
   * call per frame, off when animations are off. Above `maxSwayedTreesPerFrame` the trees take turns over a few frames;
   * the pose depends on the time alone, so they keep their pace.
   */
  public updateIdle(timeMs: number, gust?: Gust): void {
    const { tweens, config } = this._ctx;
    // TODO(spec): also restrict sway to trees inside the camera viewport (RXF-004 Q2).
    if (!tweens.enabled) {
      this._stopSway();
      return;
    }
    this._swayStopped = false;
    const turns = Math.max(1, Math.ceil(this._entries.size / config.tree.maxSwayedTreesPerFrame));
    this._swayTurn = (this._swayTurn + 1) % turns;
    let index = 0;
    this._entries.forEach(({ state, view, phase }) => {
      if (index++ % turns !== this._swayTurn) return;
      if (state === 'withered') {
        view.setSway(0);
        return;
      }
      const { sway, lean } = swayAngles(timeMs, phase, state === 'sapling' ? 0 : 1, config, gust);
      if (gust && view.support.visible) {
        view.setSway((sway + lean) * (1 + (gust.wind.supportedShare - 1) * gust.strength));
        return;
      }
      view.setSway(sway + lean, lean * (gust?.wind.trunkShare ?? 0));
    });
  }

  /** Season for the optional seasonal look; cross-fades the canopy tint of mature trees. No-op when the flag is off. */
  public setSeason(season: Season): void {
    const changed = season !== this._season;
    this._season = season;
    const { tweens, config } = this._ctx;
    if (!config.tree.enableSeasonalVisuals || !changed) return;
    this._entries.forEach((entry, key) => {
      if (entry.state !== 'mature' && entry.state !== 'fruiting') return;
      this._settle(entry);
      const view = entry.view;
      const from = view.canopy.tint;
      view.setState(entry.state, season, entry.fruits);
      const to = view.canopy.tint;
      if (from !== to) tweens.start(`tree-season:${key}`, config.tree.seasonTintMs, (v) => view.setFoliageTint(lerpColor(from, to, v)));
    });
  }

  /** The light changed: redraws every shadow. */
  public refreshShadows(): void {
    this._entries.forEach(({ view }) => view.refreshShadow());
  }

  public clear(): void {
    [...this._entries.values()].forEach((entry) => {
      this._cancelTweens(entry.key);
      this._entries.delete(entry.key);
      this._pool.release(entry.view);
    });
    [...this._leaving].forEach(([view, tweenKey]) => {
      this._ctx.tweens.cancel(tweenKey);
      this._leaving.delete(view);
      this._pool.release(view);
    });
  }

  public destroy(): void {
    this.clear();
    this._pool.destroy();
    this._fruitPool.destroy();
  }

  private _activeSeason(): Season | undefined {
    return this._ctx.config.tree.enableSeasonalVisuals ? this._season : undefined;
  }

  private _harvestExit(): FruitExit {
    return this._ctx.config.tree.enableAppleFall ? 'fall' : 'pick';
  }

  private _settle(entry: TreeEntry): void {
    const { tweens } = this._ctx;
    ['tree', 'tree-tint', 'tree-season'].forEach((prefix) => tweens.complete(`${prefix}:${entry.key}`));
    entry.view.settle();
  }

  private _cancelTweens(key: string): void {
    ['tree', 'tree-tint', 'tree-season'].forEach((prefix) => this._ctx.tweens.cancel(`${prefix}:${key}`));
  }

  private _plantPop(entry: TreeEntry): void {
    const view = entry.view;
    this._ctx.tweens.start(`tree:${entry.key}`, this._ctx.config.animation.plantPopMs, (v) => view.scale.set(v), Easings.easeOutBack);
  }

  /** Stage change: scale pulse while the new look fades in. */
  private _pulse(entry: TreeEntry): void {
    const { config, tweens } = this._ctx;
    const view = entry.view;
    const peak = config.tree.stagePulseScale;
    const fadeFrom = config.tree.stageFadeFrom;
    tweens.start(`tree:${entry.key}`, config.tree.treeStagePulseMs, (v) =>
      view.setPulse(v >= 1 ? 1 : 1 + (peak - 1) * Math.sin(Math.PI * v), fadeFrom + (1 - fadeFrom) * v),
    );
  }

  /** Apples drop, the foliage tints toward dry brown, then the bare withered look replaces it. */
  private _wither(entry: TreeEntry, season: Season | undefined): void {
    const { config, tweens } = this._ctx;
    const view = entry.view;
    view.detachFruits('fall', config.tree.appleStaggerMs);
    const from = view.canopy.tint;
    const target = config.witheredTint;
    tweens.start(
      `tree-tint:${entry.key}`,
      config.animation.witherFadeMs,
      (v) => {
        view.setFoliageTint(lerpColor(from, target, v));
        view.trunk.tint = lerpColor(NO_TINT, target, v);
      },
      Easings.linear,
      () => view.setState('withered', season, undefined, entry.stage),
    );
  }

  private _stopSway(): void {
    if (this._swayStopped) return;
    this._swayStopped = true;
    this._entries.forEach((entry) => entry.view.setSway(0));
  }
}
