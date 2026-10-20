import { Container, Graphics, Sprite } from 'pixi.js';
import { decorFor, decorKey, tileKey } from '../util/decor.func';
import { grassVariant } from '../util/seeded-random.func';
import { RenderContext } from './render-context';

const BORDER_COLOR = 0x2f6b1f;
const BORDER_WIDTH = 2;

/**
 * Grass base is static and baked with `cacheAsTexture`. Decor is NOT baked: it lives in `Map<tileKey, Sprite>`
 * so a single tile's decor can be hidden when the tile is tilled (simpler than re-baking a cached layer).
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
    const { config, state, textures } = this._ctx;
    const size = config.tileSize;

    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const grass = new Sprite(textures.get(`grass_${grassVariant(config.worldSeed, x, y, config.grassVariants)}`));
        grass.position.set(x * size, y * size);
        this._ground.addChild(grass);

        const decor = decorFor(config.worldSeed, x, y, config);
        if (decor) {
          const sprite = new Sprite(textures.get(decorKey(decor)));
          sprite.anchor.set(0.5);
          sprite.position.set((x + decor.offsetX) * size, (y + decor.offsetY) * size);
          this._decorLayer.addChild(sprite);
          this._decor.set(tileKey(x, y), sprite);
        }
      }
    }

    if (config.gridBorder) {
      const border = new Graphics()
        .rect(0, 0, state.width * size, state.height * size)
        .stroke({ width: BORDER_WIDTH, color: BORDER_COLOR });
      this._ground.addChild(border);
    }
    this._ground.cacheAsTexture(true);
  }

  /** Decor is visible only while the tile is untilled. */
  public reconcile(x: number, y: number): void {
    const sprite = this._decor.get(tileKey(x, y));
    if (!sprite) return;
    sprite.visible = this._ctx.state.getPlot(x, y)?.state === 'untilled';
  }

  public clear(): void {
    this._ground.cacheAsTexture(false);
    this._ground.removeChildren().forEach((child) => child.destroy());
    this._decorLayer.removeChildren().forEach((child) => child.destroy());
    this._decor.clear();
  }
}
