import { SeasonBlend, Weather } from '@farming/index';
import { Container, Sprite } from 'pixi.js';
import { AmbientConfig } from '../config/season-look.config';
import { createSeededRandom } from '@core/graphics/seeded-random.func';
import { ambientKey, ambientVariants, mix } from '../assets/season-look.func';
import { RenderContext } from '../core/render-context';

const DENSITY_AREA_PX = 10_000;
const AMBIENT_SALT = 71;
const FULL_TURN = Math.PI * 2;
/** Part of its life in which a particle fades in, and again in which it fades out. */
const FADE_SHARE = 0.2;

interface Mote {
  sprite: Sprite;
  look: AmbientConfig;
  x: number;
  y: number;
  age: number;
  phase: number;
}

interface Size {
  width: number;
  height: number;
}

/**
 * Petals, glints, leaves or breath in the air, in screen space. In a transition each new particle belongs to one of the
 * two seasons, the more likely the nearer that season is. Nothing shows in wet weather or while animations are off.
 */
export class AmbientRenderer {
  private readonly _motes: Mote[] = [];
  private readonly _rand: () => number;
  private _blend: SeasonBlend = { from: 'spring', to: 'summer', t: 0 };
  /** Motes per `DENSITY_AREA_PX` of the two seasons blended, worked out when the season moves. */
  private _density: number;
  private _paused = false;

  constructor(
    private readonly _layer: Container,
    private readonly _ctx: RenderContext,
    private readonly _share = 1,
  ) {
    this._rand = createSeededRandom(_ctx.config.worldSeed + AMBIENT_SALT);
    this._density = this._blendDensity();
  }

  public get count(): number {
    return this._motes.length;
  }

  public setSeason(blend: SeasonBlend): void {
    this._blend = blend;
    this._density = this._blendDensity();
  }

  public setWeather(weather: Weather): void {
    this._paused = this._ctx.config.season.ambientPausedBy.includes(weather);
  }

  public update(deltaMs: number, view: Size): void {
    if (!this._ctx.tweens.enabled) {
      this._drop(0);
      return;
    }
    const wanted = this._paused ? 0 : Math.round(((view.width * view.height) / DENSITY_AREA_PX) * this._density * this._share);
    while (this._motes.length < wanted) {
      const mote = this._spawn(view);
      // Start anywhere in its life, so they do not all appear at once.
      mote.age = this._rand() * mote.look.lifeMs;
      this._motes.push(mote);
    }
    for (let i = this._motes.length - 1; i >= 0; i--) {
      const mote = this._motes[i];
      mote.age += deltaMs;
      if (mote.age >= mote.look.lifeMs) {
        // Too many: this one ends its life instead of starting over, so nothing vanishes in sight.
        if (this._motes.length > wanted) {
          mote.sprite.destroy();
          this._motes.splice(i, 1);
          continue;
        }
        this._restart(mote, view);
      }
      this._place(mote);
    }
  }

  public destroy(): void {
    this._drop(0);
  }

  private _blendDensity(): number {
    const { looks } = this._ctx.config.season;
    return mix(looks[this._blend.from].ambient.density, looks[this._blend.to].ambient.density, this._blend.t);
  }

  private _spawn(view: Size): Mote {
    const sprite = new Sprite();
    sprite.anchor.set(0.5);
    this._layer.addChild(sprite);
    const mote: Mote = { sprite, look: this._ctx.config.season.looks[this._blend.from].ambient, x: 0, y: 0, age: 0, phase: 0 };
    this._restart(mote, view);
    return mote;
  }

  private _restart(mote: Mote, view: Size): void {
    const { from, to, t } = this._blend;
    const look = this._ctx.config.season.looks[this._rand() < t ? to : from].ambient;
    mote.look = look;
    mote.age = 0;
    mote.phase = this._rand() * FULL_TURN;
    // Centred on its path, so that the view is filled evenly from edge to edge.
    mote.x = this._rand() * view.width - (look.driftX * look.lifeMs) / 2000;
    mote.y = this._rand() * view.height - (look.driftY * look.lifeMs) / 2000;
    mote.sprite.texture = this._ctx.textures.get(ambientKey(look.kind, Math.floor(this._rand() * ambientVariants(look.kind))));
  }

  private _place({ sprite, look, x, y, age, phase }: Mote): void {
    const seconds = age / 1000;
    const t = age / look.lifeMs;
    const sway = Math.sin(seconds * 1.6 + phase) * look.swayPx;
    sprite.position.set(Math.round(x + look.driftX * seconds + sway), Math.round(y + look.driftY * seconds));
    sprite.rotation = look.spin * seconds * FULL_TURN + (look.spin ? phase : 0);
    sprite.scale.set(mix(look.scale.from, look.scale.to, t));
    sprite.alpha = look.alpha * Math.min(1, t / FADE_SHARE, (1 - t) / FADE_SHARE);
  }

  private _drop(left: number): void {
    this._motes.splice(left).forEach(({ sprite }) => sprite.destroy());
  }
}
