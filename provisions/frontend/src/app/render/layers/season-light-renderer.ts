import { SeasonBlend, Weather } from '@farming/index';
import { Container, DisplacementFilter, Sprite, Texture } from 'pixi.js';
import { lerpColor } from '@core/graphics/color.func';
import { mix } from '../assets/season-look.func';
import { HAZE_KEY } from '../assets/placeholder-texture-factory';
import { RenderContext } from '../core/render-context';

/** Px per second at which the bends of the hot air rise. */
const HAZE_RISE = 26;
/** The wave texture is stretched, so the bends are wide and soft. */
const HAZE_SCALE = 2;
const TWEEN_KEY = 'season:light';

interface Light {
  tint: number;
  glow: number;
  glowAlpha: number;
  shadow: number;
  hazePx: number;
}

/**
 * Light of the season: a tint over the whole field, glare on top, the strength of the shadows and hot air. The tint
 * costs nothing extra to draw; the hot air is one pass over the view, taken away completely while there is none.
 */
export class SeasonLightRenderer {
  private readonly _glow: Sprite;
  private _blend: SeasonBlend = { from: 'spring', to: 'summer', t: 0 };
  private _weather: Weather = 'sunny';
  private _light: Light;
  private _waves: Sprite | null = null;
  private _haze: DisplacementFilter | null = null;
  private _started = false;

  constructor(
    private readonly _world: Container,
    private readonly _layer: Container,
    private readonly _ctx: RenderContext,
    private readonly _onShadow: (strength: number) => void,
    private readonly _allowHaze = true,
  ) {
    this._glow = new Sprite(Texture.WHITE);
    this._glow.blendMode = 'add';
    this._layer.addChild(this._glow);
    this._light = this._target();
  }

  public get hazeActive(): boolean {
    return this._haze !== null;
  }

  public setSeason(blend: SeasonBlend): void {
    this._blend = blend;
    this._fade();
  }

  public setWeather(weather: Weather): void {
    this._weather = weather;
    this._fade();
  }

  public update(deltaMs: number, view: { width: number; height: number }): void {
    this._glow.width = view.width;
    this._glow.height = view.height;
    if (!this._waves) return;
    this._waves.y -= (HAZE_RISE * deltaMs) / 1000;
    this._waves.x = Math.sin(this._waves.y / 40) * 12;
  }

  public destroy(): void {
    this._ctx.tweens.cancel(TWEEN_KEY);
    this._setHaze(0);
    this._glow.destroy();
  }

  private _target(): Light {
    const { looks } = this._ctx.config.season;
    const { from, to, t } = this._blend;
    const [a, b] = [looks[from], looks[to]];
    const haze = (look: typeof a) => (this._allowHaze && look.hazeWeathers.includes(this._weather) ? look.hazePx : 0);
    return {
      tint: lerpColor(a.light.tint, b.light.tint, t),
      glow: lerpColor(a.light.glow, b.light.glow, t),
      glowAlpha: mix(a.light.glowAlpha, b.light.glowAlpha, t),
      shadow: mix(a.shadow, b.shadow, t),
      hazePx: mix(haze(a), haze(b), t),
    };
  }

  /** Moves from the light of this moment to the new one; the very first light is simply there. */
  private _fade(): void {
    const from = this._light;
    const to = this._target();
    this._ctx.tweens.cancel(TWEEN_KEY);
    this._ctx.tweens.start(TWEEN_KEY, this._started ? this._ctx.config.season.fadeMs : 0, (v) =>
      this._apply({
        tint: lerpColor(from.tint, to.tint, v),
        glow: lerpColor(from.glow, to.glow, v),
        glowAlpha: mix(from.glowAlpha, to.glowAlpha, v),
        shadow: mix(from.shadow, to.shadow, v),
        hazePx: mix(from.hazePx, to.hazePx, v),
      }),
    );
    this._started = true;
  }

  private _apply(light: Light): void {
    const shadowChanged = light.shadow !== this._light.shadow || !this._started;
    this._light = light;
    this._world.tint = light.tint;
    this._glow.tint = light.glow;
    this._glow.alpha = light.glowAlpha;
    this._glow.visible = light.glowAlpha > 0;
    if (shadowChanged) this._onShadow(light.shadow);
    this._setHaze(this._ctx.tweens.enabled ? light.hazePx : 0);
  }

  private _setHaze(px: number): void {
    if (px <= 0) {
      if (!this._haze) return;
      this._world.filters = [];
      this._haze.destroy();
      this._waves!.destroy();
      this._haze = this._waves = null;
      return;
    }
    if (!this._haze) {
      this._waves = new Sprite(this._ctx.textures.get(HAZE_KEY));
      this._waves.scale.set(HAZE_SCALE);
      this._layer.addChild(this._waves);
      this._haze = new DisplacementFilter({ sprite: this._waves });
      this._haze.resolution = 'inherit';
      this._world.filters = [this._haze];
    }
    this._haze.scale.set(px, px * 0.6);
  }
}
