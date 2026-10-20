import { Ripeness, RIPENESS_LEVELS, TREE_TEXTURE_STATES, TreeTextureState, TreeVisualDefinition } from '@farming/index';
import { Graphics, Texture } from 'pixi.js';
import { RenderConfigValues } from '../config/render.config';
import { lerpColor } from '../util/color.func';
import { createSeededRandom, hashString } from '../util/seeded-random.func';
import { treeGeometry } from '../util/tree-geometry.func';
import { blossomKey, fruitKey, TREE_SHADOW_KEY, treeCanopyKey, treeTrunkKey } from '../util/tree-texture-key.func';

/** Draws into a fresh texture of the given size (provided by `PlaceholderTextureFactory`). */
export type DrawTexture = (width: number, height: number, paint: (g: Graphics) => void) => Texture;
type AddTexture = (key: string, texture: Texture) => void;

const SHADE_AMOUNT = 0.28;
const LIGHT_AMOUNT = 0.3;
const BARK_LINES = 3;
const LEAF_DETAIL_PIXELS = 10;
const WITHERED_BARK = 0x6e5f4d;
const DRY_LEAF = 0x9a8350;
const APPLE_STEM = 0x5a3a1c;
const APPLE_LEAF = 0x3f8a2a;
const APPLE_HIGHLIGHT = 0xffffff;
const BLOSSOM_COLORS = [0xffd6e7, 0xffffff];
const MIN_APPLE_PX = 4;
const FALLEN_FLATTEN = 0.7;
const FULL_TURN = Math.PI * 2;

/** How the canopy is built from overlapping blobs: blob count and radius as a fraction of the canopy size. */
const CANOPY_BLOBS: Record<Exclude<TreeTextureState, 'withered'>, { count: number; radius: number }> = {
  sapling: { count: 5, radius: 0.22 },
  young: { count: 4, radius: 0.32 },
  mature: { count: 5, radius: 0.36 },
};
const BLOB_RING = { x: 0.26, y: 0.24 };

/**
 * Procedural placeholder art for trees and fruit. Everything is generated once at startup and registered by key;
 * per-tree variation is done by tinting at draw time, never by extra textures.
 */
export class TreeTextureFactory {
  constructor(
    private readonly _draw: DrawTexture,
    private readonly _config: RenderConfigValues,
  ) {}

  /** Textures shared by every tree species: ground shadow and spring blossoms. */
  public createShared(add: AddTexture): void {
    const size = this._config.tileSize;
    const flat = Math.max(2, Math.round(size * this._config.isoSquash));
    add(TREE_SHADOW_KEY, this._draw(size, flat, (g) => g.ellipse(size / 2, flat / 2, size / 2, flat / 2).fill(0x000000)));

    const dot = Math.max(2, Math.round(size / 8));
    for (let i = 0; i < this._config.tree.blossomVariants; i++) {
      const color = BLOSSOM_COLORS[i % BLOSSOM_COLORS.length];
      add(blossomKey(i), this._draw(dot, dot, (g) => g.circle(dot / 2, dot / 2, dot / 2).fill(color)));
    }
  }

  /** Trunk and canopy for every state plus the fruit textures of one species. */
  public createTree(visual: TreeVisualDefinition, add: AddTexture): void {
    TREE_TEXTURE_STATES.forEach((state, index) => {
      const rand = createSeededRandom(hashString(visual.keyPrefix) + index);
      const geometry = treeGeometry(visual, state, this._config.tileSize);
      if (state === 'withered') {
        add(treeTrunkKey(visual.keyPrefix, state), this._withered(geometry.box, rand));
        return;
      }
      add(treeTrunkKey(visual.keyPrefix, state), this._trunk(visual, state, geometry.trunk, rand));
      add(treeCanopyKey(visual.keyPrefix, state), this._canopy(visual, state, geometry.canopy, rand));
    });

    if (visual.fruit) {
      const { fruitId, ripeness } = visual.fruit;
      RIPENESS_LEVELS.forEach((level) => add(fruitKey(fruitId, level), this._apple(ripeness[level], level)));
      add(fruitKey(fruitId, 'fallen'), this._fallenApple(ripeness.ripe));
    }
  }

  private _trunk(
    visual: TreeVisualDefinition,
    state: TreeTextureState,
    size: { width: number; height: number },
    rand: () => number,
  ): Texture {
    const { width: w, height: h } = size;
    const color = visual.trunk.color;
    const dark = lerpColor(color, 0x000000, SHADE_AMOUNT);
    const flare = state === 'mature' ? Math.max(1, Math.round(w * 0.2)) : 0;
    const bodyX = flare;
    const bodyW = w - flare * 2;
    const edge = Math.max(1, Math.round(bodyW * 0.25));
    return this._draw(w, h, (g) => {
      g.rect(bodyX, 0, bodyW, h).fill(color);
      g.rect(bodyX + bodyW - edge, 0, edge, h).fill(dark);
      for (let i = 0; i < BARK_LINES; i++) {
        g.rect(bodyX + Math.floor(rand() * Math.max(1, bodyW - 2)), Math.floor(rand() * Math.max(1, h - 3)), 1, 2).fill(dark);
      }
      if (flare > 0) {
        const flareHeight = flare * 2;
        g.poly([0, h, bodyX, h - flareHeight, bodyX, h]).fill(color);
        g.poly([w, h, w - flare, h - flareHeight, w - flare, h]).fill(dark);
      }
    });
  }

