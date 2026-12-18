import { CropDefinition, Season } from '@farming/index';
import { Graphics, Rectangle, Renderer, Texture } from 'pixi.js';
import { RenderConfigValues } from '../config/render.config';
import { FLOOD_JOINTS, FLOOD_LEVELS, FloodJoint, floodJointKey, floodJointRipples, floodTextureKey, SOIL_MASK_COUNT, soilTextureKey, wetSoilTextureKey } from '../util/autotile.func';
import { hslToHex } from '../util/color.func';
import { defaultCropKey, witheredKey } from '../util/crop-texture-key.func';
import { bankTextureKey, pathTextureKey } from '../util/decor.func';
import { hashString } from '../util/seeded-random.func';
import { isTreeDefinition } from '../util/tree-state.func';
import { NET_KEY, PEST_KEY } from '../layers/crop-mark-renderer';
import { HAZE_KEY } from '../layers/season-light-renderer';
import { AmbientKind, ambientKey, seasonKey, soilSnowCovers, soilSnowKey } from '../util/season-look.func';
import { precipitationKey, PrecipitationKind, WIND_STREAK_KEY, windLeafKey } from '../util/weather.func';
import { BANK_HEIGHT, DECOR_HEIGHT, DECOR_WIDTH, floodJointSize, floodShore, lawnTones, paintBank, paintFloodJoint, paintFloodTile, paintFlower, paintGrassTile, paintPathTile, paintSoilSnow, paintSoilTile, paintTuft, TileFrame, tileTextureSize } from './ground-painter';
import { PixelCanvas } from './pixel-canvas';
import { TreeTextureFactory } from './tree-texture-factory';

