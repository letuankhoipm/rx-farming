import { Footprint, TilePoint } from './structure.types';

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
