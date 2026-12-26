import { Footprint, TilePoint } from '@render/structures/structure.types';

/** Colours of one look of the house. A bigger house later (a peristyle domus, a villa) is another skin, not another code path. */
export interface HouseSkin {
  id: string;
  /** Rough tufa blocks of the base (opus quadratum). */
  stone: { base: number; shade: number; light: number };
  /** Plaster of both storeys (the upper walls match the ground floor). */
  stucco: { base: number; shade: number; light: number };
  /** Pompeian red band. */
  red: number;
  /** Travertine: threshold, steps, pilasters, door frame. */
  travertine: { base: number; shade: number; light: number };
  /** Terracotta roof tiles (tegulae and imbrices). */
  tile: { base: number; shade: number; light: number };
  antefix: number;
  /** Dark oak of the doors. */
  oak: { base: number; shade: number };
  bronze: number;
  /** Shutters and the frieze band. */
  wood: { base: number; shade: number; light: number };
  terracotta: number;
  /** Dark openings (windows, niche, atrium). */
  hollow: number;
  water: number;
  /** Warm light of lamps at night. */
  lamp: number;
  vine: { leaf: number; leafDark: number; autumn: number; autumnDark: number; stem: number; grape: number };
}

export const HOUSE_SKINS: Readonly<Record<string, HouseSkin>> = {
  domus: {
    id: 'domus',
    stone: { base: 0x9a8f7c, shade: 0x6f6657, light: 0xb7ad98 },
    stucco: { base: 0xe6d8b0, shade: 0xc9b98e, light: 0xf2e8c8 },
    red: 0xa13d2d,
    travertine: { base: 0xe2d8bd, shade: 0xb9ad8f, light: 0xf3ecd6 },
    tile: { base: 0xc86a3a, shade: 0x9a4a28, light: 0xe38e55 },
    antefix: 0xe2a24a,
    oak: { base: 0x4b2f1c, shade: 0x2f1c10 },
    bronze: 0xc9973a,
    wood: { base: 0xd9a441, shade: 0x8f5f24, light: 0xeec062 },
    terracotta: 0xb5562e,
    hollow: 0x2a1a14,
    water: 0x6f9fb3,
    lamp: 0xffd36e,
    vine: { leaf: 0x5aa03a, leafDark: 0x2f6e2c, autumn: 0xe0a826, autumnDark: 0xc4561f, stem: 0x5a3a22, grape: 0x6a2a5e },
  },
  domus_pompeian: {
    id: 'domus_pompeian',
    stone: { base: 0xa39884, shade: 0x766c5c, light: 0xbfb59f },
    stucco: { base: 0xeadfc4, shade: 0xcfc2a0, light: 0xf6eed8 },
    red: 0x8f2f22,
    travertine: { base: 0xe9e1cb, shade: 0xbdb298, light: 0xf8f3e2 },
    tile: { base: 0xb85a30, shade: 0x8a3f20, light: 0xd57a48 },
    antefix: 0xd9a441,
    oak: { base: 0x4b2f1c, shade: 0x2f1c10 },
    bronze: 0xc9973a,
    wood: { base: 0xd9a441, shade: 0x8f5f24, light: 0xeec062 },
    terracotta: 0xb5562e,
    hollow: 0x2a1a14,
    water: 0x6f9fb3,
    lamp: 0xffd36e,
    vine: { leaf: 0x5aa03a, leafDark: 0x2f6e2c, autumn: 0xe0a826, autumnDark: 0xc4561f, stem: 0x5a3a22, grape: 0x6a2a5e },
  },
};

export interface HouseConfig {
  /** Historical setting of the building: it decides the architecture the painter draws. */
  era: 'roman-1ad';
  /** Ground the house covers, in tiles. */
  footprint: Footprint;
  /** Top-left tile of the footprint. */
  origin: TilePoint;
  /** Position used when `origin` is not valid and no free spot is found next to it. */
  safeOrigin: TilePoint;
  /**
   * The threshold tile in front of the door, **relative to `origin`**, so the house moves in one piece (`x` is a column,
   * `y` a row of the footprint). It is the one tile of the footprint that can be walked on (the steps).
   */
  doorTile: TilePoint;
  /** Paved ground in front of the house: `depth` rows along the footprint, `margin` tiles wider on each side. Nothing is farmed there. */
  forecourtTiles: { depth: number; margin: number };
  /** Where the sprites come from: the atlas frames are `<spriteSheet>_<skinId>_<layer>` (see `docs/house-sprites.md`). */
  spriteSheet: string;
  skinId: string;
  /** Painted pixel = this many logical px; keep it a divisor of the tile size. */
  texelPx: number;
  /** Height of the ground floor and of the upper storey, in texels (a tile is `tileSize / texelPx` texels). */
  groundHeight: number;
  upperHeight: number;
  /** How far an actor can stand from the door and still use it, in tiles (Chebyshev distance). */
  interactRange: number;
  effects: {
    /** Doorway, lamp, brazier and window glow at night. */
    nightGlow: boolean;
    /** Smoke from the kitchen vent (there is no chimney). */
    kitchenSmoke: boolean;
    /** Frames of the smoke animation and their length. */
    smokeFrames: number;
    smokeFrameMs: number;
    /** Vent smoke strength per season (0 off .. 1 thick): winter shows most. */
    smokeBySeason: Record<'spring' | 'summer' | 'autumn' | 'winter', number>;
    /** The vine is green in spring and summer, golden in autumn and bare in winter. */
    seasonalVine: boolean;
    /** Roof opacity while an actor stands behind or under it. */
    roofFadeAlpha: number;
    roofFadeMs: number;
  };
  /** Extra objects of the lot; every one is optional. */
  decor: {
    amphorae: boolean;
    pots: boolean;
    bench: boolean;
    brazier: boolean;
    lararium: boolean;
    vine: boolean;
    lowWall: boolean;
    mosaic: boolean;
    pavedForecourt: boolean;
  };
}

/** The house of the player. Every number of the building lives here: nothing is hard-coded in the service or renderer. */
export const HOUSE_CONFIG: HouseConfig = {
  era: 'roman-1ad',
  footprint: { cols: 5, rows: 3 },
  // Left of the opening block of the field (tiles 20..27 x 16..23), one tile of grass between them.
  origin: { x: 14, y: 17 },
  safeOrigin: { x: 14, y: 17 },
  doorTile: { x: 2, y: 2 },
  forecourtTiles: { depth: 2, margin: 0 },
  spriteSheet: 'structure_house',
  skinId: 'domus',
  texelPx: 1,
  groundHeight: 62,
  upperHeight: 44,
  interactRange: 1,
  effects: {
    nightGlow: true,
    kitchenSmoke: true,
    smokeFrames: 5,
    smokeFrameMs: 220,
    smokeBySeason: { spring: 0.35, summer: 0.15, autumn: 0.55, winter: 1 },
    seasonalVine: true,
    roofFadeAlpha: 0.45,
    roofFadeMs: 200,
  },
  decor: { amphorae: true, pots: true, bench: true, brazier: true, lararium: true, vine: true, lowWall: true, mosaic: true, pavedForecourt: true },
};
