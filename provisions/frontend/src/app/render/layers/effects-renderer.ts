import { Container, Sprite } from 'pixi.js';
import { Easings } from '../core/tween-manager';
import { ObjectPool } from '../core/object-pool';
import { createSeededRandom, hash } from '@core/graphics/seeded-random.func';
import { isTreeDefinition } from '../assets/tree-state.func';
import { RenderContext } from '../core/render-context';

const SPARKLE_VARIANTS = 3;
const SPARKLE_TRAVEL_PX = 12;
const SPARKLE_SPREAD_PX = 6;
/** How high above the ground the drops start: over the crown of a tree, or just over a field crop. */
const DROP_HEIGHT_TREE_PX = 130;
const DROP_HEIGHT_CROP_PX = 60;
const DROP_SPREAD_PX = 44;
const DROP_FADE_FROM = 0.85;
const FULL_TURN = Math.PI * 2;

interface ActiveEffect {
  sprite: Sprite;
  tweenKey: string;
}

/** Short-lived cosmetic sprites. Capped at `maxEffectSprites`; the oldest is dropped beyond that. */
export class EffectsRenderer {
  private readonly _active: ActiveEffect[] = [];
  private readonly _pool: ObjectPool<Sprite>;
  private _burst = 0;
  private _id = 0;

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
      },
      (sprite) => sprite.destroy(),
    );
  }

  public get activeCount(): number {
    return this._active.length;
  }

  /** Harvest sparkles around the bottom-centre of tile `(x, y)`. No-op when animations are off. */
  public sparkles(x: number, y: number): void {
    const { config, tweens, textures } = this._ctx;
    if (!tweens.enabled) return;
    const rand = createSeededRandom(hash(config.worldSeed, x, y) + this._burst++);
    const count = config.harvestSparkleMin + Math.floor(rand() * (config.harvestSparkleMax - config.harvestSparkleMin + 1));
    const origin = this._ctx.projection.toScreen((x + 0.5) * config.tileSize, (y + 0.5) * config.tileSize);
    const originX = origin.x;
    const originY = origin.y;

    for (let i = 0; i < count; i++) {
      if (this._active.length >= config.maxEffectSprites) this._drop(this._active[0]);
      const sprite = this._pool.acquire();
      sprite.texture = textures.get(`fx_sparkle_${i % SPARKLE_VARIANTS}`);
      sprite.position.set(originX + (rand() - 0.5) * SPARKLE_SPREAD_PX, originY);
      this._layer.addChild(sprite);

      const angle = rand() * FULL_TURN;
      const dx = Math.cos(angle) * SPARKLE_TRAVEL_PX;
      const dy = Math.sin(angle) * SPARKLE_TRAVEL_PX;
      const startX = sprite.x;
      const startY = sprite.y;
      const effect: ActiveEffect = { sprite, tweenKey: `fx:${this._id++}` };
      this._active.push(effect);
      tweens.start(
        effect.tweenKey,
        config.animation.harvestPopMs,
        (v) => {
          sprite.position.set(startX + dx * v, startY + dy * v);
          sprite.alpha = 1 - v;
        },
        Easings.easeOutQuad,
        () => this._finish(effect),
      );
    }
  }

  /** Water drops falling on the plant of tile `(x, y)`. No-op when animations are off. */
  public waterDrops(x: number, y: number): void {
    const { config, tweens, textures, state } = this._ctx;
    if (!tweens.enabled) return;
    const crop = state.getPlot(x, y)?.crop;
    const definition = crop && state.getCropDefinition(crop.cropId);
    const height = definition && isTreeDefinition(definition) ? DROP_HEIGHT_TREE_PX : DROP_HEIGHT_CROP_PX;
    const rand = createSeededRandom(hash(config.worldSeed, x, y) + this._burst++);
    const origin = this._ctx.projection.toScreen((x + 0.5) * config.tileSize, (y + 0.5) * config.tileSize);
    const originX = origin.x;
    const originY = origin.y;

    for (let i = 0; i < config.waterDropsPerPlot; i++) {
      if (this._active.length >= config.maxEffectSprites) this._drop(this._active[0]);
      const sprite = this._pool.acquire();
      sprite.texture = textures.get('fx_water_drop');
      // One drop per slice of the width, so they never fall in a single column.
      const dropX = originX + ((i + rand()) / config.waterDropsPerPlot - 0.5) * DROP_SPREAD_PX;
      this._layer.addChild(sprite);

      const effect: ActiveEffect = { sprite, tweenKey: `fx:${this._id++}` };
      this._active.push(effect);
      tweens.start(
        effect.tweenKey,
        config.animation.waterDropMs,
        (v) => {
          // `v * v` accelerates like gravity; hidden at 0 because a delayed tween waits there.
          sprite.position.set(dropX, originY - height * (1 - v * v));
          sprite.alpha = v === 0 ? 0 : v < DROP_FADE_FROM ? 1 : (1 - v) / (1 - DROP_FADE_FROM);
        },
        Easings.linear,
        () => this._finish(effect),
        (i + rand() * 0.5) * config.animation.waterDropStaggerMs,
      );
    }
  }

  public clear(): void {
    [...this._active].forEach((effect) => this._drop(effect));
  }

  public destroy(): void {
    this.clear();
    this._pool.destroy();
  }

  private _drop(effect: ActiveEffect): void {
    this._ctx.tweens.cancel(effect.tweenKey);
    this._finish(effect);
  }

  private _finish(effect: ActiveEffect): void {
    const index = this._active.indexOf(effect);
    if (index < 0) return;
    this._active.splice(index, 1);
    this._pool.release(effect.sprite);
  }
}
