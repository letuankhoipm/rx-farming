import { Season, SeasonBlend, hasSoil } from '@farming/index';
import { AlphaFilter, Container, Graphics, Sprite } from 'pixi.js';
import { bankTextureKey, decorFor, decorKey, DecorSpec, pathTextureKey, tileKey } from '../assets/decor.func';
import { seasonKey } from '../assets/season-look.func';
import { grassVariant } from '@core/graphics/seeded-random.func';
import { RenderContext } from '../core/render-context';

const BORDER_COLOR = 0x2f6b1f;
const BORDER_WIDTH = 2;
const FADE_KEY = 'season:ground';

/**
 * Static grass, the split-stone paths between blocks of land, decor and the field's front bank, placed upright at
 * projected positions (the art is already drawn for the view mode). Not baked with `cacheAsTexture`: a bake has the screen's resolution, which would blur the texels that
 * trees keep crisp. Decor is kept by tile so it can be hidden when its tile is tilled.
 */
export class GroundRenderer {
  private readonly _decor = new Map<string, { sprite: Sprite; spec: DecorSpec }>();
  /** Grass and banks, with their key before the season is added. */
  private _tiles: { sprite: Sprite; key: string }[] = [];
  private _season: Season = 'spring';
  private _blend: SeasonBlend = { from: 'spring', to: 'summer', t: 0 };
  /** The lawn of the season that is coming, over the present one; only there during a change. */
  private _over: { layer: Container; fade: AlphaFilter; season: Season } | null = null;

  /**
   * `paved`: tiles laid with the stone of the paths besides the paths between blocks (the forecourt of the house). It is
   * read on every `build`, so a build after the house moves repaves.
   */
  constructor(
    private readonly _ground: Container,
    private readonly _decorLayer: Container,
    private readonly _ctx: RenderContext,
    private readonly _paved: (x: number, y: number) => boolean = () => false,
  ) {}

  public get decorCount(): number {
    return this._decor.size;
  }

  public get season(): Season {
    return this._season;
  }

  /** How far the next season's lawn shows through, 0..1. */
  public get turned(): number {
    return this._over?.fade.alpha ?? 0;
  }

