import { Season, Weather } from '@farming/index';
import { Container, Sprite, Texture } from 'pixi.js';
import { PrecipitationConfig } from '../config/render.config';
import { createSeededRandom } from '@core/graphics/seeded-random.func';
import { precipitationKey } from '../assets/weather.func';
import { RenderContext } from '../core/render-context';

const DENSITY_AREA_PX = 10_000;

interface Particle {
  sprite: Sprite;
  /** Where it lands, in screen px. */
  x: number;
  y: number;
  /** Px left to fall; the splash shows once it reaches 0. */
  left: number;
  splashMs: number;
}

/**
 * Rain, storm and snow over the whole view, in screen space: it keeps its size at any zoom. Each weather has its own
 * look in `config.weather.precipitation`; a weather without an entry there is dry. Changing weather fades the old one
 * out before the new one comes in. A season may change the look of a weather (`config.season`): drizzle in spring, heavy
 * rain in autumn. With animations off only the sky tint shows.
 */
export class WeatherRenderer {
  private readonly _tint: Sprite;
  private readonly _particles: Particle[] = [];
  private readonly _rand: () => number;
  private _weather: Weather = 'sunny';
  private _season: Season = 'spring';
  private _target: PrecipitationConfig | undefined;
  private _shown: PrecipitationConfig | undefined;

  constructor(
    private readonly _layer: Container,
    private readonly _ctx: RenderContext,
    private readonly _share = 1,
  ) {
    this._rand = createSeededRandom(_ctx.config.worldSeed);
    this._tint = new Sprite(Texture.WHITE);
    this._tint.alpha = 0;
    this._layer.addChild(this._tint);
    this._layer.alpha = 0;
  }

  public get particleCount(): number {
    return this._particles.length;
  }

  public setWeather(weather: Weather): void {
    if (weather === this._weather) return;
    this._weather = weather;
    this._target = this._look();
  }

  public setSeason(season: Season): void {
    if (season === this._season) return;
    this._season = season;
    this._target = this._look();
  }

  public update(deltaMs: number, view: { width: number; height: number }): void {
    const { fadeMs } = this._ctx.config.weather;
    if (this._shown !== this._target) {
      this._layer.alpha = this._shown ? Math.max(0, this._layer.alpha - deltaMs / fadeMs) : 0;
      if (this._layer.alpha === 0) {
        this._clearParticles();
        this._shown = this._target;
      }
    } else if (this._shown) {
      this._layer.alpha = Math.min(1, this._layer.alpha + deltaMs / fadeMs);
    }

    const look = this._shown;
    this._layer.visible = !!look;
    if (!look) return;
    this._tint.tint = look.tint;
    this._tint.alpha = look.tintAlpha;
    this._tint.width = view.width;
    this._tint.height = view.height;

    const { maxParticles } = this._ctx.config.weather;
    const wanted = this._ctx.tweens.enabled ? Math.min(maxParticles, Math.round((view.width * view.height * look.density * this._share) / DENSITY_AREA_PX)) : 0;
    while (this._particles.length < wanted) this._particles.push(this._spawn(look, view));
    while (this._particles.length > wanted) this._particles.pop()!.sprite.destroy();
    this._particles.forEach((particle) => this._move(particle, look, deltaMs, view));
  }

  public destroy(): void {
    this._clearParticles();
    this._tint.destroy();
  }

  private _look(): PrecipitationConfig | undefined {
    const { weather, season } = this._ctx.config;
    const base = weather.precipitation[this._weather];
    return base && { ...base, ...season.looks[this._season].precipitation[this._weather] };
  }

  private _spawn(look: PrecipitationConfig, view: { width: number; height: number }): Particle {
    const sprite = new Sprite();
    sprite.anchor.set(0.5, 1);
    this._layer.addChild(sprite);
    const particle: Particle = { sprite, x: 0, y: 0, left: 0, splashMs: 0 };
    this._restart(particle, look, view);
    // Start anywhere along the fall, so the first drops do not land in one wave.
    particle.left *= this._rand();
    return particle;
  }

  private _restart(particle: Particle, look: PrecipitationConfig, view: { width: number; height: number }): void {
    particle.x = this._rand() * view.width;
    particle.y = this._rand() * (view.height + look.fallPx * 0.5);
    particle.left = look.fallPx * (0.8 + this._rand() * 0.4);
    particle.splashMs = look.splashMs;
    particle.sprite.texture = this._ctx.textures.get(precipitationKey(look.kind));
  }

  private _move(particle: Particle, look: PrecipitationConfig, deltaMs: number, view: { width: number; height: number }): void {
    const { sprite } = particle;
    if (particle.left > 0) {
      particle.left -= (look.speed * deltaMs) / 1000;
      if (particle.left <= 0 && look.splashMs > 0) sprite.texture = this._ctx.textures.get('fx_splash');
    } else {
      particle.splashMs -= deltaMs;
    }
    if (particle.left <= 0 && particle.splashMs <= 0) this._restart(particle, look, view);
    const left = Math.max(0, particle.left);
    const sway = look.swayPx * Math.sin(left / 18 + particle.x);
    sprite.position.set(Math.round(particle.x + left * look.slant + sway), Math.round(particle.y - left));
  }

  private _clearParticles(): void {
    this._particles.splice(0).forEach(({ sprite }) => sprite.destroy());
  }
}
