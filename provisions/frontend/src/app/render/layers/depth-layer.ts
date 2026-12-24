import { Container } from 'pixi.js';

/** A box of tiles standing on the ground (the house): `x`, `y` its top-left tile, `cols` × `rows` its size. */
export interface OccluderBox {
  x: number;
  y: number;
  cols: number;
  rows: number;
}

/** Where an upright thing stands, in tiles (continuous: a tree stands at the centre of its tile, a wall on a tile edge). */
export type TileOf<T> = (item: T) => { x: number; y: number };

/** How far (in tiles, across the screen) beside the box a thing still overlaps it and must be ordered against it. */
const NEAR_TILES = 2;

/**
 * Puts the parts of a big box (`occluder`, kept in their own order) among `items` already sorted by depth. One depth key
 * cannot place a box against everything around it (a tree beside its front-left corner has a smaller key than one behind
 * its back-right corner), so the box is ordered by side instead, in the isometric view where the two faces towards the
 * viewer are `+x` and `+y`: things beside those faces (`x ≥ x + cols` or `y ≥ y + rows`) are in front of it, the others
 * behind. Only things across the screen from the box are ordered against it; the rest keep their depth order.
 */
export function orderAroundOccluder<T>(items: readonly T[], occluder: readonly T[], box: OccluderBox, tileOf: TileOf<T>): T[] {
  if (occluder.length === 0) return [...items];
  const uMin = box.x - (box.y + box.rows);
  const uMax = box.x + box.cols - box.y;
  const side = items.map((item) => {
    const t = tileOf(item);
    const u = t.x - t.y;
    return { front: t.x >= box.x + box.cols || t.y >= box.y + box.rows, near: u > uMin - NEAR_TILES && u < uMax + NEAR_TILES };
  });
  // The box goes after the last thing behind it; things in front of it that sort before that move after the box.
  let at = 0;
  side.forEach((s, i) => {
    if (s.near && !s.front) at = i + 1;
  });
  const first = side.findIndex((s, i) => i < at && s.near && s.front);
  if (first < 0) return [...items.slice(0, at), ...occluder, ...items.slice(at)];
  const between = items.slice(first, at);
  const back = between.filter((_, i) => !side[first + i].front);
  const front = between.filter((_, i) => side[first + i].front);
  return [...items.slice(0, first), ...back, ...occluder, ...front, ...items.slice(at)];
}

/**
 * The layer of upright things (crops, trees, the house and its walls): sorted by `zIndex` (the depth of the tile) like
 * any sortable container, then the parts of the house are placed by `orderAroundOccluder`, so a tree in front of the
 * house or beside it is drawn over it and one behind it under it.
 */
export class DepthLayer extends Container {
  private readonly _parts = new WeakSet<Container>();
  private _box: OccluderBox | null = null;
  private _tileOf: TileOf<Container> | null = null;

  constructor() {
    super();
    this.sortableChildren = true;
    // Pixi declares `sortChildren` as a mixin property, so it is replaced here rather than overridden.
    this.sortChildren = () => this._sort();
  }

  /** Sets the box of the house and how to find the tile of a child from its position; `null` keeps plain depth order. */
  public setOccluder(box: OccluderBox | null, tileOf: TileOf<Container> | null = null): void {
    this._box = box;
    this._tileOf = tileOf;
    this.sortDirty = true;
  }

  /** Marks a child as a part of the box (the house, its roof, glow, smoke). */
  public addOccluderPart(part: Container): void {
    this._parts.add(part);
    this.addChild(part);
  }

  private _sort(): void {
    if (!this.sortDirty) return;
    this.sortDirty = false;
    const sorted = [...this.children].sort((a, b) => a.zIndex - b.zIndex);
    const box = this._box;
    const tileOf = this._tileOf;
    if (box && tileOf) {
      const parts = sorted.filter((c) => this._parts.has(c));
      const ordered = orderAroundOccluder(sorted.filter((c) => !this._parts.has(c)), parts, box, tileOf);
      this.children.splice(0, this.children.length, ...ordered);
    } else {
      this.children.splice(0, this.children.length, ...sorted);
    }
  }
}
