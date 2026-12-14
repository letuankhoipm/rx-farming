import { CropDefinition } from '@farming/index';
import { Graphics, Rectangle, Renderer, Texture } from 'pixi.js';
import { RenderConfigValues } from '../config/render.config';
import { SOIL_MASK_COUNT, soilTextureKey } from '../util/autotile.func';
import { hslToHex } from '../util/color.func';
import { defaultCropKey, witheredKey } from '../util/crop-texture-key.func';
import { createSeededRandom, hashString } from '../util/seeded-random.func';
import { isTreeDefinition } from '../util/tree-state.func';
import { TreeTextureFactory } from './tree-texture-factory';

const GRASS_BASE = 0x5fae3c;
const GRASS_DARK = 0x4e9630;
const GRASS_LIGHT = 0x78c451;
const TUFT_COLORS = [0x3f8a2a, 0x2f7a22, 0x4e9a36];
const FLOWER_COLORS = [0xff6b81, 0xfff06b, 0xf5f5f5];
const SOIL_BASE = 0x6b4423;
const SOIL_FURROW = 0x5a3a1c;
const SOIL_EDGE = 0x3e2713;
const WET_COLOR = 0x2b2a3a;
const WET_ALPHA = 0.35;
const STEM_COLOR = 0x3f8a2a;
const SEED_MOUND = 0x6b4a2b;
const WITHERED_COLOR = hslToHex(35, 0.25, 0.35);
const FX_COLORS = [0xfff06b, 0xffffff, 0xffc94d];
const FALLBACK_COLOR = 0xff00ff;
const GRASS_DETAIL_COUNT = 10;
const FURROW_SPACING = 8;
const EDGE_WIDTH = 3;
const DECOR_SIZE_DIVISOR = 4;
const FX_SIZE_DIVISOR = 5;
const CROP_HUE_STEP = 40;

/** Generates every placeholder texture once at startup; nothing here runs per frame. */
export class PlaceholderTextureFactory {
  private readonly _size: number;

  constructor(
    private readonly _renderer: Renderer,
    private readonly _config: RenderConfigValues,
  ) {
    this._size = _config.tileSize;
  }

  /** Key → texture for every placeholder family; crop textures are derived from the given definitions. */
  public createAll(definitions: readonly Readonly<CropDefinition>[]): Map<string, Texture> {
    const textures = new Map<string, Texture>();
    const add = (key: string, texture: Texture) => textures.set(key, texture);

    for (let i = 0; i < this._config.grassVariants; i++) add(`grass_${i}`, this._grass(i));
    for (let i = 0; i < this._config.tuftVariants; i++) add(`grass_decor_tuft_${i}`, this._tuft(i));
    for (let i = 0; i < this._config.flowerVariants; i++) add(`grass_decor_flower_${i}`, this._flower(i));

    add('soil_untilled', this._draw(this._size, this._size, (g) => g.rect(0, 0, this._size, this._size).fill(SOIL_BASE)));
    for (let mask = 0; mask < SOIL_MASK_COUNT; mask++) add(soilTextureKey(mask), this._soil(mask));
    add('soil_wet_overlay', this._draw(this._size, this._size, (g) => g.rect(0, 0, this._size, this._size).fill({ color: WET_COLOR, alpha: WET_ALPHA })));

    const trees = new TreeTextureFactory((width, height, paint, resolution) => this._draw(width, height, paint, resolution), this._config);
    let hasTrees = false;
    for (const definition of definitions) {
      if (isTreeDefinition(definition)) {
        trees.createTree(definition.visual, add);
        hasTrees = true;
      } else {
        this._addCrop(definition, add);
      }
    }
    if (hasTrees) trees.createShared(add);
    add(witheredKey('small'), this._withered(0.3));
    add(witheredKey('large'), this._withered(0.8));

    const fx = Math.round(this._size / FX_SIZE_DIVISOR);
    FX_COLORS.forEach((color, i) => {
      add(`fx_sparkle_${i}`, this._draw(fx, fx, (g) => g.poly([fx / 2, 0, fx, fx / 2, fx / 2, fx, 0, fx / 2]).fill(color)));
      add(`fx_pop_${i}`, this._draw(fx, fx, (g) => g.circle(fx / 2, fx / 2, fx / 2 - 1).stroke({ width: 1, color })));
    });

    add('ui_hover_tile', this._draw(this._size, this._size, (g) => g.rect(0, 0, this._size, this._size).fill(0xffffff)));
    add('ui_dry_warning', this._draw(8, 10, (g) => g.poly([4, 0, 8, 6, 4, 10, 0, 6]).fill(0x4da6ff)));
    return textures;
  }

  /** Magenta square shown for unknown keys. */
  public createFallback(): Texture {
    return this._draw(this._size, this._size, (g) => g.rect(0, 0, this._size, this._size).fill(FALLBACK_COLOR));
  }

