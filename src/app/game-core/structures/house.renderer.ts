import { Season } from '@farming/index';
import { RenderContext } from '@render/layers/render-context';
import { Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { HOUSE_SKINS } from './house.config';
import { HouseEntity, houseDepth, houseTextureKey, isHiddenByHouse } from './house.model';
import { HouseService } from './house.service';
import { HouseSpriteSet, paintHouse, PaintedSprite } from './house-painter';
import { TilePoint } from './structure.types';

export interface HouseRendererDeps {
  ctx: RenderContext;
  service: HouseService;
  /** Sorted upright sprites (`sortableChildren`): the house, its props, and later every actor. */
  layer: Container;
  /** The flat plane that is skewed like the ground: the yard and the path lie in it. */
  plane: Container;
  /** Turns a painted grid into a texture; the renderer owns the textures it makes. */
  bake: (sprite: PaintedSprite) => Texture;
  /** Registers a texture under a key, so an atlas frame of the same name replaces it. */
  register: (key: string, texture: Texture) => void;
  appFont: () => string;
}

const ROOF_TWEEN = 'house:roof';
const GLOW_TWEEN = 'house:glow';
const YARD_COLOR = 0xcdb98a;
const STONE_COLOR = 0xb8b2a2;
const STONE_EDGE = 0x8f8a7c;
const SHADOW_COLOR = 0x10200c;

/**
 * Draws the house: three layers (`base`, `glow` of the windows at night, `roof`) that fade or switch on their own, props
 * that sort by their own tile (mailbox, picket fence), the yard and path flat on the ground, and the chimney smoke. It
 * only reads the `HouseService`; it never changes the house. Textures are painted once per skin and replaced by atlas
 * frames of the same name (see `docs/house-sprites.md`).
 */
export class HouseRenderer {
  private readonly _sprites: Sprite[] = [];
  private readonly _ground = new Graphics();
  private _label: Text | null = null;
  private _roof: Sprite | null = null;
  private _glow: Sprite | null = null;
  private _smoke: Sprite | null = null;
  private _smokeKeys: string[] = [];
  private _skinBaked = new Set<string>();
  private _spriteSet: HouseSpriteSet | null = null;
  private _night = false;
  private _season: Season = 'spring';
  private _actors: readonly TilePoint[] = [];
  private _fadedOut = false;
  private _visible = true;

  constructor(private readonly _deps: HouseRendererDeps) {
    this._ground.eventMode = 'none';
    _deps.plane.addChild(this._ground);
  }

  public get spriteCount(): number {
    return this._sprites.length;
  }

  public get isVisible(): boolean {
    return this._visible;
  }

  /** Redraws everything from the service: at start, and whenever the house moves. */
  public build(): void {
    this._clear();
    const { service, ctx } = this._deps;
    const house = service.house;
    if (!house) return;
    this._drawGround(house);
    if (ctx.projection.mode !== 'isometric') {
      this._drawPlaceholder(house);
      return;
    }
    const set = this._ensureTextures(house);
    const { config } = service;
    const texel = config.texelPx;
    const size = ctx.config.tileSize;
    const depth = houseDepth(house);
    const at = (tx: number, ty: number) => ctx.projection.toScreen(tx * size, ty * size);
    const place = (sprite: PaintedSprite, key: string, tx: number, ty: number, zIndex: number): Sprite => {
      const s = new Sprite(ctx.textures.get(key));
      s.anchor.set(sprite.anchor.x / sprite.canvas.width, sprite.anchor.y / sprite.canvas.height);
      s.scale.set(texel);
      const p = at(tx, ty);
      s.position.set(p.x, p.y);
      s.zIndex = zIndex;
      s.eventMode = 'none';
      this._deps.layer.addChild(s);
      this._sprites.push(s);
      return s;
    };
    const key = (layer: string): string => houseTextureKey(config, house.skinId, layer);
    const { x: ox, y: oy } = house.origin;
    place(set.base, key('base'), ox, oy, depth);
    this._glow = place(set.glow, key('glow'), ox, oy, depth + 0.05);
    this._glow.alpha = 0;
    this._roof = place(set.roof, key('roof'), ox, oy, depth + 0.1);
    this._roof.alpha = this._fadedOut ? config.effects.roofFadeAlpha : 1;

    // Smoke: a sprite at the chimney whose texture steps through the frames.
    const origin = at(ox, oy);
    this._smokeKeys = set.smoke.map((_, i) => key(`smoke_${i}`));
    const top = set.chimneyTop;
    const smoke = new Sprite(ctx.textures.get(this._smokeKeys[0]));
    smoke.anchor.set(set.smoke[0].anchor.x / set.smoke[0].canvas.width, set.smoke[0].anchor.y / set.smoke[0].canvas.height);
    smoke.scale.set(texel);
    smoke.position.set(origin.x + (top.x - set.base.anchor.x) * texel, origin.y + (top.y - set.base.anchor.y) * texel);
    smoke.zIndex = depth + 0.15;
    smoke.eventMode = 'none';
    this._deps.layer.addChild(smoke);
    this._sprites.push(smoke);
    this._smoke = smoke;
    this._applySmoke();
    this._applyGlow(true);

    // Props: each sorts by its own tile, so a walker passes behind or in front of them.
    const { cols, rows } = house.footprint;
    const yardDepth = config.yardTiles.depth;
    const frontY = oy + rows + yardDepth;
    const doorCol = house.doorOffset.x;
    if (config.decor.picketFence && yardDepth > 0) {
      const margin = config.yardTiles.margin;
      for (let x = ox - margin; x < ox + cols + margin; x++) {
        if (x - ox === doorCol) continue;
        place(set.fenceX, key('fence_x'), x, frontY, x + 0.5 + frontY);
      }
      for (let y = oy + rows; y < frontY; y++) {
        place(set.fenceY, key('fence_y'), ox - margin, y, ox - margin + y + 0.5);
        place(set.fenceY, key('fence_y'), ox + cols + margin, y, ox + cols + margin + y + 0.5);
      }
    }
    if (config.decor.mailbox) {
      const mx = ox + doorCol + 1.3;
      const my = frontY + 0.35;
      place(set.mailbox, key('mailbox'), mx, my, mx + my);
    }
    this.cull(null);
  }

  /** Night makes the windows glow. */
  public setNight(night: boolean): void {
    if (this._night === night) return;
    this._night = night;
    this._applyGlow(false);
  }

  /** Smoke is thicker in winter. */
  public setSeason(season: Season): void {
    this._season = season;
    this._applySmoke();
  }

  /** The roof fades while an actor stands where it hides them. */
  public setActors(tiles: readonly TilePoint[]): void {
    this._actors = tiles;
    const house = this._deps.service.house;
    if (!house || !this._roof) return;
    const { config } = this._deps.service;
    const heightTiles = (config.wallHeight + config.roofHeight + 24) / (this._deps.ctx.config.tileSize / config.texelPx);
    const hidden = tiles.some((tile) => isHiddenByHouse(house, tile, heightTiles));
    if (hidden === this._fadedOut) return;
    this._fadedOut = hidden;
    const roof = this._roof;
    const { roofFadeAlpha, roofFadeMs } = config.effects;
    const from = roof.alpha;
    const to = hidden ? roofFadeAlpha : 1;
    this._deps.ctx.tweens.start(ROOF_TWEEN, roofFadeMs, (v) => {
      if (!roof.destroyed) roof.alpha = from + (to - from) * v;
    });
  }

  /** Called each frame while the house is on screen. */
  public update(elapsedMs: number): void {
    if (!this._smoke || !this._visible || !this._smoke.visible) return;
    const frames = this._smokeKeys.length;
    const frame = Math.floor(elapsedMs / this._deps.service.config.effects.smokeFrameMs) % frames;
    const texture = this._deps.ctx.textures.get(this._smokeKeys[frame]);
    if (this._smoke.texture !== texture) this._smoke.texture = texture;
  }

  /** Hides the house (and stops animating it) while it is off screen. `view` is in screen px; `null` shows it. */
  public cull(view: Rectangle | null): void {
    const base = this._sprites[0];
    if (!base) return;
    const visible = view === null || this._bounds().intersects(view);
    if (visible === this._visible && view !== null) return;
    this._visible = visible;
    for (const sprite of this._sprites) sprite.renderable = visible;
  }

  public destroy(): void {
    this._deps.ctx.tweens.cancel(ROOF_TWEEN);
    this._deps.ctx.tweens.cancel(GLOW_TWEEN);
    this._clear();
    this._ground.destroy();
  }

  private _bounds(): Rectangle {
    // Union of the main sprites in screen space: the roof and the base cover the whole house.
    const a = this._sprites[0].getBounds().rectangle;
    const b = (this._roof ?? this._sprites[0]).getBounds().rectangle;
    const x0 = Math.min(a.x, b.x);
    const y0 = Math.min(a.y, b.y);
    return new Rectangle(x0, y0, Math.max(a.right, b.right) - x0, Math.max(a.bottom, b.bottom) - y0);
  }

  private _clear(): void {
    this._deps.ctx.tweens.cancel(ROOF_TWEEN);
    this._deps.ctx.tweens.cancel(GLOW_TWEEN);
    for (const sprite of this._sprites) sprite.destroy();
    this._sprites.length = 0;
    this._label?.destroy();
    this._label = null;
    this._roof = this._glow = this._smoke = null;
    this._ground.clear();
  }

  /** Paints the textures of the skin the first time it is needed and registers them. */
  private _ensureTextures(house: HouseEntity): HouseSpriteSet {
    const { service, ctx, bake, register } = this._deps;
    const { config } = service;
    if (this._spriteSet && this._skinBaked.has(house.skinId)) return this._spriteSet;
    const skin = HOUSE_SKINS[house.skinId] ?? HOUSE_SKINS[config.skinId] ?? HOUSE_SKINS['farmhouse'];
    const set = paintHouse({
      footprint: house.footprint,
      doorOffset: house.doorOffset,
      skin,
      tileTexels: ctx.config.tileSize / config.texelPx,
      wallHeight: config.wallHeight,
      roofHeight: config.roofHeight,
      decor: config.decor,
      smokeFrames: config.effects.smokeFrames,
    });
    const reg = (name: string, sprite: PaintedSprite) => register(houseTextureKey(config, house.skinId, name), bake(sprite));
    reg('base', set.base);
    reg('glow', set.glow);
    reg('roof', set.roof);
    reg('mailbox', set.mailbox);
    reg('fence_x', set.fenceX);
    reg('fence_y', set.fenceY);
    set.smoke.forEach((frame, i) => reg(`smoke_${i}`, frame));
    this._skinBaked.add(house.skinId);
    this._spriteSet = set;
    return set;
  }

  private _applyGlow(instant: boolean): void {
    const glow = this._glow;
    if (!glow) return;
    const on = this._night && this._deps.service.config.effects.nightWindows;
    const from = glow.alpha;
    const to = on ? 1 : 0;
    if (instant) {
      glow.alpha = to;
      return;
    }
    this._deps.ctx.tweens.start(GLOW_TWEEN, 600, (v) => {
      if (!glow.destroyed) glow.alpha = from + (to - from) * v;
    });
  }

  private _applySmoke(): void {
    const smoke = this._smoke;
    if (!smoke) return;
    const { effects } = this._deps.service.config;
    const strength = effects.chimneySmoke ? effects.smokeBySeason[this._season] ?? 0 : 0;
    smoke.visible = strength > 0;
    smoke.alpha = Math.min(1, 0.45 + 0.55 * strength);
    smoke.scale.set(this._deps.service.config.texelPx * (0.8 + 0.4 * strength));
  }

  /** The yard, the stepping stones of the path and a soft shadow under the house, flat on the ground plane. */
  private _drawGround(house: HouseEntity): void {
    const { ctx, service } = this._deps;
    const size = ctx.config.tileSize;
    const g = this._ground;
    const { x: ox, y: oy } = house.origin;
    const { cols, rows } = house.footprint;
    g.rect(ox * size - 6, oy * size - 6, cols * size + 12, rows * size + 12).fill({ color: SHADOW_COLOR, alpha: 0.18 });
    for (const tile of service.tiles) {
      if (tile.state === 'yard') g.rect(tile.x * size, tile.y * size, size, size).fill({ color: YARD_COLOR, alpha: 0.3 });
    }
    if (service.config.decor.stonePath) {
      const x = ox + house.doorOffset.x;
      for (let y = oy + rows; y < oy + rows + service.config.yardTiles.depth; y++) {
        for (const [dx, dy, w, h] of [[14, 6, 34, 22], [18, 34, 30, 22]]) {
          g.roundRect(x * size + dx, y * size + dy, w, h, 6).fill(STONE_COLOR).stroke({ width: 2, color: STONE_EDGE });
        }
      }
    }
  }

  /** Flat view: a coloured block the size of the footprint with a caption, until real art is used. */
  private _drawPlaceholder(house: HouseEntity): void {
    const { ctx, service, appFont } = this._deps;
    const size = ctx.config.tileSize;
    const { x, y } = house.origin;
    this._ground.rect(x * size, y * size, house.footprint.cols * size, house.footprint.rows * size).fill({ color: 0xb98a55, alpha: 0.9 }).stroke({ width: 3, color: 0x141824 });
    const label = new Text({ text: `${house.id} ${house.footprint.cols}x${house.footprint.rows}`, style: { fontFamily: appFont(), fontSize: 16, fill: 0xffffff, stroke: { color: 0x141824, width: 4 } } });
    label.position.set(x * size + 6, y * size + 6);
    this._deps.plane.addChild(label);
    this._label = label;
    void service;
  }
}
