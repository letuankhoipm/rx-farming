import { Container, Sprite } from 'pixi.js';
import { tileKey } from '../assets/decor.func';
import { ObjectPool } from '../core/object-pool';
import { hashUnit } from '@core/graphics/seeded-random.func';
import { isTreeDefinition } from '../assets/tree-state.func';
import { NET_KEY, PEST_KEY } from '../assets/placeholder-texture-factory';
import { RenderContext } from '../core/render-context';


const PESTS_PER_CROP = 3;
const PEST_SALT = 83;
/** How high above the ground the pests crawl, on a tree and on a field crop. */
const HEIGHT_TREE_PX = 54;
const HEIGHT_CROP_PX = 24;
const PEST_REACH = { x: 18, y: 9 };
const PEST_PERIOD_MS = 2600;
const FULL_TURN = Math.PI * 2;

interface Marks {
  pests: Sprite[];
  net: Sprite | null;
  x: number;
  y: number;
  height: number;
  phase: number;
}

/** What sits on a crop: pests crawling over it, and the net against a storm. Reads only the state. */
export class CropMarkRenderer {
  private readonly _marks = new Map<string, Marks>();
  private readonly _pool = new ObjectPool<Sprite>(
    () => {
      const sprite = new Sprite();
      sprite.anchor.set(0.5);
      return sprite;
    },
    (sprite) => sprite.removeFromParent(),
    (sprite) => sprite.destroy(),
  );

  constructor(
    private readonly _layer: Container,
    private readonly _ctx: RenderContext,
  ) {}

  /** Tiles with pests and tiles with a net. */
  public get counts(): { pests: number; nets: number } {
    const all = [...this._marks.values()];
    return { pests: all.filter(({ pests }) => pests.length > 0).length, nets: all.filter(({ net }) => net).length };
  }

  public reconcile(x: number, y: number): void {
    const { state, projection, textures, config } = this._ctx;
    const key = tileKey(x, y);
    const crop = state.getPlot(x, y)?.crop;
    const infested = !!crop && !crop.withered && crop.pestDays !== undefined;
    const covered = !!crop?.covered;
    let marks = this._marks.get(key);
    if (!infested && !covered) {
      if (marks) this._release(key, marks);
      return;
    }
    const definition = state.getCropDefinition(crop!.cropId);
    const stand = projection.standPoint(x, y);
    marks ??= { pests: [], net: null, x: stand.x, y: stand.y, height: 0, phase: hashUnit(config.worldSeed, x, y, PEST_SALT) * FULL_TURN };
    marks.height = definition && isTreeDefinition(definition) ? HEIGHT_TREE_PX : HEIGHT_CROP_PX;
    this._marks.set(key, marks);

    if (covered && !marks.net) {
      marks.net = this._pool.acquire();
      marks.net.texture = textures.get(NET_KEY);
      marks.net.anchor.set(0.5, 1);
      marks.net.position.set(stand.x, stand.y + config.tileSize * 0.2);
      this._layer.addChild(marks.net);
    } else if (!covered && marks.net) {
      this._pool.release(marks.net);
      marks.net = null;
    }
    while (infested && marks.pests.length < PESTS_PER_CROP) {
      const pest = this._pool.acquire();
      pest.texture = textures.get(PEST_KEY);
      pest.anchor.set(0.5);
      this._layer.addChild(pest);
      marks.pests.push(pest);
    }
    if (!infested) marks.pests.splice(0).forEach((pest) => this._pool.release(pest));
    this._crawl(marks, 0);
  }

  public syncAll(): void {
    const { state } = this._ctx;
    for (let y = 0; y < state.height; y++) for (let x = 0; x < state.width; x++) this.reconcile(x, y);
  }

  public update(timeMs: number): void {
    if (this._ctx.tweens.enabled) this._marks.forEach((marks) => this._crawl(marks, timeMs));
  }

  public clear(): void {
    this._marks.forEach((marks, key) => this._release(key, marks));
  }

  public destroy(): void {
    this.clear();
    this._pool.destroy();
  }

  private _crawl({ pests, x, y, height, phase }: Marks, timeMs: number): void {
    pests.forEach((pest, i) => {
      const turn = (timeMs / PEST_PERIOD_MS) * FULL_TURN + phase + (i * FULL_TURN) / PESTS_PER_CROP;
      pest.position.set(Math.round(x + Math.cos(turn) * PEST_REACH.x), Math.round(y - height + Math.sin(turn * 2) * PEST_REACH.y));
      pest.scale.x = Math.sin(turn) > 0 ? -1 : 1;
    });
  }

  private _release(key: string, { pests, net }: Marks): void {
    [...pests, ...(net ? [net] : [])].forEach((sprite) => {
      sprite.scale.set(1);
      this._pool.release(sprite);
    });
    this._marks.delete(key);
  }
}
