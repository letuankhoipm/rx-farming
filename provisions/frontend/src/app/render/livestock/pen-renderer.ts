import { PaintedSprite } from '@game-core/structures/house-painter';
import { AnimalAnimation, PenAlert } from '@livestock/model/livestock.types';
import { Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { PIXEL_OUTLINE } from '../assets/pixel-palette';
import { DepthLayer } from '../layers/depth-layer';
import { RenderContext } from '../layers/render-context';
import { advanceWander, shelterSpot, startWander, WanderState, Yard, yardOf } from './animal-motion.func';
import { ANIMAL_FRAME_COUNTS, ANIMAL_FRAME_MS, animalFrameKey, paintAnimal, paintPenIcon } from './animal-painter';
import { drawFenceRun, drawPenGround, paintShelter, SHELTER_TILE_TEXELS, shelterKey } from './pen-painter';
import { PenAnimalView, PenPreview, PenSource, PenView } from './pen-view';

export interface PenRendererDeps {
  ctx: RenderContext;
  source: PenSource;
  /** Upright things sorted by depth: animals, fences and shelters stand among the crops, trees and the house. */
  layer: DepthLayer;
  /** The flat plane skewed like the ground: the floor of each pen lies in it. */
  plane: Container;
  /** Above the upright things, never hidden by them: the signs. */
  signs: Container;
  /** The flat plane of the hover and selection: the footprint of a pen being placed. */
  overlay: Container;
  /** Turns a painted grid into a texture; the renderer owns the textures it makes. */
  bake: (sprite: PaintedSprite) => Texture;
  /** Registers a baked texture under its key, so an atlas frame of the same name can replace it. */
  register?: (key: string, texture: Texture) => void;
  appFont: () => string;
}

/** Fill of a pen being placed: green where it can go, red where it cannot (the colours of the house preview). */
export const PEN_PREVIEW_VALID = 0x4cd964;
export const PEN_PREVIEW_INVALID = 0xd4262c;

/** Size of one texel of an animal, as a part of a tile. */
const TEXELS_PER_TILE = 24;
const ALERT_ORDER: readonly PenAlert[] = ['sick', 'hungry', 'dirty', 'ready'];
const MAX_ICONS = 4;

/** A baked texture and where its anchor sits, as parts of its size; `height` in texels. */
interface Baked {
  texture: Texture;
  anchor: { x: number; y: number };
  height: number;
}

interface AnimalEntry {
  view: PenAnimalView;
  sprite: Sprite;
  bubble: Sprite | null;
  wander: WanderState;
  /** Offset of its frames, so animals of a pen do not step together. */
  phase: number;
}

interface PenEntry {
  view: PenView;
  geometry: string;
  yard: Yard;
  ground: Graphics;
  fences: Graphics[];
  shelter: Sprite;
  sign: Container;
  board: Graphics;
  label: Text;
  icons: Sprite[];
  signState: string;
  animals: Map<number, AnimalEntry>;
  visible: boolean;
}

function geometryOf(pen: PenView): string {
  const { wall, roof, trim } = pen.look;
  return `${pen.x},${pen.y},${pen.cols},${pen.rows},${pen.ground},${wall},${roof},${trim},${pen.level}`;
}

/**
 * Draws the pens of livestock farming: the floor flat on the ground, fences and the shelter standing among the crops, the
 * animals wandering in the yard (asleep by the shelter's door while sheltered from a storm), and a sign with the count and
 * up to four alerts. It only reads the `PenSource`; `sync` brings it up to date, `update` animates. With reduced motion (or
 * tweens off) the animals stand still on their first frame.
 */
export class PenRenderer {
  private readonly _pens = new Map<number, PenEntry>();
  private readonly _textures = new Map<string, Baked>();
  private readonly _preview = new Graphics();
  private _previewState: PenPreview | null = null;
  private _elapsedMs = 0;
  private _lastMs: number | null = null;

  constructor(private readonly _deps: PenRendererDeps) {
    this._preview.eventMode = 'none';
    this._preview.visible = false;
    _deps.overlay.addChild(this._preview);
  }

  public get penCount(): number {
    return this._pens.size;
  }

  /** The pen being placed, or `null`. */
  public get preview(): PenPreview | null {
    return this._previewState;
  }

  /** Colour of the footprint being placed, or `null` without one. */
  public get previewColor(): number | null {
    if (!this._previewState) return null;
    return this._previewState.valid ? PEN_PREVIEW_VALID : PEN_PREVIEW_INVALID;
  }

  public animalCount(penId: number): number {
    return this._pens.get(penId)?.animals.size ?? 0;
  }

  /** The text of a pen's sign (`count/capacity`), or `null` for an unknown pen. */
  public signText(penId: number): string | null {
    return this._pens.get(penId)?.label.text ?? null;
  }

  /** How many alert icons a pen's sign shows. */
  public signIconCount(penId: number): number {
    return this._pens.get(penId)?.icons.filter((icon) => icon.visible).length ?? 0;
  }

  /** Where an animal's feet are, in tiles, or `null`. */
  public animalTile(penId: number, animalId: number): { x: number; y: number } | null {
    const animal = this._pens.get(penId)?.animals.get(animalId);
    return animal ? { x: animal.wander.x, y: animal.wander.y } : null;
  }

  /** The sprite of an animal, for tests and debugging. */
  public animalSprite(penId: number, animalId: number): Sprite | null {
    return this._pens.get(penId)?.animals.get(animalId)?.sprite ?? null;
  }

  /** Builds, changes and removes pens and animals to match the source; animals keep their place in their wander. */
  public sync(): void {
    const views = this._deps.source.pens();
    const seen = new Set<number>();
    for (const view of views) {
      seen.add(view.id);
      const entry = this._pens.get(view.id);
      if (!entry) this._pens.set(view.id, this._createPen(view));
      else this._updatePen(entry, view);
    }
    for (const [id, entry] of this._pens) {
      if (!seen.has(id)) {
        this._destroyPen(entry);
        this._pens.delete(id);
      }
    }
    this._animate(0);
  }

  /** Rebuilds every pen from scratch: after the projection or the grid changed. */
  public rebuild(): void {
    for (const entry of this._pens.values()) this._destroyPen(entry);
    this._pens.clear();
    this.sync();
    this.setPreview(this._previewState);
  }

  /** Where the pens stand, as text: it changes only when a pen is built, moved, resized or removed. */
  public get footprintKey(): string {
    return [...this._pens.values()]
      .map(({ view }) => `${view.id}:${view.x},${view.y},${view.cols},${view.rows}`)
      .sort()
      .join('|');
  }

  /** Called each frame. */
  public update(elapsedMs: number): void {
    const dt = this._lastMs === null ? 0 : Math.max(0, Math.min(250, elapsedMs - this._lastMs));
    this._lastMs = elapsedMs;
    this._elapsedMs = elapsedMs;
    this._animate(dt);
  }

  /** Shows where a pen would go (green if it can, red if not), or hides it with `null`. */
  public setPreview(preview: PenPreview | null): void {
    this._previewState = preview;
    const g = this._preview;
    g.clear();
    if (!preview) {
      g.visible = false;
      return;
    }
    const size = this._deps.ctx.config.tileSize;
    const color = preview.valid ? PEN_PREVIEW_VALID : PEN_PREVIEW_INVALID;
    g.rect(preview.x * size, preview.y * size, preview.cols * size, preview.rows * size)
      .fill({ color, alpha: 0.38 })
      .stroke({ width: 4, color, alpha: 0.95 });
    g.visible = true;
  }

  /** Hides pens off screen and stops animating them. `view` is in screen px; `null` shows every pen. */
  public cull(view: Rectangle | null): void {
    for (const entry of this._pens.values()) {
      const visible = view === null || this._bounds(entry).intersects(view);
      if (visible === entry.visible) continue;
      entry.visible = visible;
      entry.ground.renderable = visible;
      entry.shelter.renderable = visible;
      entry.sign.renderable = visible;
      entry.fences.forEach((fence) => (fence.renderable = visible));
      for (const animal of entry.animals.values()) {
        animal.sprite.renderable = visible;
        if (animal.bubble) animal.bubble.renderable = visible;
      }
    }
  }

  public destroy(): void {
    for (const entry of this._pens.values()) this._destroyPen(entry);
    this._pens.clear();
    this._preview.destroy();
    // Textures registered with the provider are owned by it; the others are ours.
    if (!this._deps.register) for (const { texture } of this._textures.values()) if (texture !== Texture.WHITE) texture.destroy(true);
    this._textures.clear();
  }

  private get _motion(): boolean {
    return this._deps.ctx.tweens.enabled;
  }

  private get _texel(): number {
    return this._deps.ctx.config.tileSize / TEXELS_PER_TILE;
  }

  private _texture(key: string, paint: () => PaintedSprite): Baked {
    const found = this._textures.get(key);
    if (found) return found;
    const sprite = paint();
    const texture = this._deps.bake(sprite);
    const baked: Baked = {
      texture,
      anchor: { x: sprite.anchor.x / sprite.canvas.width, y: sprite.anchor.y / sprite.canvas.height },
      height: sprite.anchor.y,
    };
    this._textures.set(key, baked);
    this._deps.register?.(key, texture);
    return baked;
  }

  private _at(tx: number, ty: number): { x: number; y: number } {
    const size = this._deps.ctx.config.tileSize;
    return this._deps.ctx.projection.toScreen(tx * size, ty * size);
  }

  /** Draw order of something standing at `(tx, ty)` (continuous tiles), matched with the crops' `depth` of the tile. */
  private _depth(tx: number, ty: number): number {
    return this._deps.ctx.projection.depth(tx - 0.5, ty - 0.5);
  }

  private _createPen(view: PenView): PenEntry {
    const ground = new Graphics();
    ground.eventMode = 'none';
    this._deps.plane.addChild(ground);
    const shelter = new Sprite(Texture.EMPTY);
    shelter.eventMode = 'none';
    this._deps.layer.addChild(shelter);
    const sign = new Container();
    sign.eventMode = 'none';
    const board = new Graphics();
    const label = new Text({
      text: '',
      style: { fontFamily: this._deps.appFont(), fontSize: 14, fill: 0xfff6dc, stroke: { color: PIXEL_OUTLINE, width: 3 } },
    });
    label.anchor.set(0.5, 0.5);
    sign.addChild(board, label);
    this._deps.signs.addChild(sign);
    const entry: PenEntry = {
      view,
      geometry: '',
      yard: yardOf(view),
      ground,
      fences: [],
      shelter,
      sign,
      board,
      label,
      icons: [],
      signState: '',
      animals: new Map(),
      visible: true,
    };
    this._updatePen(entry, view);
    return entry;
  }

  private _updatePen(entry: PenEntry, view: PenView): void {
    entry.view = view;
    const geometry = geometryOf(view);
    if (geometry !== entry.geometry) {
      entry.geometry = geometry;
      entry.yard = yardOf(view);
      this._buildStatic(entry);
      entry.signState = '';
    }
    this._updateSign(entry);
    this._syncAnimals(entry);
  }

  /** The floor, fences, shelter and sign board: redrawn only when the pen moves, grows or changes level. */
  private _buildStatic(entry: PenEntry): void {
    const { view } = entry;
    const { ctx } = this._deps;
    const size = ctx.config.tileSize;
    entry.ground.clear();
    drawPenGround(entry.ground, view, size);

    entry.fences.forEach((fence) => fence.destroy());
    entry.fences = [];
    const { x, y, cols, rows } = view;
    const X = x + cols;
    const Y = y + rows;
    const shelterZ = ctx.projection.depth(x + 0.3, y + 0.3);
    const fence = (ax: number, ay: number, bx: number, by: number, zIndex: number) => {
      const g = new Graphics();
      g.eventMode = 'none';
      drawFenceRun(g, this._at(ax, ay), this._at(bx, by));
      g.zIndex = zIndex;
      this._deps.layer.addChild(g);
      entry.fences.push(g);
    };
    // A fence stands on a tile edge: the back runs sort behind the shelter and the yard, the front runs in front of the
    // yard but behind the first row of tiles outside the pen.
    for (let i = 0; i < cols; i++) {
      fence(x + i, y, x + i + 1, y, shelterZ - 0.1);
      fence(x + i, Y, x + i + 1, Y, ctx.projection.depth(x + i + 0.4, Y - 0.6));
    }
    for (let j = 0; j < rows; j++) {
      fence(x, y + j, x, y + j + 1, Math.min(shelterZ - 0.05, ctx.projection.depth(x - 0.35, y + j - 0.35)));
      fence(X, y + j, X, y + j + 1, ctx.projection.depth(X - 0.6, y + j + 0.4));
    }

    // Painted in 2.5D like the house and anchored as it is, on the top corner of the back row: its door faces the yard
    // (+y), the side the house's door faces.
    const painted = this._texture(shelterKey(view), () => paintShelter(view, { tileTexels: SHELTER_TILE_TEXELS }));
    const shelter = entry.shelter;
    shelter.texture = painted.texture;
    shelter.anchor.set(painted.anchor.x, painted.anchor.y);
    shelter.scale.set(size / SHELTER_TILE_TEXELS);
    const foot = this._at(x, y);
    shelter.position.set(foot.x, foot.y);
    shelter.zIndex = shelterZ;

    // The sign hangs above the middle of the shelter's roof, in the room the painting leaves over it.
    const top = foot.y - painted.height * shelter.scale.y;
    const middle = this._at(x + cols / 2, y + 0.5);
    entry.sign.position.set(middle.x, top + 16);
  }

  private _updateSign(entry: PenEntry): void {
    const { view } = entry;
    const alerts = ALERT_ORDER.filter((alert) => view.alerts.includes(alert)).slice(0, MAX_ICONS);
    const state = `${view.count}/${view.capacity}|${alerts.join(',')}`;
    if (state === entry.signState) return;
    entry.signState = state;
    entry.label.text = `${view.count}/${view.capacity}`;
    const iconPx = 18;
    const gap = 3;
    const labelW = Math.max(30, entry.label.width + 12);
    const iconsW = alerts.length ? alerts.length * iconPx + (alerts.length - 1) * gap + 8 : 0;
    const w = labelW + iconsW;
    const h = 24;
    const b = entry.board;
    b.clear();
    // Two posts and a plank board, in the pixel look of the fences.
    b.rect(-w / 2 + 6, -2, 4, 14).fill(PIXEL_OUTLINE);
    b.rect(w / 2 - 10, -2, 4, 14).fill(PIXEL_OUTLINE);
    b.roundRect(-w / 2, -h, w, h, 3).fill(0x8a5a34).stroke({ width: 2, color: PIXEL_OUTLINE });
    b.rect(-w / 2 + 2, -h + 2, w - 4, 3).fill({ color: 0xffffff, alpha: 0.18 });
    entry.label.position.set(-w / 2 + labelW / 2, -h / 2);

    entry.icons.forEach((icon) => icon.destroy());
    entry.icons = alerts.map((alert, i) => {
      const icon = new Sprite(this._texture(`livestock:icon:${alert}`, () => paintPenIcon(alert)).texture);
      icon.eventMode = 'none';
      icon.anchor.set(0, 0.5);
      icon.width = iconPx;
      icon.height = iconPx;
      icon.position.set(-w / 2 + labelW + i * (iconPx + gap), -h / 2);
      entry.sign.addChild(icon);
      return icon;
    });
  }

  private _syncAnimals(entry: PenEntry): void {
    const seen = new Set<number>();
    for (const view of entry.view.animals) {
      seen.add(view.id);
      const found = entry.animals.get(view.id);
      if (found) {
        found.view = view;
        continue;
      }
      const sprite = new Sprite(Texture.EMPTY);
      sprite.eventMode = 'none';
      sprite.renderable = entry.visible;
      this._deps.layer.addChild(sprite);
      entry.animals.set(view.id, { view, sprite, bubble: null, wander: startWander(entry.yard, view.id), phase: (view.id * 397) % 1000 });
    }
    for (const [id, animal] of entry.animals) {
      if (seen.has(id)) continue;
      animal.sprite.destroy();
      animal.bubble?.destroy();
      entry.animals.delete(id);
    }
  }

  private _animate(dtMs: number): void {
    const motion = this._motion;
    for (const entry of this._pens.values()) {
      if (!entry.visible && dtMs > 0) continue;
      const animals = [...entry.animals.values()];
      animals.forEach((animal, index) => this._pose(entry, animal, index, animals.length, motion ? dtMs : 0, motion));
    }
  }

  private _pose(entry: PenEntry, animal: AnimalEntry, index: number, count: number, dtMs: number, motion: boolean): void {
    const { view } = animal;
    const sheltered = entry.view.sheltered;
    const animation: AnimalAnimation = sheltered ? 'sleep' : view.animation;
    let tile: { x: number; y: number };
    if (sheltered) {
      tile = shelterSpot(entry.view, index, count);
    } else {
      animal.wander = advanceWander(animal.wander, entry.yard, view.id, dtMs, motion && animation === 'walk');
      tile = animal.wander;
    }
    const frames = ANIMAL_FRAME_COUNTS[animation];
    const frame = motion ? Math.floor((this._elapsedMs + animal.phase) / ANIMAL_FRAME_MS[animation]) % frames : 0;
    const key = animalFrameKey(view.look, animation, frame, view.fleece);
    const painted = this._texture(key, () => paintAnimal(view.look, animation, frame, view.fleece));
    const sprite = animal.sprite;
    if (sprite.texture !== painted.texture) {
      sprite.texture = painted.texture;
      sprite.anchor.set(painted.anchor.x, painted.anchor.y);
    }
    const scale = this._texel * Math.max(0.2, view.size) * (view.look.drawnSize || 1);
    sprite.scale.set(scale * animal.wander.facing, scale);
    const p = this._at(tile.x, tile.y);
    sprite.position.set(p.x, p.y);
    sprite.zIndex = this._depth(tile.x, tile.y);
    this._poseBubble(entry, animal, animation === 'ready' && !sheltered, p, sprite.height, motion);
  }

  /** A star over an animal whose product is ready, bobbing gently. */
  private _poseBubble(entry: PenEntry, animal: AnimalEntry, show: boolean, at: { x: number; y: number }, height: number, motion: boolean): void {
    if (!show) {
      if (animal.bubble) animal.bubble.visible = false;
      return;
    }
    if (!animal.bubble) {
      const bubble = new Sprite(this._texture('livestock:icon:ready', () => paintPenIcon('ready')).texture);
      bubble.eventMode = 'none';
      bubble.anchor.set(0.5, 1);
      bubble.width = 16;
      bubble.height = 16;
      bubble.renderable = entry.visible;
      this._deps.layer.addChild(bubble);
      animal.bubble = bubble;
    }
    const bob = motion ? Math.sin((this._elapsedMs + animal.phase) / 260) * 2 : 0;
    animal.bubble.visible = true;
    animal.bubble.position.set(at.x, at.y - Math.abs(height) - 4 + bob);
    animal.bubble.zIndex = animal.sprite.zIndex + 0.01;
  }

  /** Screen px box of a pen: its corners, the shelter and the sign above it. */
  private _bounds(entry: PenEntry): Rectangle {
    const { x, y, cols, rows } = entry.view;
    const corners = [this._at(x, y), this._at(x + cols, y), this._at(x, y + rows), this._at(x + cols, y + rows)];
    const shelter = entry.shelter;
    const top = shelter.position.y - shelter.anchor.y * Math.abs(shelter.height) - 50;
    const xs = corners.map((c) => c.x);
    const ys = [...corners.map((c) => c.y), top];
    const layer = this._deps.layer;
    const a = layer.toGlobal({ x: Math.min(...xs), y: Math.min(...ys) });
    const b = layer.toGlobal({ x: Math.max(...xs), y: Math.max(...ys) + 4 });
    return new Rectangle(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  }

  private _destroyPen(entry: PenEntry): void {
    entry.ground.destroy();
    entry.fences.forEach((fence) => fence.destroy());
    entry.shelter.destroy();
    entry.sign.destroy({ children: true });
    for (const animal of entry.animals.values()) {
      animal.sprite.destroy();
      animal.bubble?.destroy();
    }
    entry.animals.clear();
  }
}
