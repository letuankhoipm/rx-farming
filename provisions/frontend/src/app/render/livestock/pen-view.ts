import { AnimalAnimation, AnimalPainter, PenAlert, PenGround } from '@livestock/model/livestock.types';

/** How a species is drawn: its painter and colours (`#rrggbb`). */
export interface AnimalLook {
  painter: AnimalPainter;
  color: string;
  accent: string;
  detail?: string;
  /** Size against the other species, 1 for a chicken-sized painter scale. */
  drawnSize: number;
}

/** One animal as the map draws it. Where it stands inside the pen is the renderer's own (it wanders). */
export interface PenAnimalView {
  id: number;
  speciesId: string;
  look: AnimalLook;
  /** Size of its growth stage, 1 when grown. */
  size: number;
  /** What it is doing, from the domain; the renderer moves it only while `walk`. */
  animation: AnimalAnimation;
  /** Sheep: how full the fleece is, 0..1. */
  fleece?: number;
}

/** One pen as the map draws it: read by the renderer, never changed by it. */
export interface PenView {
  id: number;
  typeId: string;
  /** Top-left tile and size of the footprint. */
  x: number;
  y: number;
  cols: number;
  rows: number;
  ground: PenGround;
  /** Colours of the shelter at its back (`#rrggbb`). */
  look: { wall: string; roof: string; trim: string };
  level: number;
  /** The animals are inside the shelter: they are drawn asleep in its doorway, not in the yard. */
  sheltered: boolean;
  count: number;
  capacity: number;
  /** Icons on the sign, in order. */
  alerts: readonly PenAlert[];
  animals: readonly PenAnimalView[];
}

/** The footprint of a pen about to be built, under the pointer. */
export interface PenPreview {
  x: number;
  y: number;
  cols: number;
  rows: number;
  valid: boolean;
}

/** What the renderer reads of the livestock (RXF-018). The store implements it; the renderer only reads. */
export interface PenSource {
  /** Every pen as it stands now. Called again after each `onChange`. */
  pens(): readonly PenView[];
  /** Calls `listener` whenever a pen, an animal, an animation or a sign changed. Returns the unsubscribe function. */
  onChange(listener: () => void): () => void;
  /** A tile under a pen: cleared of the veil of locked land, like the house's lot. */
  isPenTile(x: number, y: number): boolean;
}
