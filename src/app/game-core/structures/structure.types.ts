import { TilePoint } from '@farming/index';

export type { TilePoint };

/** Size of a building on the ground, in tiles. */
export interface Footprint {
  cols: number;
  rows: number;
}

/**
 * What a tile under (or next to) a structure is. `occupied`: the building stands on it and it blocks movement.
 * `step`: part of the footprint that can be walked on (the porch landing in front of the door). `yard`: open ground in
 * front of the building where nothing can be farmed.
 */
export type StructureTileState = 'occupied' | 'step' | 'yard';

export interface StructureTile {
  x: number;
  y: number;
  state: StructureTileState;
  /** Id of the structure that owns the tile. */
  occupiedBy: string;
}

/** Events of the structures; the game decides what to do with them (dialog, sound, save). */
export interface StructureEvents {
  houseSpawned: { id: string; origin: TilePoint };
  /** Only the demo farm moves the house. */
  houseMoved: { id: string; from: TilePoint; to: TilePoint };
  houseDoorInteracted: { id: string; doorTile: TilePoint };
}

export type StructureEventName = keyof StructureEvents;

/** What the save of a game keeps of the house. */
export interface HouseSave {
  origin: TilePoint;
  skinId: string;
}
