import { Season } from '@farming/index';
import { Container, Sprite } from 'pixi.js';
import { Easings } from '../core/tween-manager';
import { Gust, swayAngles } from '../core/wind';
import { lerpColor } from '@core/graphics/color.func';
import { cropTextureKey, isMature } from '../assets/crop-texture-key.func';
import { tileKey } from '../assets/decor.func';
import { ObjectPool } from '../core/object-pool';
import { hashUnit } from '@core/graphics/seeded-random.func';
import { isTreeDefinition } from '../assets/tree-state.func';
import { CropHint, TreeRenderer } from '../trees/tree-renderer';
import { TreeView } from '../trees/tree-view';
import { RenderContext } from '../core/render-context';

export type { CropHint } from '../trees/tree-renderer';

interface CropEntry {
  sprite: Sprite;
  textureKey: string;
  stageIndex: number;
  withered: boolean;
  mature: boolean;
  phase: number;
  warning: Sprite | null;
}

const NO_TINT = 0xffffff;
const FULL_TURN = Math.PI * 2;
const WARNING_RISE = 0.9;
const WARNING_SEED_SALT = 9;

/**
 * Crop sprites, pooled and keyed by tile. Texture choice comes only from `spriteKey` / the withered rule.
 * Crops whose definition carries a tree `visual` are handed to `TreeRenderer`.
 */
export class CropRenderer {
  private readonly _trees: TreeRenderer;
  private readonly _entries = new Map<string, CropEntry>();
  private readonly _pool: ObjectPool<Sprite>;
  /** Sprites animating out, with the tween key that owns them. */
  private readonly _leaving = new Map<Sprite, string>();
  private readonly _warnedCrops = new Set<string>();
  private _leaveId = 0;
  private _leaning = false;

  constructor(
    private readonly _layer: Container,
    private readonly _ctx: RenderContext,
  ) {
    this._layer.sortableChildren = true;
    this._trees = new TreeRenderer(_layer, _ctx);
    const { cropSpriteAnchor } = _ctx.config;
    this._pool = new ObjectPool(
      () => {
        const sprite = new Sprite();
        sprite.anchor.set(cropSpriteAnchor.x, cropSpriteAnchor.y);
        return sprite;
      },
      (sprite) => {
        sprite.removeChildren().forEach((child) => child.destroy());
        sprite.removeFromParent();
        sprite.alpha = 1;
        sprite.tint = NO_TINT;
        sprite.scale.set(1);
        sprite.rotation = 0;
      },
      (sprite) => sprite.destroy(),
    );
  }

  /** Sprites and tree views currently on screen (planted or still animating out). */
  public get activeSprites(): number {
    return this._entries.size + this._leaving.size + this._trees.activeViews;
  }

  public get pool(): ObjectPool<Sprite> {
    return this._pool;
  }

  public get trees(): TreeRenderer {
    return this._trees;
  }

  /** The tree drawn on tile `(x, y)`, if a tree grows there. */
  public treeViewAt(x: number, y: number): TreeView | undefined {
    return this._trees.viewAt(x, y);
  }

  /** The light changed: redraws every tree shadow. */
  public refreshTreeShadows(): void {
    this._trees.refreshShadows();
  }

  public reconcile(x: number, y: number, hint?: CropHint): void {
    const { state, tweens, config, textures } = this._ctx;
    const key = tileKey(x, y);
    const plot = state.getPlot(x, y);
    const crop = plot?.crop ?? null;
    let entry = this._entries.get(key);

    if (!crop) {
      this._trees.remove(x, y, hint);
      if (entry) this._leave(key, entry, hint === 'harvest' ? 'harvest' : 'clear');
      return;
    }
    const definition = state.getCropDefinition(crop.cropId);
    if (definition && isTreeDefinition(definition)) {
      if (entry) this._leave(key, entry, 'clear', true);
      this._trees.upsert(x, y, crop, definition, hint);
      return;
    }
    this._trees.remove(x, y, hint, true);
    if (!definition) {
      if (entry) this._leave(key, entry, 'clear', true);
      if (!this._warnedCrops.has(crop.cropId)) {
        this._warnedCrops.add(crop.cropId);
        console.warn(`[render] no crop definition for "${crop.cropId}" at ${key}; nothing rendered`);
      }
      return;
    }

    const textureKey = cropTextureKey(crop, definition);
    const tweenKey = `crop:${key}`;
    const created = !entry;
    if (!entry) {
      const sprite = this._pool.acquire();
      const stand = this._ctx.projection.standPoint(x, y);
      sprite.position.set(stand.x, stand.y);
      sprite.zIndex = this._ctx.projection.depth(x, y);
      this._layer.addChild(sprite);
      entry = {
        sprite,
        textureKey,
        stageIndex: crop.stageIndex,
        withered: false,
        mature: false,
        phase: hashUnit(config.worldSeed, x, y, WARNING_SEED_SALT) * FULL_TURN,
        warning: null,
      };
      entry.sprite.texture = textures.get(textureKey);
      this._entries.set(key, entry);
    }
    const sprite = entry.sprite;

    if (created && hint === 'plant') {
      tweens.start(tweenKey, config.animation.plantPopMs, (v) => sprite.scale.set(v), Easings.easeOutBack);
    } else if (!created && (entry.stageIndex !== crop.stageIndex || hint === 'stage')) {
      const peak = config.animation.stagePulseScale;
      tweens.start(tweenKey, config.animation.stagePulseMs, (v) => sprite.scale.set(1 + (peak - 1) * Math.sin(Math.PI * v)));
    }

    if (entry.textureKey !== textureKey || created) {
      sprite.texture = textures.get(textureKey);
      entry.textureKey = textureKey;
    }
    entry.stageIndex = crop.stageIndex;

    if (crop.withered !== entry.withered) {
      entry.withered = crop.withered;
      const target = crop.withered ? config.witheredTint : NO_TINT;
      const from = crop.withered ? NO_TINT : config.witheredTint;
      const animate = !created && crop.withered;
      tweens.start(`tint:${key}`, animate ? config.animation.witherFadeMs : 0, (v) => (sprite.tint = lerpColor(from, target, v)));
    }

    entry.mature = isMature(crop, definition);
    if (!entry.mature && !tweens.isActive(tweenKey) && !created) sprite.scale.set(1);
    this._updateWarning(entry, crop.consecutiveDryDays >= definition.maxWitherDays - 1 && !crop.withered);
  }

