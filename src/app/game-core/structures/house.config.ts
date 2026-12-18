import { Footprint, TilePoint } from './structure.types';

/** Colours of one look of the house; a bigger house later is another skin, not another code path. */
export interface HouseSkin {
  id: string;
  /** Clapboard siding: base, shaded board edge and highlight. */
  wall: { base: number; shade: number; light: number; stain: number };
  /** Asphalt shingles: base, row shadow, highlight. */
  roof: { base: number; shade: number; light: number };
  trim: number;
  door: { base: number; shade: number };
  shutter: number;
  brick: { base: number; shade: number; mortar: number };
  wood: { base: number; shade: number; light: number };
  glass: number;
  glassNight: number;
  stone: { base: number; shade: number };
}

export const HOUSE_SKINS: Readonly<Record<string, HouseSkin>> = {
  farmhouse: {
    id: 'farmhouse',
    wall: { base: 0xf1e6cc, shade: 0xd5c6a4, light: 0xfbf4e2, stain: 0xe3d4b2 },
    roof: { base: 0xa8452f, shade: 0x7d2f23, light: 0xc9634a },
    trim: 0xfdf8ec,
    door: { base: 0x4d6a3a, shade: 0x34492a },
    shutter: 0x4d6a3a,
    brick: { base: 0xb04a36, shade: 0x80321f, mortar: 0xd9c9b0 },
    wood: { base: 0xb98a55, shade: 0x8a6137, light: 0xd9ab74 },
    glass: 0x9ec9d9,
    glassNight: 0xffd36e,
    stone: { base: 0xb8b2a2, shade: 0x8f8a7c },
  },
  farmhouse_burgundy: {
    id: 'farmhouse_burgundy',
    wall: { base: 0xe8dcc0, shade: 0xcbbb96, light: 0xf7eed8, stain: 0xd9c9a4 },
    roof: { base: 0x5b6f7d, shade: 0x3f505c, light: 0x7a8f9d },
    trim: 0xfdf8ec,
    door: { base: 0x7a2432, shade: 0x551822 },
    shutter: 0x7a2432,
    brick: { base: 0xa8442f, shade: 0x7a2e1d, mortar: 0xd9c9b0 },
    wood: { base: 0xb98a55, shade: 0x8a6137, light: 0xd9ab74 },
    glass: 0x9ec9d9,
    glassNight: 0xffd36e,
    stone: { base: 0xb8b2a2, shade: 0x8f8a7c },
  },
};

export interface HouseConfig {
  /** Ground the house covers, in tiles. */
  footprint: Footprint;
  /** Top-left tile of the footprint. */
  origin: TilePoint;
  /** Position used when `origin` is not valid and no free spot is found next to it. */
  safeOrigin: TilePoint;
  /**
   * The tile in front of the door, **relative to `origin`**, so the house moves in one piece (`x` is a column,
   * `y` a row of the footprint). It is the one tile of the footprint that can be walked on (the porch steps).
   */
  doorTile: TilePoint;
  /** Open ground in front of the house: `depth` rows along the footprint, `margin` tiles wider on each side. */
  yardTiles: { depth: number; margin: number };
  /** Where the sprites come from: the atlas frames are `<spriteSheet>_<skinId>_<layer>` (see `docs/house-sprites.md`). */
  spriteSheet: string;
  skinId: string;
  /** Painted pixel = this many logical px; keep it a divisor of the tile size. */
  texelPx: number;
  /** Wall and roof heights in texels (a tile is `tileSize / texelPx` texels). */
  wallHeight: number;
  roofHeight: number;
  /** How far an actor can stand from the door and still use it, in tiles (Chebyshev distance). */
  interactRange: number;
  effects: {
    /** Windows glow at night. */
    nightWindows: boolean;
    /** Smoke from the chimney. */
    chimneySmoke: boolean;
    /** Frames of the smoke animation and their length. */
    smokeFrames: number;
    smokeFrameMs: number;
    /** Chimney smoke strength per season (0 off .. 1 thick): winter shows most. */
    smokeBySeason: Record<'spring' | 'summer' | 'autumn' | 'winter', number>;
    /** Roof opacity while an actor stands behind or under it. */
    roofFadeAlpha: number;
    roofFadeMs: number;
  };
  /** Extra objects on the lot; every one is optional. */
  decor: { mailbox: boolean; picketFence: boolean; rockingChair: boolean; flowerPots: boolean; stonePath: boolean };
}

/** The house of the player. Every number of the building lives here: nothing is hard-coded in the service or renderer. */
export const HOUSE_CONFIG: HouseConfig = {
  footprint: { cols: 5, rows: 3 },
  // Left of the opening block of the field (tiles 20..27 x 16..23), one tile of grass between them.
  origin: { x: 14, y: 17 },
  safeOrigin: { x: 14, y: 17 },
  doorTile: { x: 2, y: 2 },
  yardTiles: { depth: 2, margin: 0 },
  spriteSheet: 'structure_house',
  skinId: 'farmhouse',
  texelPx: 1,
  wallHeight: 96,
  roofHeight: 58,
  interactRange: 1,
  effects: {
    nightWindows: true,
    chimneySmoke: true,
    smokeFrames: 5,
    smokeFrameMs: 220,
    smokeBySeason: { spring: 0.35, summer: 0.15, autumn: 0.55, winter: 1 },
    roofFadeAlpha: 0.45,
    roofFadeMs: 200,
  },
  decor: { mailbox: true, picketFence: true, rockingChair: true, flowerPots: true, stonePath: true },
};
