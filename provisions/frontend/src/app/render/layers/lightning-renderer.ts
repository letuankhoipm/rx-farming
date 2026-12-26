import { Weather } from '@farming/index';
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { LightningConfig } from '../config/render.config';
import { FarmViewEvents } from '../core/farm-state';
import { createSeededRandom } from '@core/graphics/seeded-random.func';
import { boltRuns, flashLevel } from '../assets/weather.func';
import { RenderContext } from '../core/render-context';

const LIGHTNING_SALT = 43;
/** Screen px of one bolt pixel: coarse, so it reads as pixel art at any zoom. */
const CELL_PX = 4;
const BOLT_COLOR = 0xffffff;
const HALO_COLOR = 0x9fb8ff;
const HALO_ALPHA = 0.35;
const MIN_POWER = 0.4;

/**
 * Lightning over the whole view: now and then a bolt and a flash, each announced through `onStrike` so audio can play the
 * thunder. With animations off (reduced motion) nothing flashes, but strikes are still announced.
 */
export class LightningRenderer {
  private readonly _flash: Sprite;
  private readonly _bolt = new Graphics();
  private readonly _rand: () => number;
  private _look: LightningConfig | undefined;
  private _msToStrike = 0;
  /** Time since the last strike; `null` = nothing on screen. */
  private _age: number | null = null;
  private _power = 0;

  constructor(
    private readonly _layer: Container,
    private readonly _ctx: RenderContext,
    private readonly _onStrike: (strike: FarmViewEvents['lightning']) => void,
  ) {
    this._rand = createSeededRandom(_ctx.config.worldSeed + LIGHTNING_SALT);
    this._flash = new Sprite(Texture.WHITE);
    this._layer.addChild(this._flash, this._bolt);
    this._layer.visible = false;
  }

  public setWeather(weather: Weather): void {
    const look = this._ctx.config.weather.lightning[weather];
    if (look === this._look) return;
    this._look = look;
    if (look) this._msToStrike = this._between(look.gapMs);
  }

  public update(deltaMs: number, view: { width: number; height: number }): void {
    if (this._look) {
      this._msToStrike -= deltaMs;
      if (this._msToStrike <= 0) this._strike(this._look, view);
    }
    if (this._age === null) return;
    const look = this._look;
    this._age += deltaMs;
    const level = look && this._ctx.tweens.enabled ? flashLevel(this._age / look.flashMs) : 0;
    this._layer.visible = level > 0;
    if (!look || level === 0) {
      this._age = null;
      return;
    }
    this._flash.tint = look.flashColor;
    this._flash.alpha = look.flashAlpha * this._power * level;
    this._flash.width = view.width;
    this._flash.height = view.height;
    this._bolt.alpha = Math.min(1, level * 1.5);
  }

  public destroy(): void {
    this._flash.destroy();
    this._bolt.destroy();
  }

  private _strike(look: LightningConfig, view: { width: number; height: number }): void {
    this._msToStrike = this._between(look.gapMs);
    this._power = MIN_POWER + this._rand() * (1 - MIN_POWER);
    const distance = (1 - this._power) / (1 - MIN_POWER);
    const { min, max } = look.thunderDelayMs;
    if (this._ctx.tweens.enabled) {
      this._age = 0;
      this._drawBolt(view);
    }
    this._onStrike({ power: this._power, thunderDelayMs: Math.round(min + (max - min) * distance) });
  }

  /** A nearer (stronger) strike reaches further down the view. */
  private _drawBolt(view: { width: number; height: number }): void {
    const runs = boltRuns(Math.round((view.height * (0.25 + this._power * 0.45)) / CELL_PX), this._rand);
    const bolt = this._bolt.clear();
    runs.forEach(({ x, y, width }) => bolt.rect((x - 1) * CELL_PX, y * CELL_PX, (width + 2) * CELL_PX, CELL_PX));
    bolt.fill({ color: HALO_COLOR, alpha: HALO_ALPHA });
    runs.forEach(({ x, y, width }) => bolt.rect(x * CELL_PX, y * CELL_PX, width * CELL_PX, CELL_PX));
    bolt.fill(BOLT_COLOR);
    bolt.position.set(Math.round(view.width * (0.1 + this._rand() * 0.8)), 0);
  }

  private _between({ min, max }: { min: number; max: number }): number {
    return min + this._rand() * (max - min);
  }
}