  /** One shared ticker callback drives the mature bob (skipped while a tween owns the sprite's scale) and, in a strong wind, the sway. */
  public updateIdle(timeMs: number, gust?: Gust): void {
    const { tweens, config } = this._ctx;
    this._trees.updateIdle(timeMs, gust);
    this._blow(timeMs, tweens.enabled ? gust : undefined);
    if (!tweens.enabled) return;
    this._entries.forEach((entry, key) => {
      if (!entry.mature || tweens.isActive(`crop:${key}`)) return;
      const angle = (timeMs / config.matureBobMs) * FULL_TURN + entry.phase;
      entry.sprite.scale.set(1 + config.matureBobAmplitude * Math.sin(angle));
    });
  }

  public syncAll(): void {
    const { state } = this._ctx;
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) this.reconcile(x, y);
    }
  }

  /** Season for the optional seasonal tree visuals. */
  public setSeason(season: Season): void {
    this._trees.setSeason(season);
  }

  public clear(): void {
    this._trees.clear();
    [...this._entries].forEach(([key, entry]) => this._leave(key, entry, 'clear', true));
    [...this._leaving].forEach(([sprite, tweenKey]) => {
      this._ctx.tweens.cancel(tweenKey);
      this._leaving.delete(sprite);
      this._pool.release(sprite);
    });
  }

  public destroy(): void {
    this.clear();
    this._pool.destroy();
    this._trees.destroy();
  }

  /** Living crops bend around their foot; once the wind is gone they stand straight again. */
  private _blow(timeMs: number, gust: Gust | undefined): void {
    if (!gust && !this._leaning) return;
    this._leaning = gust !== undefined;
    this._entries.forEach((entry) => {
      const { sway, lean } = swayAngles(timeMs, entry.phase, 0, this._ctx.config, gust);
      entry.sprite.rotation = entry.withered ? 0 : sway + lean;
    });
  }

  private _updateWarning(entry: CropEntry, show: boolean): void {
    if (!this._ctx.config.showDryWarning) return;
    if (show && !entry.warning) {
      const icon = new Sprite(this._ctx.textures.get('ui_dry_warning'));
      icon.anchor.set(0.5, 1);
      icon.position.set(0, -this._ctx.config.tileSize * WARNING_RISE);
      entry.sprite.addChild(icon);
      entry.warning = icon;
    } else if (!show && entry.warning) {
      entry.warning.destroy();
      entry.warning = null;
    }
  }

  /**
   * Detaches the sprite from its tile right away (so a replant in the same frame gets a fresh sprite, never a
   * duplicate or orphan), then animates it out and returns it to the pool.
   */
  private _leave(key: string, entry: CropEntry, mode: 'harvest' | 'clear', instant = false): void {
    const { tweens, config } = this._ctx;
    this._entries.delete(key);
    tweens.cancel(`crop:${key}`);
    tweens.cancel(`tint:${key}`);
    const sprite = entry.sprite;
    const tweenKey = `crop-out:${this._leaveId++}`;
    this._leaving.set(sprite, tweenKey);
    const finish = () => {
      if (this._leaving.delete(sprite)) this._pool.release(sprite);
    };
    if (instant) {
      finish();
      return;
    }

    const startY = sprite.y;
    const rise = mode === 'harvest' ? config.animation.harvestRisePx : 0;
    const duration = mode === 'harvest' ? config.animation.harvestPopMs : config.animation.clearFadeMs;
    tweens.start(
      tweenKey,
      duration,
      (v) => {
        sprite.alpha = 1 - v;
        sprite.y = startY - rise * v;
      },
      Easings.linear,
      finish,
    );
  }
}