  private _canopy(
    visual: TreeVisualDefinition,
    state: Exclude<TreeTextureState, 'withered'>,
    size: { width: number; height: number },
    rand: () => number,
  ): Texture {
    const { width: w, height: h } = size;
    const base = visual.canopy.baseColor;
    const shade = lerpColor(base, 0x000000, SHADE_AMOUNT);
    const light = lerpColor(base, 0xffffff, LIGHT_AMOUNT);
    const { count, radius } = CANOPY_BLOBS[state];
    const unit = visual.canopy.shape === 'round' ? Math.min(w, h) : undefined;
    const rx = (unit ?? w) * radius;
    const ry = (unit ?? h) * radius;

    const blobs = [{ x: w / 2, y: h / 2 }];
    const ring = Math.max(1, count - 1);
    const turn = rand() * FULL_TURN;
    for (let i = 0; i < ring; i++) {
      const angle = turn + (i * FULL_TURN) / ring;
      blobs.push({ x: w / 2 + Math.cos(angle) * w * BLOB_RING.x, y: h / 2 + Math.sin(angle) * h * BLOB_RING.y });
    }

    return this._draw(w, h, (g) => {
      blobs.forEach((b) => g.ellipse(b.x + 1, b.y + 1, rx, ry).fill(shade));
      blobs.forEach((b) => g.ellipse(b.x, b.y, rx, ry).fill(base));
      blobs.forEach((b) => g.ellipse(b.x - rx * 0.3, b.y - ry * 0.3, rx * 0.5, ry * 0.5).fill(light));
      for (let i = 0; i < LEAF_DETAIL_PIXELS; i++) {
        const b = blobs[Math.floor(rand() * blobs.length)];
        g.rect(Math.floor(b.x + (rand() - 0.5) * rx), Math.floor(b.y + (rand() - 0.5) * ry), 1, 1).fill(rand() < 0.5 ? light : shade);
      }
    });
  }

  /** Bare branches only: a trunk, a few forks and dry leaf dots, no canopy mass. */
  private _withered(box: { width: number; height: number }, rand: () => number): Texture {
    const { width: w, height: h } = box;
    const trunkW = Math.max(2, Math.round(w * 0.12));
    const forks: [number, number][] = [
      [0.2, 0.12],
      [0.8, 0.15],
      [0.45, 0.02],
      [0.65, 0.3],
    ];
    return this._draw(w, h, (g) => {
      g.rect(w / 2 - trunkW / 2, h * 0.45, trunkW, h * 0.55).fill(WITHERED_BARK);
      forks.forEach(([fx, fy]) => {
        g.moveTo(w / 2, h * 0.5).lineTo(w * fx, h * fy).stroke({ width: Math.max(1, trunkW / 2), color: WITHERED_BARK });
      });
      const leaves = 3 + Math.floor(rand() * 3);
      for (let i = 0; i < leaves; i++) {
        const [fx, fy] = forks[Math.floor(rand() * forks.length)];
        g.circle(w * fx + (rand() - 0.5) * 3, h * fy + (rand() - 0.5) * 3, 1).fill(DRY_LEAF);
      }
    });
  }

  private _apple(color: number, ripeness: Ripeness): Texture {
    const d = Math.max(MIN_APPLE_PX, Math.round(this._config.tileSize * this._config.tree.appleSizeByRipeness[ripeness]));
    const dark = lerpColor(color, 0x000000, SHADE_AMOUNT);
    const radius = (d - 1) / 2;
    const cx = d / 2;
    const cy = 1 + radius;
    return this._draw(d, d, (g) => {
      g.circle(cx, cy, radius).fill(dark);
      g.circle(cx - d * 0.08, cy - d * 0.08, radius * 0.85).fill(color);
      g.rect(Math.round(d * 0.25), Math.round(d * 0.3), 1, 1).fill(APPLE_HIGHLIGHT);
      g.rect(Math.floor(cx), 0, 1, 1).fill(APPLE_STEM);
      if (ripeness === 'ripe') g.rect(Math.floor(cx) + 1, 0, 1, 1).fill(APPLE_LEAF);
    });
  }

  private _fallenApple(color: number): Texture {
    const d = Math.max(MIN_APPLE_PX, Math.round(this._config.tileSize * this._config.tree.appleSizeByRipeness.ripe));
    const h = Math.max(2, Math.round(d * FALLEN_FLATTEN));
    return this._draw(d, h, (g) => {
      g.ellipse(d / 2, h / 2, d / 2, h / 2).fill(lerpColor(color, 0x000000, SHADE_AMOUNT));
      g.ellipse(d / 2 - 0.5, h / 2 - 0.5, d / 2 - 1, h / 2 - 1).fill(color);
    });
  }
}
