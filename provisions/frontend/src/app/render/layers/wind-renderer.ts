import { Container, Sprite } from 'pixi.js';
import { WindConfig } from '../config/render.config';
import { Gust } from '../core/wind';
import { createSeededRandom } from '@core/graphics/seeded-random.func';
import { WIND_STREAK_KEY, windLeafKey } from '../assets/weather.func';
import { RenderContext } from '../core/render-context';

const DENSITY_AREA_PX = 10_000;
const WIND_SALT = 17;
/** Room past the edges of the view, so nothing pops in or out in sight. */
const MARGIN_PX = 80;
const LEAF_FLUTTER_PX = 26;
const LEAF_FLUTTER_MS = 900;
const LEAF_SINK = 0.18;
const FULL_TURN = Math.PI * 2;

interface Flyer {
  sprite: Sprite;
  leaf: boolean;
  y: number;
  /** Px flown since it entered the view, upwind edge first. */
  flown: number;
  speed: number;
  phase: number;
}

interface Size {
  width: number;
  height: number;
}

/** Wind streaks and torn leaves crossing the view, in screen space. Nothing shows while animations are off. */
export class WindRenderer {
  private readonly _streaks: Flyer[] = [];
  private readonly _leaves: Flyer[] = [];
  private readonly _rand: () => number;
  private _timeMs = 0;

  constructor(
    private readonly _layer: Container,
    private readonly _ctx: RenderContext,
  ) {
    this._rand = createSeededRandom(_ctx.config.worldSeed + WIND_SALT);
  }

  public get flyerCount(): number {
    return this._streaks.length + this._leaves.length;
  }

  public update(deltaMs: number, view: Size, gust?: Gust): void {
    if (!gust || !this._ctx.tweens.enabled) {
      this._clear();
      return;
    }
    this._timeMs += deltaMs;
    const { wind, strength } = gust;
    const area = (view.width * view.height) / DENSITY_AREA_PX;
    this._fill(this._streaks, false, Math.round(area * wind.streakDensity), view, wind);
    this._fill(this._leaves, true, Math.round(area * wind.leafDensity), view, wind);
    [...this._streaks, ...this._leaves].forEach((flyer) => this._move(flyer, deltaMs, view, wind, strength));
  }

  public destroy(): void {
    this._clear();
  }

  private _fill(flyers: Flyer[], leaf: boolean, wanted: number, view: Size, wind: WindConfig): void {
    while (flyers.length > wanted) flyers.pop()!.sprite.destroy();
    while (flyers.length < wanted) {
      const sprite = new Sprite(this._ctx.textures.get(leaf ? windLeafKey(flyers.length) : WIND_STREAK_KEY));
      sprite.anchor.set(0.5);
      this._layer.addChild(sprite);
      const flyer: Flyer = { sprite, leaf, y: 0, flown: 0, speed: 0, phase: 0 };
      this._restart(flyer, view, wind);
      // Start anywhere on the way, so the first ones do not arrive in one front.
      flyer.flown = this._rand() * (view.width + MARGIN_PX * 2);
      flyers.push(flyer);
    }
  }

  private _restart(flyer: Flyer, view: Size, wind: WindConfig): void {
    // Leaves sink on their way, so they may enter above the view.
    flyer.y = (this._rand() * 1.1 - (flyer.leaf ? 0.2 : 0.05)) * view.height;
    flyer.flown = 0;
    flyer.speed = (flyer.leaf ? wind.leafSpeed : wind.streakSpeed) * (0.75 + this._rand() * 0.5);
    flyer.phase = this._rand() * FULL_TURN;
  }

  private _move(flyer: Flyer, deltaMs: number, view: Size, wind: WindConfig, strength: number): void {
    const way = view.width + MARGIN_PX * 2;
    flyer.flown += (flyer.speed * deltaMs) / 1000;
    if (flyer.flown > way) this._restart(flyer, view, wind);

    const { sprite, flown, phase } = flyer;
    const x = wind.leanDegrees < 0 ? view.width + MARGIN_PX - flown : flown - MARGIN_PX;
    if (!flyer.leaf) {
      sprite.scale.x = wind.leanDegrees < 0 ? 1 : -1;
      sprite.alpha = wind.streakAlpha * strength * Math.sin((Math.PI * flown) / way);
      sprite.position.set(Math.round(x), Math.round(flyer.y));
      return;
    }
    const flutter = (this._timeMs / LEAF_FLUTTER_MS) * FULL_TURN + phase;
    sprite.alpha = strength;
    sprite.rotation = flutter;
    sprite.position.set(Math.round(x), Math.round(flyer.y + flown * LEAF_SINK + Math.sin(flutter) * LEAF_FLUTTER_PX));
  }

  private _clear(): void {
    [this._streaks, this._leaves].forEach((flyers) => flyers.splice(0).forEach(({ sprite }) => sprite.destroy()));
  }
}
