import { Texture } from 'pixi.js';
import { TextureProvider } from './texture-provider';
import { RenderConfigValues } from '../config/render.config';
import { ReadonlyFarmState } from './farm-state';
import { TweenManager } from './tween-manager';
import { Projection } from './projection.func';

/** What every layer renderer needs; layers read state but never mutate it. */
export interface RenderContext {
  readonly config: RenderConfigValues;
  readonly textures: TextureProvider<Texture>;
  readonly tweens: TweenManager;
  readonly state: ReadonlyFarmState;
  /** Flat tile space → screen plane; ground layers are skewed by its matrix, upright sprites use `standPoint`. */
  readonly projection: Projection;
  /** Light of the season; `shadow` scales `tree.shadowAlpha`. */
  readonly light?: { shadow: number };
}