  public build(): void {
    this.clear();
    const { config, state, textures, projection } = this._ctx;
    const size = config.tileSize;
    this._season = this._blend.from;
    this._tiles = this._lay(this._ground, this._season);

    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const spec = this._isPath(x, y) ? null : decorFor(config.worldSeed, x, y, config);
        if (!spec) continue;
        const sprite = new Sprite(textures.get(this._decorKey(spec)));
        sprite.cullable = true;
        const foot = projection.toScreen((x + spec.offsetX) * size, (y + spec.offsetY) * size);
        sprite.anchor.set(0.5, 1);
        sprite.position.set(foot.x, foot.y);
        this._decorLayer.addChild(sprite);
        this._decor.set(tileKey(x, y), { sprite, spec });
        this.reconcile(x, y);
      }
    }

    if (config.gridBorder) {
      const right = state.width * size;
      const bottom = state.height * size;
      const border = new Graphics()
        .poly([projection.toScreen(0, 0), projection.toScreen(right, 0), projection.toScreen(right, bottom), projection.toScreen(0, bottom)])
        .stroke({ width: BORDER_WIDTH, color: BORDER_COLOR });
      this._ground.addChild(border);
    }
    if (this._blend.t > 0) this._fadeTo(this._blend.to, this._blend.t);
  }

  /** Turns the lawn toward a mix of two seasons: the coming one fades in over the present one. */
  public setSeason(blend: SeasonBlend): void {
    this._blend = blend;
    // Before the field is built there is nothing to turn.
    if (this._tiles.length === 0) return;
    const { from, to, t } = blend;
    const { tweens } = this._ctx;
    tweens.complete(FADE_KEY);
    const turnOn = () => {
      if (t > 0) this._fadeTo(to, t);
      else if (this._over) this._fadeTo(this._over.season, 0, () => this._dropOver());
    };
    if (from === this._season) {
      turnOn();
      return;
    }
    this._fadeTo(from, 1, () => {
      this._season = from;
      this._retexture();
      this._dropOver();
      turnOn();
    });
  }

  /** Decor is visible only while the tile is untilled, and flowers only in the seasons that have them. */
  public reconcile(x: number, y: number): void {
    const decor = this._decor.get(tileKey(x, y));
    if (!decor) return;
    const { flowers } = this._ctx.config.season.looks[this._season].ground;
    decor.sprite.visible = !hasSoil(this._ctx.state.getPlot(x, y)) && (flowers || decor.spec.kind !== 'flower');
  }

  public clear(): void {
    this._ctx.tweens.cancel(FADE_KEY);
    this._dropOver();
    this._tiles = [];
    this._ground.removeChildren().forEach((child) => child.destroy());
    this._decorLayer.removeChildren().forEach((child) => child.destroy());
    this._decor.clear();
  }

  private _fadeTo(season: Season, alpha: number, onDone?: () => void): void {
    if (this._over?.season !== season) {
      this._dropOver();
      const layer = new Container();
      // As one picture: faded sprite by sprite, the overlapping edges of the tiles would show.
      const fade = new AlphaFilter({ alpha: 0 });
      fade.resolution = 'inherit';
      layer.filters = [fade];
      this._lay(layer, season);
      this._ground.addChild(layer);
      this._over = { layer, fade, season };
    }
    const { fade } = this._over!;
    const start = fade.alpha;
    this._ctx.tweens.start(FADE_KEY, this._ctx.config.season.fadeMs, (v) => (fade.alpha = start + (alpha - start) * v), undefined, onDone);
  }

  private _dropOver(): void {
    if (!this._over) return;
    this._over.layer.destroy({ children: true });
    this._over.fade.destroy();
    this._over = null;
  }

  private _retexture(): void {
    const { textures } = this._ctx;
    this._tiles.forEach(({ sprite, key }) => (sprite.texture = textures.get(seasonKey(key, this._season))));
    this._decor.forEach(({ sprite, spec }, key) => {
      sprite.texture = textures.get(this._decorKey(spec));
      const [x, y] = key.split(',').map(Number);
      this.reconcile(x, y);
    });
  }

  private _decorKey(spec: DecorSpec): string {
    return spec.kind === 'tuft' ? seasonKey(decorKey(spec), this._season) : decorKey(spec);
  }

  /** Paved with split stone: a path between blocks of land, or a tile `paved` names. Read once per tile in a build. */
  private _isPath(x: number, y: number): boolean {
    return this._ctx.state.getTileAccess?.(x, y) === 'path' || this._paved(x, y);
  }

  /** The banks, then one grass (or path) sprite per tile. */
  private _lay(layer: Container, season: Season): { sprite: Sprite; key: string }[] {
    const { config, state, textures, projection } = this._ctx;
    const size = config.tileSize;
    const tiles: { sprite: Sprite; key: string }[] = [];
    const add = (key: string): Sprite => {
      const sprite = new Sprite(textures.get(seasonKey(key, season)));
      // The world can be far larger than the view: `FarmRenderer` culls these.
      sprite.cullable = true;
      layer.addChild(sprite);
      tiles.push({ sprite, key });
      return sprite;
    };
    // Earth side of the field along its two front edges; the top-down view has none.
    if (projection.mode === 'isometric') {
      const addBank = (side: 'left' | 'right', wx: number, wy: number, rise: number) => {
        const start = projection.toScreen(wx, wy);
        add(bankTextureKey(side)).position.set(start.x, start.y - rise);
      };
      for (let x = 0; x < state.width; x++) addBank('left', x * size, state.height * size, 0);
      for (let y = 0; y < state.height; y++) addBank('right', state.width * size, (y + 1) * size, size * config.isoSquash);
    }
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const grass = add(this._isPath(x, y) ? pathTextureKey(grassVariant(config.worldSeed, x, y, config.pathVariants)) : `grass_${grassVariant(config.worldSeed, x, y, config.grassVariants)}`);
        const center = projection.toScreen((x + 0.5) * size, (y + 0.5) * size);
        grass.anchor.set(0.5);
        grass.position.set(center.x, center.y);
      }
    }
    return tiles;
  }
}
