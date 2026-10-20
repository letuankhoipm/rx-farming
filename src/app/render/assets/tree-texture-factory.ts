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

const STEM_TAPER_PX = 2;
const STEM_RINGS = 6;
const STEM_STREAKS = 4;
const STEM_STREAK = 0x6b5a2e;
/** Leaves per growth state for the `fronds` canopy (capped by the data's `fronds.count`). */
const FRONDS_BY_STATE: Record<Exclude<TreeTextureState, 'withered'>, number> = { sapling: 3, young: 5, mature: Number.POSITIVE_INFINITY };
const FROND_SPREAD = (80 * Math.PI) / 180;
const FROND_WIDTH_FRACTION = 0.14;
const FROND_OUTLINE_AMOUNT = 0.55;
/** Fan origin as a fraction of the canopy texture height (counted from the top). */
const FROND_ORIGIN_HEIGHT = 0.8;
const FROND_REACH = 0.94;
const CRESCENT_WIDTH = 1.5;
const CRESCENT_HEIGHT = 1.1;
const MIN_CRESCENT_PX = 6;

type TextureSize = { width: number; height: number };

const STAKE = 0x9b7b4a;
const VINE_BENDS = 5;
/** Dome centre height as a fraction of the canopy texture height (from the top), and its radii as fractions of w / h. */
const BUSH_CENTRE_HEIGHT = 0.62;
const BUSH_DOME = { x: 0.42, y: 0.4 };
const BUSH_LEAF_FRACTION = 0.17;
const BUSH_LEAF_FLATTEN = 0.72;
/** Leaves hang a little lower than the dome centre so the mound sits flat on the ground. */
const BUSH_LOWER_HALF = 0.9;
const BUSH_LEAVES: Record<Exclude<TreeTextureState, 'withered'>, number> = { sapling: 5, young: 11, mature: 20 };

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
        add(treeTrunkKey(visual.keyPrefix, state), this._witheredTexture(visual, geometry.box, rand));
        return;
      }
      add(treeTrunkKey(visual.keyPrefix, state), this._trunkTexture(visual, state, geometry.trunk, rand));
      add(treeCanopyKey(visual.keyPrefix, state), this._canopyTexture(visual, state, geometry.canopy, rand));
    });

    if (visual.fruit) {
      const { fruitId, ripeness, shape } = visual.fruit;
      const draw = shape === 'crescent' ? this._crescent.bind(this) : this._apple.bind(this);
      RIPENESS_LEVELS.forEach((level) => add(fruitKey(fruitId, level), draw(ripeness[level], level)));
      add(fruitKey(fruitId, 'fallen'), shape === 'crescent' ? this._fallenCrescent(ripeness.ripe) : this._fallenApple(ripeness.ripe));
    }
  }

  private _trunkTexture(visual: TreeVisualDefinition, state: Exclude<TreeTextureState, 'withered'>, size: TextureSize, rand: () => number): Texture {
    switch (visual.trunk.style) {
      case 'stem':
        return this._stem(visual, size, rand);
      case 'vine':
        return this._vine(visual, size);
      default:
        return this._trunk(visual, state, size, rand);
    }
  }

  private _canopyTexture(visual: TreeVisualDefinition, state: Exclude<TreeTextureState, 'withered'>, size: TextureSize, rand: () => number): Texture {
    switch (visual.canopy.shape) {
      case 'fronds':
        return this._fronds(visual, state, size);
      case 'bush':
        return this._bush(visual, state, size, rand);
      default:
        return this._canopy(visual, state, size, rand);
    }
  }

  private _witheredTexture(visual: TreeVisualDefinition, box: TextureSize, rand: () => number): Texture {
    switch (visual.trunk.style) {
      case 'stem':
        return this._witheredStem(box, rand);
      case 'vine':
        return this._witheredBush(box, rand);
      default:
        return this._withered(box, rand);
    }
  }

  /** Thin vine zig-zagging up a wooden stake (tomato-like). */
  private _vine(visual: TreeVisualDefinition, size: TextureSize): Texture {
    const { width: w, height: h } = size;
    const stakeW = Math.max(1, Math.round(w * 0.3));
    const stakeX = Math.round(w / 2 - stakeW / 2);
    const vineW = Math.max(1, Math.round(w * 0.22));
    const reach = Math.max(1, w * 0.3);
    const points = Array.from({ length: VINE_BENDS + 1 }, (_, i) => ({ x: w / 2 + (i % 2 === 0 ? -reach : reach), y: h - (i * h) / VINE_BENDS }));
    return this._draw(w, h, (g) => {
      g.rect(stakeX, 0, stakeW, h).fill(STAKE);
      g.rect(stakeX + stakeW - 1, 0, 1, h).fill(lerpColor(STAKE, 0x000000, SHADE_AMOUNT));
      g.moveTo(points[0].x, points[0].y);
      points.slice(1).forEach((p) => g.lineTo(p.x, p.y));
      g.stroke({ width: vineW, color: visual.trunk.color, cap: 'round', join: 'round' });
    });
  }

  /** Low dome of many small, outlined leaves (tomato-like); fuller with each growth state. */
  private _bush(visual: TreeVisualDefinition, state: Exclude<TreeTextureState, 'withered'>, size: TextureSize, rand: () => number): Texture {
    const { width: w, height: h } = size;
    const base = visual.canopy.baseColor;
    const shade = lerpColor(base, 0x000000, SHADE_AMOUNT);
    const outline = lerpColor(base, 0x000000, FROND_OUTLINE_AMOUNT);
    const light = lerpColor(base, 0xffffff, LIGHT_AMOUNT);
    const dome = { x: w / 2, y: h * BUSH_CENTRE_HEIGHT, rx: w * BUSH_DOME.x, ry: h * BUSH_DOME.y };
    const rx = Math.max(2, w * BUSH_LEAF_FRACTION);
    const ry = rx * BUSH_LEAF_FLATTEN;

    const leaves = Array.from({ length: BUSH_LEAVES[state] }, () => {
      const angle = rand() * FULL_TURN;
      const reach = Math.sqrt(rand());
      return { x: dome.x + Math.cos(angle) * dome.rx * reach, y: dome.y + Math.sin(angle) * dome.ry * reach * BUSH_LOWER_HALF };
    }).sort((a, b) => a.y - b.y);

    return this._draw(w, h, (g) => {
      g.ellipse(dome.x, dome.y, dome.rx, dome.ry).fill(outline);
      leaves.forEach((l) => g.ellipse(l.x + 1, l.y + 1, rx + 1, ry + 1).fill(outline));
      leaves.forEach((l) => g.ellipse(l.x, l.y + 1, rx, ry).fill(shade));
      leaves.forEach((l) => g.ellipse(l.x, l.y, rx, ry).fill(base));
      leaves.forEach((l) => g.ellipse(l.x - rx * 0.25, l.y - ry * 0.3, rx * 0.45, ry * 0.4).fill(light));
    });
  }

  /** Dead stake and vine with a few brown, drooping leaves. */
  private _witheredBush(box: TextureSize, rand: () => number): Texture {
    const { width: w, height: h } = box;
    const stakeW = Math.max(1, Math.round(w * 0.12));
    return this._draw(w, h, (g) => {
      g.rect(w / 2 - stakeW / 2, h * 0.2, stakeW, h * 0.8).fill(STAKE);
      const leaves = 4 + Math.floor(rand() * 3);
      for (let i = 0; i < leaves; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const y = h * (0.3 + rand() * 0.5);
        g.moveTo(w / 2, y)
          .quadraticCurveTo(w / 2 + side * w * 0.2, y - 1, w / 2 + side * w * (0.25 + rand() * 0.15), y + h * 0.12)
          .stroke({ width: Math.max(1, stakeW), color: DRY_LEAF, cap: 'round' });
      }
    });
  }

  /** Smooth, slightly tapered pseudo-stem with growth rings and a shaded side (banana-like). */
  private _stem(visual: TreeVisualDefinition, size: { width: number; height: number }, rand: () => number): Texture {
    const { width: w, height: h } = size;
    const color = visual.trunk.color;
    const dark = lerpColor(color, 0x000000, SHADE_AMOUNT);
    const light = lerpColor(color, 0xffffff, LIGHT_AMOUNT);
    const topInset = Math.min(Math.floor(w / 4), STEM_TAPER_PX);
    const ringGap = Math.max(3, Math.round(h / STEM_RINGS));
    return this._draw(w, h, (g) => {
      g.poly([topInset, 0, w - topInset, 0, w, h, 0, h]).fill(color);
      g.poly([w - Math.max(1, Math.round(w * 0.3)), 0, w - topInset, 0, w, h, w - Math.max(1, Math.round(w * 0.3)), h]).fill(dark);
      g.rect(Math.max(1, Math.round(w * 0.2)), 0, 1, h).fill(light);
      for (let y = ringGap; y < h - 1; y += ringGap) g.rect(0, y, w, 1).fill(dark);
      for (let i = 0; i < STEM_STREAKS; i++) {
        g.rect(Math.floor(rand() * Math.max(1, w - 2)), Math.floor(rand() * Math.max(1, h - 3)), 1, 2).fill(STEM_STREAK);
      }
    });
  }

  /**
   * Fan of long arching leaves rising from the stem top and drooping at the tips. The fan origin is near the
   * texture bottom so the canopy anchor lands on the stem top.
   */
  private _fronds(visual: TreeVisualDefinition, state: Exclude<TreeTextureState, 'withered'>, size: { width: number; height: number }): Texture {
    const { width: w, height: h } = size;
    const base = visual.canopy.baseColor;
    const shade = lerpColor(base, 0x000000, SHADE_AMOUNT);
    const light = lerpColor(base, 0xffffff, LIGHT_AMOUNT);
    const { count, droop } = visual.canopy.fronds;
    const fronds = Math.min(count, FRONDS_BY_STATE[state]);
    const bladeWidth = Math.max(2, Math.round(w * FROND_WIDTH_FRACTION));
    const origin = { x: w / 2, y: h * FROND_ORIGIN_HEIGHT };
    const reachX = (w / 2) * FROND_REACH;
    const reachY = origin.y * FROND_REACH;
    const outline = lerpColor(base, 0x000000, FROND_OUTLINE_AMOUNT);
    const clamp = (value: number, max: number) => Math.min(Math.max(value, bladeWidth / 2 + 1), max - bladeWidth / 2 - 1);

    const angles = Array.from({ length: fronds }, (_, i) => (fronds === 1 ? 0 : (-1 + (2 * i) / (fronds - 1)) * FROND_SPREAD));
    const outerFirst = [...angles].sort((a, b) => Math.abs(b) - Math.abs(a));

    return this._draw(w, h, (g) => {
      outerFirst.forEach((angle) => {
        const sin = Math.sin(angle);
        const cos = Math.cos(angle);
        const control = { x: clamp(origin.x + sin * reachX * 0.5, w), y: clamp(origin.y - cos * reachY * 0.75, h) };
        const tip = {
          x: clamp(origin.x + sin * reachX, w),
          y: clamp(control.y + droop * reachY * (0.25 + 0.6 * Math.abs(sin)), h),
        };
        const stroke = (dy: number, width: number, color: number) =>
          g
            .moveTo(origin.x, origin.y + dy)
            .quadraticCurveTo(control.x, control.y + dy, tip.x, tip.y + dy)
            .stroke({ width, color, cap: 'round', join: 'round' });
        stroke(0, bladeWidth + 2, outline);
        stroke(1, bladeWidth, shade);
        stroke(0, bladeWidth - 1, base);
        stroke(-Math.max(1, bladeWidth / 4), Math.max(1, bladeWidth / 4), light);
      });
    });
  }

  /** Dead pseudo-stem with a few brown, hanging leaves. */
  private _witheredStem(box: { width: number; height: number }, rand: () => number): Texture {
    const { width: w, height: h } = box;
    const stemW = Math.max(2, Math.round(w * 0.14));
    const topY = h * 0.35;
    return this._draw(w, h, (g) => {
      g.rect(w / 2 - stemW / 2, topY, stemW, h - topY).fill(WITHERED_BARK);
      const leaves = 3 + Math.floor(rand() * 2);
      for (let i = 0; i < leaves; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const reach = w * (0.28 + rand() * 0.18);
        g.moveTo(w / 2, topY)
          .quadraticCurveTo(w / 2 + side * reach * 0.6, topY - h * 0.08, w / 2 + side * reach, topY + h * (0.15 + rand() * 0.15))
          .stroke({ width: Math.max(1, stemW / 2), color: DRY_LEAF, cap: 'round' });
      }
    });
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

  /** Curved finger fruit (banana): a thick arc, stem end up, with a dark tip. */
  private _crescent(color: number, ripeness: Ripeness): Texture {
    const d = Math.max(MIN_APPLE_PX, Math.round(this._config.tileSize * this._config.tree.appleSizeByRipeness[ripeness]));
    const { w, h } = this._crescentBox(d);
    return this._draw(w, h, (g) => this._paintCrescent(g, w, h, color, true));
  }

  private _fallenCrescent(color: number): Texture {
    const d = Math.max(MIN_APPLE_PX, Math.round(this._config.tileSize * this._config.tree.appleSizeByRipeness.ripe));
    const { w, h } = this._crescentBox(d);
    return this._draw(w, h, (g) => this._paintCrescent(g, w, h, color, false));
  }

  private _crescentBox(d: number): { w: number; h: number } {
    return { w: Math.max(MIN_CRESCENT_PX, Math.round(d * CRESCENT_WIDTH)), h: Math.max(MIN_CRESCENT_PX - 1, Math.round(d * CRESCENT_HEIGHT)) };
  }

  /** `hanging` bends the arc downward like a fruit on the bunch; otherwise it lies flat on the ground. */
  private _paintCrescent(g: Graphics, w: number, h: number, color: number, hanging: boolean): void {
    const dark = lerpColor(color, 0x000000, SHADE_AMOUNT);
    const light = lerpColor(color, 0xffffff, LIGHT_AMOUNT);
    const thickness = Math.max(2, Math.round(h * 0.45));
    const startY = hanging ? h * 0.3 : h * 0.5;
    const endY = hanging ? h * 0.2 : h * 0.5;
    const bend = hanging ? h * 1.05 : h * 0.9;
    const arc = (dy: number, width: number, tint: number) =>
      g
        .moveTo(w * 0.1, startY + dy)
        .quadraticCurveTo(w * 0.5, bend + dy, w * 0.92, endY + dy)
        .stroke({ width, color: tint, cap: 'round' });
    arc(1, thickness, dark);
    arc(0, thickness, color);
    arc(-Math.max(1, thickness / 3), 1, light);
    g.rect(Math.round(w * 0.9), Math.max(0, Math.round(endY - 1)), 1, 2).fill(APPLE_STEM);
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
