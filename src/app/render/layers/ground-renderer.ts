import { Container, Graphics, Sprite } from 'pixi.js';
import { bankTextureKey, decorFor, decorKey, tileKey } from '../util/decor.func';
import { grassVariant } from '../util/seeded-random.func';
import { RenderContext } from './render-context';

const BORDER_COLOR = 0x2f6b1f;
const BORDER_WIDTH = 2;

/**
 * Static grass, decor and the field's front bank, placed upright at projected positions (the art is already drawn for
 * the view mode). Not baked with `cacheAsTexture`: a bake has the screen's resolution, which would blur the texels that
 * trees keep crisp. Decor lives in `Map<tileKey, Sprite>` so it can be hidden when its tile is tilled.
 */
export class GroundRenderer {
  private readonly _decor = new Map<string, Sprite>();

  constructor(
    private readonly _ground: Container,
    private readonly _decorLayer: Container,
    private readonly _ctx: RenderContext,
  ) {}

  public get decorCount(): number {
    return this._decor.size;
  }

  public build(): void {
    this.clear();
    const { config, state, textures, projection } = this._ctx;
    const size = config.tileSize;
    this._buildBanks();

    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const grass = new Sprite(textures.get(`grass_${grassVariant(config.worldSeed, x, y, config.grassVariants)}`));
        const center = projection.toScreen((x + 0.5) * size, (y + 0.5) * size);
        grass.anchor.set(0.5);
        grass.position.set(center.x, center.y);
        this._ground.addChild(grass);

        const decor = decorFor(config.worldSeed, x, y, config);
        if (decor) {
          const sprite = new Sprite(textures.get(decorKey(decor)));
          const foot = projection.toScreen((x + decor.offsetX) * size, (y + decor.offsetY) * size);
          sprite.anchor.set(0.5, 1);
          sprite.position.set(foot.x, foot.y);
          this._decorLayer.addChild(sprite);
          this._decor.set(tileKey(x, y), sprite);
        }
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
  }

  /** Decor is visible only while the tile is untilled. */
  public reconcile(x: number, y: number): void {
    const sprite = this._decor.get(tileKey(x, y));
    if (!sprite) return;
    sprite.visible = this._ctx.state.getPlot(x, y)?.state === 'untilled';
  }

  public clear(): void {
    this._ground.removeChildren().forEach((child) => child.destroy());
    this._decorLayer.removeChildren().forEach((child) => child.destroy());
    this._decor.clear();
  }

  /** Earth side of the field along its two front edges; the top-down view has none. */
  private _buildBanks(): void {
    const { config, state, textures, projection } = this._ctx;
    if (projection.mode !== 'isometric') return;
    const size = config.tileSize;
    const addBank = (side: 'left' | 'right', wx: number, wy: number, rise: number) => {
      const bank = new Sprite(textures.get(bankTextureKey(side)));
      const start = projection.toScreen(wx, wy);
      bank.position.set(start.x, start.y - rise);
      this._ground.addChild(bank);
    };
    for (let x = 0; x < state.width; x++) addBank('left', x * size, state.height * size, 0);
    for (let y = 0; y < state.height; y++) addBank('right', state.width * size, (y + 1) * size, size * config.isoSquash);
  }
}
