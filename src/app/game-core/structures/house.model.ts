import { HouseConfig } from './house.config';
import { Footprint, StructureTile, TilePoint } from './structure.types';

/** Sprite layers of a house, bottom to top. See `docs/house-sprites.md` for the file names. */
export type HouseLayerId = 'base' | 'roof' | 'glow';

export interface HouseLayer {
  id: HouseLayerId;
  /** Frame name of the layer: `<spriteSheet>_<skinId>_<id>`. */
  textureKey: string;
  /** Roofs fade out while an actor stands behind or under them. */
  fadeable: boolean;
}

/** The house as the rest of the game sees it: plain data, no Pixi, no Angular. */
export interface HouseEntity {
  id: string;
  footprint: Footprint;
  /** Top-left tile of the footprint. */
  origin: TilePoint;
  /** The tile in front of the door, relative to `origin`. */
  doorOffset: TilePoint;
  skinId: string;
  layers: readonly HouseLayer[];
}

export const HOUSE_ID = 'house-player';

export function houseTextureKey(config: Pick<HouseConfig, 'spriteSheet'>, skinId: string, layer: string): string {
  return `${config.spriteSheet}_${skinId}_${layer}`;
}

export function createHouseEntity(config: HouseConfig, footprint: Footprint, origin: TilePoint, doorOffset: TilePoint, skinId: string): HouseEntity {
  const layer = (id: HouseLayerId, fadeable: boolean): HouseLayer => ({ id, textureKey: houseTextureKey(config, skinId, id), fadeable });
  return { id: HOUSE_ID, footprint, origin: { ...origin }, doorOffset: { ...doorOffset }, skinId, layers: [layer('base', false), layer('roof', true), layer('glow', false)] };
}

/** The tile in front of the door, in world tiles. */
export function doorTileOf(house: HouseEntity, origin: TilePoint = house.origin): TilePoint {
  return { x: origin.x + house.doorOffset.x, y: origin.y + house.doorOffset.y };
}

/** Every tile of the footprint: the door tile is a `step` (walkable), the rest `occupied`. */
export function footprintTiles(house: HouseEntity, origin: TilePoint = house.origin): StructureTile[] {
  const door = doorTileOf(house, origin);
  const tiles: StructureTile[] = [];
  for (let row = 0; row < house.footprint.rows; row++) {
    for (let col = 0; col < house.footprint.cols; col++) {
      const x = origin.x + col;
      const y = origin.y + row;
      tiles.push({ x, y, state: x === door.x && y === door.y ? 'step' : 'occupied', occupiedBy: house.id });
    }
  }
  return tiles;
}

/** The forecourt: paved rows in front of the house (`depth`), as wide as the footprint plus `margin` on each side. */
export function forecourtTilesOf(house: HouseEntity, forecourt: HouseConfig['forecourtTiles'], origin: TilePoint = house.origin): StructureTile[] {
  const tiles: StructureTile[] = [];
  for (let row = 0; row < forecourt.depth; row++) {
    for (let col = -forecourt.margin; col < house.footprint.cols + forecourt.margin; col++) {
      tiles.push({ x: origin.x + col, y: origin.y + house.footprint.rows + row, state: 'forecourt', occupiedBy: house.id });
    }
  }
  return tiles;
}

/**
 * Draw order of the house against actors and plants: it sorts by the middle of its footprint (`x + y`), the point
 * where a walker passes from behind it to in front of it. Larger draws on top.
 */
export function houseDepth(house: HouseEntity, origin: TilePoint = house.origin): number {
  return origin.x + origin.y + (house.footprint.cols + house.footprint.rows) / 2 - 1;
}

/**
 * Whether a walker on `actor` is hidden by the house in the isometric view. A point at height `h` hides the ground
 * `h` tiles up-left of it (towards smaller `x` and `y`), so the hidden ground is the footprint swept diagonally up to
 * the height of the house. Only a walker that sorts behind the house can be hidden by it.
 * @param heightTiles height of the house (walls and roof) in tiles.
 */
export function isHiddenByHouse(house: HouseEntity, actor: TilePoint, heightTiles: number): boolean {
  const { origin, footprint } = house;
  const ax = actor.x + 0.5;
  const ay = actor.y + 0.5;
  if (ax + ay >= houseDepth(house) + 1) return false;
  const step = 0.25;
  for (let h = 0; h <= heightTiles; h += step) {
    if (ax >= origin.x - h && ax <= origin.x + footprint.cols - h && ay >= origin.y - h && ay <= origin.y + footprint.rows - h) return true;
  }
  return false;
}