  private _draw(width: number, height: number, paint: (g: Graphics) => void, resolution = 1): Texture {
    const g = new Graphics();
    paint(g);
    const texture = this._renderer.generateTexture({ target: g, frame: new Rectangle(0, 0, width, height), resolution });
    if (this._config.pixelArt) texture.source.scaleMode = 'nearest';
    g.destroy();
    return texture;
  }

  private _grass(variant: number): Texture {
    const rand = createSeededRandom(hashString('grass') + variant);
    const s = this._size;
    return this._draw(s, s, (g) => {
      g.rect(0, 0, s, s).fill(GRASS_BASE);
      for (let i = 0; i < GRASS_DETAIL_COUNT; i++) {
        const color = rand() < 0.5 ? GRASS_DARK : GRASS_LIGHT;
        g.rect(Math.floor(rand() * (s - 3)), Math.floor(rand() * (s - 3)), 1 + Math.floor(rand() * 2), 1 + Math.floor(rand() * 3)).fill(color);
      }
    });
  }

  private _tuft(variant: number): Texture {
    const size = Math.round(this._size / DECOR_SIZE_DIVISOR);
    const color = TUFT_COLORS[variant % TUFT_COLORS.length];
    return this._draw(size, size, (g) => {
      g.poly([0, size, size * 0.2, 0, size * 0.4, size]).fill(color);
      g.poly([size * 0.3, size, size * 0.55, size * 0.1, size * 0.8, size]).fill(color);
    });
  }

  private _flower(variant: number): Texture {
    const size = Math.round(this._size / DECOR_SIZE_DIVISOR);
    const color = FLOWER_COLORS[variant % FLOWER_COLORS.length];
    return this._draw(size, size, (g) => {
      g.rect(size / 2 - 0.5, size / 2, 1, size / 2).fill(STEM_COLOR);
      g.circle(size / 2, size / 3, size / 3).fill(color);
    });
  }

  private _soil(mask: number): Texture {
    const s = this._size;
    return this._draw(s, s, (g) => {
      g.rect(0, 0, s, s).fill(SOIL_BASE);
      for (let y = FURROW_SPACING / 2; y < s; y += FURROW_SPACING) g.rect(0, y, s, 2).fill(SOIL_FURROW);
      if (!(mask & 1)) g.rect(0, 0, s, EDGE_WIDTH).fill(SOIL_EDGE);
      if (!(mask & 2)) g.rect(s - EDGE_WIDTH, 0, EDGE_WIDTH, s).fill(SOIL_EDGE);
      if (!(mask & 4)) g.rect(0, s - EDGE_WIDTH, s, EDGE_WIDTH).fill(SOIL_EDGE);
      if (!(mask & 8)) g.rect(0, 0, EDGE_WIDTH, s).fill(SOIL_EDGE);
    });
  }

  private _addCrop(definition: Readonly<CropDefinition>, add: (key: string, texture: Texture) => void): void {
    const hue = hashString(definition.id) % 360;
    const last = Math.max(1, definition.stages.length - 1);
    definition.stages.forEach((stage, index) => {
      const texture = this._crop(hue, index / last, index === 0, index === definition.stages.length - 1);
      add(stage.spriteKey || defaultCropKey(definition.id, index), texture);
      if (stage.spriteKey) add(defaultCropKey(definition.id, index), texture);
    });
  }

  /** Size grows with `progress` (0..1); the first stage is a seed mound, the last has a fruit/flower accent. */
  private _crop(hue: number, progress: number, isSeed: boolean, isFinal: boolean): Texture {
    const s = this._size;
    const body = hslToHex(hue, 0.6, 0.5);
    const accent = hslToHex(hue + CROP_HUE_STEP, 0.8, 0.6);
    return this._draw(s, s, (g) => {
      if (isSeed) {
        g.ellipse(s / 2, s - 4, 6, 3).fill(SEED_MOUND);
        g.circle(s / 2, s - 6, 1.5).fill(body);
        return;
      }
      const height = Math.round(4 + progress * (s * 0.65));
      const leaf = 2 + progress * 5;
      g.rect(s / 2 - 1, s - height, 2, height).fill(STEM_COLOR);
      g.circle(s / 2 - leaf, s - height + leaf, leaf).fill(body);
      g.circle(s / 2 + leaf, s - height + leaf, leaf).fill(body);
      if (isFinal) g.circle(s / 2, s - height, 4).fill(accent);
    });
  }

  private _withered(progress: number): Texture {
    const s = this._size;
    return this._draw(s, s, (g) => {
      const height = Math.round(4 + progress * (s * 0.65));
      g.rect(s / 2 - 1, s - height, 2, height).fill(WITHERED_COLOR);
      g.poly([s / 2, s - height, s / 2 - 5, s - height + 6, s / 2 + 5, s - height + 8]).fill(WITHERED_COLOR);
    });
  }
}