const STEM_COLOR = 0x3f8a2a;
const SEED_MOUND = 0x6b4a2b;
const WITHERED_COLOR = hslToHex(35, 0.25, 0.35);
const FX_COLORS = [0xfff06b, 0xffffff, 0xffc94d];
/** Falling water drop, one character per logical pixel: coarser than the plants so it reads while moving. */
const DROP_ROWS = ['...oo...', '...oo...', '..obbo..', '..obbo..', '.obbbbo.', '.owbbbo.', 'obwbbbbo', 'obwbbbdo', 'obbbbbdo', '.obbddo.', '..oooo..'];
const DROP_COLORS: Readonly<Record<string, number>> = { o: 0x1b3a6b, b: 0x4da6ff, w: 0xe8f6ff, d: 0x2f74c9 };
const RAIN_HEAD = 0xd6ecff;
const RAIN_TAIL = 0x7fb2e6;
const SNOW_COLOR = 0xffffff;
const STREAK_LENGTH: Readonly<Record<PrecipitationKind, number>> = { rain: 10, storm: 18, snow: 3 };
/** Rain rings on the water of a stormy plot. */
const STORM_RAIN_RINGS = 9;
const STREAK_COLOR = 0xe6f0ff;
/** Wind streak flying left: dashes that end in a small curl. `[x, y, width]` in logical px. */
const STREAK_RUNS: readonly [number, number, number][] = [[6, 8, 58], [72, 8, 14], [3, 7, 4], [1, 5, 2], [1, 3, 2], [3, 2, 4], [7, 3, 2], [8, 4, 2], [24, 12, 40], [70, 12, 8]];
const LEAF_ROWS = ['...oo..', '..ollo.', '.ollmo.', 'olmmo..', 'ommo...', '.oo....'];
const LEAF_COLORS: readonly Readonly<Record<string, number>>[] = [
  { o: 0x1f3d1a, l: 0x8fc44e, m: 0x5a9a36 },
  { o: 0x4a3214, l: 0xe0b04a, m: 0xb07a2c },
];
/** Art of what drifts through the air, one texture per colour set. */
const AMBIENT_ART: Readonly<Record<AmbientKind, { rows: readonly string[]; scale: number; colors: readonly Readonly<Record<string, number>>[] }>> = {
  petal: { rows: ['.pp.', 'pppl', '.ppl'], scale: 2, colors: [{ p: 0xff9cc2, l: 0xffdbe8 }, { p: 0xffd0e2, l: 0xffffff }] },
  mote: { rows: ['.o.', 'owo', '.o.'], scale: 1, colors: [{ o: 0xffe27a, w: 0xffffff }] },
  leaf: {
    rows: ['...o...', '.o.l.o.', '.olllo.', 'olllmmo', '.olmmo.', '.o.m.o.', '...o...', '...o...'],
    scale: 2,
    colors: [{ o: 0x5a1f14, l: 0xf0683a, m: 0xc23a22 }, { o: 0x5a3414, l: 0xffc94d, m: 0xe08a24 }, { o: 0x4a2a14, l: 0xc98a4a, m: 0x94552a }],
  },
  breath: { rows: ['..ww..', '.wwww.', 'wwwwww', 'wwwwww', '.wwww.', '..ww..'], scale: 2, colors: [{ w: 0xffffff }] },
};
/** Ladybird seen from above, head to the right: shell with a seam, shine on top, shade below, spots, white eyes, antennae and legs. */
const PEST_ROWS = [
  '...k..k...kk..',
  '..kkkkkkkk.kk.',
  '.khhrrrsrrkkk.',
  '.khrssrssrkwkk',
  'khrrssrrrrrkkk',
  'kkkkkkkkkkkkkk',
  'kdrrssrrrrrkkk',
  '.kdrssrssrkwkk',
  '.kddrrrsrrkkk.',
  '..kkkkkkkk.kk.',
  '...k..k...kk..',
];
/** 1 px per art pixel, shrunk by 1.3; drawn at a high resolution so the shrunk pixels stay even. */
/** Padlock on a block of land waiting to be unlocked (16 x 16, lit from the top left; scaled by `land.lockScale`). */
const LOCK_ROWS = [
  '................',
  '.....kkkkkk.....',
  '....kssssssk....',
  '...ksskkkkssk...',
  '...ksk....ksk...',
  '...ksk....ksk...',
  '..kkkkkkkkkkkk..',
  '..kyyyyyyyyyyk..',
  '..kyhhhhhhhhyk..',
  '..kyhhhkkhhhdk..',
  '..kyhhkkkkhhdk..',
  '..kyhhhkkhhhdk..',
  '..kyhhhkkhhhdk..',
  '..kydddddddddk..',
  '..kkkkkkkkkkkk..',
  '................',
];
const LOCK_COLORS: Readonly<Record<string, number>> = { k: 0x2a0f24, s: 0xc9c2b4, y: 0xffe07a, h: 0xf2bc39, d: 0xc7862a };
export const LOCK_KEY = 'ui_lock';
const PEST_SCALE = 1 / 1.3;
const PEST_RESOLUTION = 4;
const PEST_COLORS: Readonly<Record<string, number>> = { k: 0x1c0f18, r: 0xe0302a, h: 0xff7a62, d: 0x9c1a1c, s: 0x1c0f18, w: 0xffffff };
const NET_COLOR = 0xf4f7ff;
const NET_FRAME = 0x6b7a94;
/** Dry grass standing out of the snow. */
const FROZEN_TUFT = 0x9aa58c;
const FALLBACK_COLOR = 0xff00ff;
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

    this._addGround(add, 'spring');
    for (let i = 0; i < this._config.flowerVariants; i++) add(`grass_decor_flower_${i}`, this._pixel(DECOR_WIDTH, DECOR_HEIGHT, (px, k) => paintFlower(px, k, i)));
    this._addFlood(add);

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

    add('fx_water_drop', this._waterDrop());
    this._addPrecipitation(add);
    this._addWind(add);
    this._addAmbient(add);
    add(PEST_KEY, this._rows(PEST_ROWS, PEST_COLORS, PEST_SCALE, PEST_RESOLUTION));
    add(NET_KEY, this._net());
    add(HAZE_KEY, this._hazeWaves());

    add('ui_hover_tile', this._draw(this._size, this._size, (g) => g.rect(0, 0, this._size, this._size).fill(0xffffff)));
    add(LOCK_KEY, this._rows(LOCK_ROWS, LOCK_COLORS));
    add('ui_dry_warning', this._draw(8, 10, (g) => g.poly([4, 0, 8, 6, 4, 10, 0, 6]).fill(0x4da6ff)));
    return textures;
  }

  /** The ground art of one season. Spring is part of `createAll`; the others are painted when they come up. */
  public createSeason(season: Season): Map<string, Texture> {
    const textures = new Map<string, Texture>();
    this._addGround((key, texture) => textures.set(key, texture), season);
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

  /** Pixel-art texture on the same texel grid as the trees (`tree.pixelDetail` texels per logical px). */
  private _pixel(width: number, height: number, paint: (px: PixelCanvas, k: number) => void): Texture {
    const k = Math.max(1, Math.round(this._config.tree.pixelDetail));
    const px = new PixelCanvas(width * k, height * k);
    paint(px, k);
    return this._draw(width, height, (g) => px.paint(g, 1 / k), k);
  }

  /** Rain streaks lean the way they fall; like the water drop they use whole logical pixels to read while moving. */
  private _addPrecipitation(add: (key: string, texture: Texture) => void): void {
    Object.values(this._config.weather.precipitation).forEach(({ kind, slant }) => {
      const length = STREAK_LENGTH[kind];
      const width = Math.max(1, Math.round(length * slant));
      const px = kind === 'snow' ? new PixelCanvas(3, 3) : new PixelCanvas(width, length);
      if (kind === 'snow') [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]].forEach(([x, y]) => px.set(x, y, SNOW_COLOR));
      else for (let y = 0; y < length; y++) px.set(Math.min(width - 1, Math.floor((length - 1 - y) * slant)), y, y < length * 0.6 ? RAIN_TAIL : RAIN_HEAD);
      add(precipitationKey(kind), this._draw(px.width, px.height, (g) => px.paint(g)));
    });
    const splash = new PixelCanvas(7, 3);
    [[0, 1], [6, 1], [1, 2], [5, 2], [3, 0]].forEach(([x, y]) => splash.set(x, y, RAIN_HEAD));
    [[2, 2], [3, 2], [4, 2]].forEach(([x, y]) => splash.set(x, y, RAIN_TAIL));
    add('fx_splash', this._draw(splash.width, splash.height, (g) => splash.paint(g)));
  }

  private _addWind(add: (key: string, texture: Texture) => void): void {
    add(WIND_STREAK_KEY, this._draw(88, 14, (g) => STREAK_RUNS.forEach(([x, y, width]) => g.rect(x, y, width, 1).fill(STREAK_COLOR))));
    LEAF_COLORS.forEach((colors, i) => add(windLeafKey(i), this._rows(LEAF_ROWS, colors)));
  }

  private _waterDrop(): Texture {
    return this._rows(DROP_ROWS, DROP_COLORS);
  }

  /** Small pixel art, one character per logical pixel; a character without a colour stays empty. */
  private _rows(rows: readonly string[], colors: Readonly<Record<string, number>>, scale = 1, resolution = 1): Texture {
    const px = new PixelCanvas(rows[0].length, rows.length);
    rows.forEach((row, y) => [...row].forEach((c, x) => c in colors && px.set(x, y, colors[c])));
    return this._draw(Math.ceil(px.width * scale), Math.ceil(px.height * scale), (g) => px.paint(g, scale), resolution);
  }

  private _addAmbient(add: (key: string, texture: Texture) => void): void {
    (Object.keys(AMBIENT_ART) as AmbientKind[]).forEach((kind) =>
      AMBIENT_ART[kind].colors.forEach((colors, i) => add(ambientKey(kind, i), this._rows(AMBIENT_ART[kind].rows, colors, AMBIENT_ART[kind].scale))),
    );
  }

  /** A low tunnel of netting over one plot: two hoops and a mesh that lets the crop show through. */
  private _net(): Texture {
    const width = Math.round(this._size * 1.1);
    const height = Math.round(this._size * 0.62);
    return this._draw(width, height, (g) => {
      const top = (x: number) => Math.round((height - 4) * Math.pow(Math.abs((x + 0.5) / width - 0.5) * 2, 2.6)) + 2;
      for (let x = 0; x < width; x += 2) {
        const y = top(x);
        g.rect(x, y, 2, 2).fill(NET_FRAME);
        for (let down = y + 2; down < height; down += 2) {
          const mesh = (x + down) % 8 === 0 || (x - down + 800) % 8 === 0;
          g.rect(x, down, 2, 2).fill({ color: NET_COLOR, alpha: mesh ? 0.75 : 0.14 });
        }
      }
      g.rect(0, height - 2, width, 2).fill(NET_FRAME);
    });
  }

  /** Displacement map of the hot air: red and green are how far a pixel shifts sideways and up; 0.5 = not at all. It repeats. */
  private _hazeWaves(): Texture {
    const size = 64;
    const turn = (Math.PI * 2) / size;
    const texture = this._draw(size, size, (g) => {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const a = Math.sin(y * turn * 3 + Math.sin(x * turn) * 1.5);
          const b = Math.sin(y * turn * 5 + Math.cos(x * turn * 2));
          const level = (wave: number) => Math.round(127.5 + wave * 127.5);
          g.rect(x, y, 1, 1).fill((level(a) << 16) | (level(b) << 8) | 0x80);
        }
      }
    });
    texture.source.scaleMode = 'linear';
    texture.source.addressMode = 'repeat';
    return texture;
  }

  private _addGround(addArt: (key: string, texture: Texture) => void, season: Season): void {
    const add = (key: string, texture: Texture) => addArt(seasonKey(key, season), texture);
    const seasonLook = this._config.season.looks[season];
    const look = seasonLook.ground;
    const lawn = lawnTones(look.grass, look.snow);
    const blades = season === 'spring' ? undefined : [lawn.root, lawn.mid, lawn.tip];
    const frame: TileFrame = { mode: this._config.viewMode, size: this._size, squash: this._config.isoSquash };
    const { width, height } = tileTextureSize(frame);
    for (let i = 0; i < this._config.grassVariants; i++) add(`grass_${i}`, this._pixel(width, height, (px, k) => paintGrassTile(px, k, frame, i, lawn)));
    // The blades in the joints of the path follow the lawn of the season (white in a snowy winter).
    for (let i = 0; i < this._config.pathVariants; i++) add(pathTextureKey(i), this._pixel(width, height, (px, k) => paintPathTile(px, k, frame, i, look.snow ? lawn.light : lawn.mid)));
    for (let i = 0; i < this._config.tuftVariants; i++) add(`grass_decor_tuft_${i}`, this._pixel(DECOR_WIDTH, DECOR_HEIGHT, (px, k) => paintTuft(px, k, i, look.snow ? FROZEN_TUFT : look.grass)));
    if (frame.mode === 'isometric') {
      const bankHeight = Math.ceil(this._size * this._config.isoSquash) + BANK_HEIGHT;
      (['left', 'right'] as const).forEach((side) => add(bankTextureKey(side), this._pixel(this._size, bankHeight, (px, k) => paintBank(px, k, frame, side === 'left', lawn))));
    }
    for (let mask = 0; mask < SOIL_MASK_COUNT; mask++) {
      add(soilTextureKey(mask), this._pixel(width, height, (px, k) => paintSoilTile(px, k, frame, mask, false, blades)));
      add(wetSoilTextureKey(mask), this._pixel(width, height, (px, k) => paintSoilTile(px, k, frame, mask, true, blades)));
      for (const cover of soilSnowCovers(seasonLook)) addArt(soilSnowKey(mask, cover, season), this._pixel(width, height, (px, k) => paintSoilSnow(px, k, frame, mask, cover)));
    }
  }

  private _addFlood(add: (key: string, texture: Texture) => void): void {
    const frame: TileFrame = { mode: this._config.viewMode, size: this._size, squash: this._config.isoSquash };
    const { width, height } = tileTextureSize(frame);
    const { cover, frames, alpha } = this._config.flood;
    FLOOD_LEVELS.forEach((level) => {
      for (let i = 0; i < frames; i++) add(floodTextureKey(level, i), this._pixel(width, height, (px, k) => paintFloodTile(px, k, frame, cover[level], i / frames, level === 'storm' ? STORM_RAIN_RINGS : 0)));
      // A puddle round a ripe plant stays on its own.
      if (level === 'ripe') return;
      const pool = { cover: cover[level], shore: floodShore(frame, cover[level]), alpha };
      (Object.keys(FLOOD_JOINTS) as FloodJoint[]).forEach((joint) => {
        const size = floodJointSize(frame, joint);
        for (let i = 0; i < (floodJointRipples(joint) ? frames : 1); i++) add(floodJointKey(level, joint, i), this._pixel(size.width, size.height, (px, k) => paintFloodJoint(px, k, frame, pool, joint, i / frames)));
      });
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
