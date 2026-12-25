import { BasalLeaf, ClimbingLeaf, ClimbingVisualDefinition, FlowerVisualDefinition, FruitShape, isClimbingVisual, isFlowerVisual, isRootVisual, isStemsVisual, Ripeness, RIPENESS_LEVELS, Season, SEASONS, TREE_STAGE_STATES, TREE_TEXTURE_STATES, TreeStageState, TreeTextureState, TreeVisualDefinition } from '@farming/index';
import { Graphics, Texture } from 'pixi.js';
import { RenderConfigValues } from '../config/render.config';
import { lerpColor } from '../util/color.func';
import { PixelCanvas, PixelShader } from './pixel-canvas';
import { BarkTones, barkTones, FADED_LEAF, GRASS_BLADE_TONES, LeafTones, leafTones, petalTones, PIXEL_OUTLINE, ROOT_SOIL, stemTones } from './pixel-palette';
import { paintPulledRoot, paintRoot, pulledRootSize, RootLook, rootExtent } from './root-painter';
import { BloomHead, fallenBloomSize, FlowerStem, flowerStemExtent, hasFrontLeaf, paintBasalLeaves, paintFallenBloom, paintFlowerStem, paintWitheredFlower } from './flower-painter';
import { BunchPose, bunchExtent, paintCanes, paintBlades, paintBunch, paintCoconut, paintFallenBunch, paintFronds, grainStalkExtent, paintGrainStalk, paintLeafyStems, paintPanicle, paintPseudostem, PSEUDOSTEM_FOOT_FLARE } from './herbaceous-painter';
import { paintClimbers, paintRibs, RibStem, ribStems } from './cactus-painter';
import { paintColumnCrown } from './column-painter';
import { paintTwistedTrunk, TWISTED_BEND } from './twisted-trunk-painter';
import { paintUmbrellaCrown } from './umbrella-painter';
import { fruitGroups, paintLeafSpray } from './broadleaf-painter';
import { paintTwigSpray, TwigSpray } from './twig-leaf-painter';
import { barkTone } from './bark-grain';
import { isTiltedVineFruit, isVineFruit, paintVineFlower, paintVineFruit, vineFruitSize } from './vine-fruit-painter';
import { paintSupport, paintVine, paintVineLeaves, vineThickness, witheredLeaves } from './vine-painter';
import { climbHeight, frontLeaves, fruitShoots, supportFrame, vineLeaves } from '../util/climbing-geometry.func';
import { createSeededRandom, hashString, hashUnit } from '../util/seeded-random.func';
import { canopyCentre, crownReachesGround, TreeGeometry, treeGeometry, tuftDepth } from '../util/tree-geometry.func';
import { BoughShape, boughFrame, boughPoint, hasHangingBoughs, treeShapeVariant, TreeShapeVariant, variantSlotPosition } from '../util/tree-variant.func';
import { blossomKey, bloomVariantId, fruitKey, TREE_SHADOW_KEY, treeBoughsKey, treeBoughsSeasonKey, treeCanopyKey, treeFlowerKey, treeCanopySeasonKey, treeFrontKey, treeFrontSeasonKey, treeSupportKey, treeTrunkKey, treeWitheredKey } from '../util/tree-texture-key.func';

/** Draws into a fresh texture of the given logical size (provided by `PlaceholderTextureFactory`); `resolution` texels per logical px, default 1. */
export type DrawTexture = (width: number, height: number, paint: (g: Graphics) => void, resolution?: number) => Texture;
type AddTexture = (key: string, texture: Texture) => void;

const SHADE_AMOUNT = 0.28;
const LIGHT_AMOUNT = 0.3;
/** Pixel-art palette anchors: contour, and the colours foliage / bark are blended toward for highlights and shadows. */
const WITHERED_BARK = 0x6e5f4d;
const DRY_LEAF = 0x9a8350;
const APPLE_STEM = 0x5a3a1c;
const APPLE_LEAF = 0x3f8a2a;
const APPLE_HIGHLIGHT = 0xffffff;
const BLOSSOM_COLORS = [0xffc2da, 0xfff4f8];
const BLOSSOM_HEART = 0xf2c230;
/** One spring blossom in grid pixels: o rim, L/P/S light/mid/shadow petal, Y heart. */
const BLOSSOM_PATTERN = [
  '...ooo...',
  '..oLPPo..',
  '.ooPPPoo.',
  'oLPoYoPPo',
  'oPPYYYPSo',
  'oPPoYoPSo',
  '.ooPPSoo.',
  '..oPSSo..',
  '...ooo...',
];
const MIN_APPLE_PX = 4;
/** Below this radius a fruit gets a softer outline so the few inner pixels still read as its colour. */
const SMALL_FRUIT_RADIUS = 3;
const FALLEN_FLATTEN = 0.7;
/** Pear sprite height over its width, and its neck lobe relative to the belly radius. */
const PEAR_HEIGHT = 1.35;
const PEAR_NECK_WIDTH = 0.55;
const PEAR_NECK_HEIGHT = 0.72;
/**
 * Mango: sprite width and height (stem included) per fruit size. Its kidney-shaped body is swept along a curved spine
 * from the shoulder under the stem (top right) to the tip (bottom left), bowing out to the right; the spine's start,
 * bend and end are fractions of the sprite's width (`x`) and of its height below the stem (`y`). The body's radius is
 * `MANGO_RADIUS` of the width in the middle, `MANGO_SWELL` less at both ends, and thins toward the tip.
 */
const MANGO_WIDTH = 1.1;
const MANGO_HEIGHT = 1.5;
const MANGO_SPINE = [
  { x: 0.6, y: 0.25 },
  { x: 0.66, y: 0.6 },
  { x: 0.38, y: 0.75 },
];
const MANGO_RADIUS = 0.34;
const MANGO_SWELL = 0.08;
/** The tip is this much thinner than the shoulder. */
const MANGO_TIP = 0.12;
const MANGO_SAMPLES = 24;
const MANGO_LEAF = 0x5a8a3c;
const MANGO_LEAF_DARK = 0x3a6a2e;
const FULL_TURN = Math.PI * 2;

/** Canopy clumps per state: ring of `outer` clumps along the silhouette plus `inner` ones; radius as a fraction of min(w, h). */
const CANOPY_CLUMPS: Record<Exclude<TreeTextureState, 'withered'>, { outer: number; inner: number; radius: number }> = {
  sapling: { outer: 0, inner: 0, radius: 0 },
  young: { outer: 7, inner: 2, radius: 0.22 },
  mature: { outer: 13, inner: 9, radius: 0.19 },
};
/** Inner clumps sit on a ring at this fraction of the outer ring, around one centre clump, so the crown has no holes. */
const INNER_RING = 0.5;
/** Edge noise of a leaf tuft (fraction of its radius). */
const CLUMP_RAGGED = 0.12;
/** Leaf tufts inside a clump: radius as a fraction of the clump radius, and how densely they cover it. */
const TUFT_RADIUS = 0.3;
const TUFT_DENSITY = 1.4;
/** Dither added to the stepped leaf shading. */
const LEAF_DITHER = 0.6;
/**
 * Long-leaf crown (`canopy.longLeaves`, mango): leaves per tuft; leaf length from the tuft centre and half-width, in
 * tuft radii; how far each leaf turns from its own direction toward the ground (0..1); how much darker a leaf's lower
 * half is; and how far in the tufts stay (fraction of a clump's radius), so the longer leaves keep inside the texture.
 */
const LONG_LEAF_COUNT = 5;
const LONG_LEAF_LENGTH = 1.7;
const LONG_LEAF_WIDTH = 0.24;
const LONG_LEAF_DROOP = 0.35;
const LONG_LEAF_UNDERSIDE = 0.6;
const LONG_LEAF_REACH = 0.7;
/** Dark core of a long-leaf clump, in clump radii: small, so the leaf tips draw the crown's outline and gaps show between them. */
const LONG_LEAF_BODY = 0.5;
/** An open long-leaf crown has smaller clumps than an olive's, so more of them fit and it still reads as a dome. */
const LONG_LEAF_CLUMP = 0.72;
/**
 * Feathery crown (`canopy.pinnateLeaves`, tamarind): compound leaves per tuft; leaf length in tuft radii; how far each leaf
 * turns toward the ground (0..1); gap between leaflet pairs and leaflet half-length, in grid px per `pixelDetail`; how much
 * smaller the leaflets get at the tip; how much darker the leaflets facing the ground are; how far in the tufts stay and
 * the dark clump core, in clump radii.
 */
const PINNATE_LEAF_COUNT = 6;
const PINNATE_LENGTH = 1.6;
const PINNATE_DROOP = 0.3;
const PINNATE_STEP = 1.1;
const PINNATE_LEAFLET = 1.4;
const PINNATE_TAPER = 0.45;
const PINNATE_UNDERSIDE = 0.7;
/** Base tone of a leaflet (0 deep .. 3 light): a little above a round tuft's 1.8, as each leaflet sits inside a dark rim. */
const PINNATE_LIGHT = 2.1;
const PINNATE_REACH = 0.72;
const PINNATE_BODY = 0.63;
/** A feathery crown is a little open: this share of the tufts a dense crown has, so gaps show between the leaves. */
const PINNATE_DENSITY = 0.9;
/**
 * Twig crown (`canopy.twigLeaves`, apple): each tuft is a long twig of small leaves. Twig length in tuft radii; leaf
 * length per state in logical px; how far twigs turn toward the ground by their tip (radians); how many twigs per tuft
 * of a round crown; how far from its clump centre a twig may start; the dark body behind them, in clump radii; and how
 * much a twig turns from pointing away from the crown centre toward straight up (0..1).
 */
const TWIG_LENGTH = 2.3;
const TWIG_LEAF: Record<'young' | 'mature', number> = { young: 3.5, mature: 4.2 };
const TWIG_BEND = 0.55;
const TWIG_DENSITY = 0.85;
const TWIG_REACH = 0.8;
const TWIG_BODY = 0.82;
const TWIG_RISE = 0.2;
/**
 * Leaders of a twig crown: their tips (fraction of the canopy size). Each carries limbs to the clumps near it; the part
 * of a leader nearer the fork than `TWIG_LEADER_SHOWN` of its length is painted over the twigs, so long branches show
 * through the foliage, and `TWIG_LEADER_COVER` of the twigs that start on it are painted again on top of it.
 */
const TWIG_LEADERS: [number, number][] = [
  [0.2, 0.46],
  [0.36, 0.22],
  [0.52, 0.1],
  [0.66, 0.24],
  [0.81, 0.44],
];
const TWIG_LEADER_SHOWN = 0.75;
const TWIG_LEADER_COVER = 0.25;
/** Twigs that start nearer the crown centre than this (in clump radii) point any way, so the middle of the crown is not left bare. */
const TWIG_CENTRE = 1.1;
/** Twigs on the hanging boughs: length in tuft radii, and how far they spread from straight down (radians). */
const BOUGH_TWIG_LENGTH = 1.9;
const BOUGH_TWIG_SPREAD = 0.9;
/** Height (fraction of the canopy, from the top) where the trunk enters the crown. */
const FORK_HEIGHT = 0.8;
/** How far below the crown centre the flat underside sits, as a fraction of the half-height left for clumps. */
const CROWN_UNDERSIDE = 0.6;
/** Extra drop of the underside at the crown's sides (fraction of the canopy height). */
const CROWN_DROOP = 0.08;
/** Distance of the side clumps from the texture edge, in clump radii, so the tufts are not clipped. */
const CROWN_SIDE_MARGIN = 1.35;
/** How much the crown narrows toward its top (0 = round dome): clumps in the upper half move toward the centre by this fraction, most at the very top. */
const CROWN_POINT = 0.4;
/** With `canopy.taper`, the top narrows by up to this much more, on top of `CROWN_POINT`. */
const TAPER_POINT = 0.35;
/** Open crown (`canopy.sparse`, olive): clumps per state, their size over a dense crown's, how far apart they stay (in summed radii), the lowest a clump may sit (fraction of the height), and how full each clump is. */
const SPARSE_CLUMPS: Record<'young' | 'mature', number> = { young: 7, mature: 16 };
const SPARSE_CLUMP_SCALE = 1.2;
const SPARSE_GAP = 0.6;
const SPARSE_UNDERSIDE = 0.68;
const SPARSE_TRIES = 400;
const SPARSE_DENSITY = 1.05;
/** Size of the clump on the tip of each limb under an open crown, over the other clumps. */
const SPARSE_LIMB_TIP = 0.85;
const SPARSE_BODY = 0.85;
/**
 * Broad-leaf crown (`canopy.broadLeaves`, guava): leaf length per state (fraction of `tree.unitPx`); reach of one twig
 * over its leaf length; twigs per state; how close two twigs may come (in summed reaches); fruit slots closer than
 * `BROAD_FRUIT_GROUP` tile units share one twig, which sits `BROAD_ANCHOR_LIFT` reaches above them.
 */
const BROAD_LEAF_SIZE: Record<'young' | 'mature', number> = { young: 0.25, mature: 0.3 };
const BROAD_REACH = 1;
const BROAD_TWIGS: Record<'young' | 'mature', number> = { young: 10, mature: 26 };
const BROAD_GAP = 0.5;
const BROAD_TRIES = 1500;
const BROAD_FRUIT_GROUP = 0.45;
const BROAD_ANCHOR_LIFT = 0.3;
/** How much a twig turns from pointing away from the fork toward straight up (0..1). */
const BROAD_RISE = 0.25;
/** Twig base behind the twig's centre, and twig length, in reaches. */
const BROAD_TWIG_BACK = 0.6;
const BROAD_TWIG_LENGTH = 1.25;
/** Preference for limbs that rise as much as they reach out, over the shortest limb. */
const BROAD_LIMB_SLANT = 0.5;
/**
 * Low-branching trunk (`trunk.lowBranches`): the crown's lowest twigs and the lowest limb leave the trunk this far up it
 * (fraction of the trunk height), and the main leaders end at these points (x: fraction of the width from the centre,
 * y: fraction of the way from the crown top down to the fork).
 */
const BROAD_LOWEST_TWIG = 0.3;
const BROAD_LOWEST_LIMB = 0.15;
const BROAD_LEADERS: [number, number][] = [
  [-0.27, 0.42],
  [0.05, 0.12],
  [0.3, 0.36],
];
/** Cone canopy (durian): tiers of clumps from the apex down, spacing between clumps of a tier (in clump radii), and how thin the leaves are. */
const CONE_TIERS: Record<'young' | 'mature', number> = { young: 4, mature: 7 };
const CONE_SPACING = 1.9;
const CONE_CLUMP_SCALE = 0.8;
const CONE_BASE = 0.78;
const CONE_APEX_WIDTH = 0.1;
const CONE_DENSITY = 0.5;
const CONE_BODY = 0.55;
const BOUGH_SEGMENTS = 16;
const BOUGH_TUFTS = 9;
/** Leaf tuft radius on a bough, in logical px (largest where it leaves the crown, shrinking to the tip). */
const BOUGH_TUFT_RADIUS = 4.6;
/** How much darker bough leaves are than the crown's lit top, matching the crown's lower clumps. */
const BOUGH_SHADE = 0.55;
/** Branch tips under the crown, as fractions of the canopy size; leaves hide their ends. */
const UNDER_LIMBS: [number, number][] = [
  [0.18, 0.74],
  [0.82, 0.74],
  [0.34, 0.62],
  [0.66, 0.62],
];
/** Root flare on each side as a fraction of the trunk width; the texture adds a margin for grass. */
const TRUNK_ROOT_SPREAD: Record<Exclude<TreeTextureState, 'withered'>, number> = { sapling: 0, young: 0.4, mature: 0.8 };
const GRASS_MARGIN_PX = 2;
const SAPLING_GROUND_WIDTH = 0.6;
const MIN_TRUNK_PX = 4;
/** Where the root flare starts (fraction of the trunk height from the top). */
const ROOT_START = 0.55;
/** Sideways bow of the trunk as a fraction of its width. */
const TRUNK_LEAN = 0.12;
/** The trunk stays straight above this fraction of its height, where the canopy's trunk stub joins it. */
const LEAN_START = 0.35;
const GRASS_SPACING = 2.5;
/** Hollow and knot positions as fractions of the trunk texture height (the top quarter hides under the crown). */
const HOLLOW_HEIGHT = 0.46;
const KNOT_HEIGHT = 0.7;
const HOLLOW = 0x140c0c;
const GRASS_MAX_HEIGHT = 3;
/** Sapling side shoots: [start height, tip x offset, tip height], heights as fractions of the canopy, x of its width. */
const TWIG_SHOOTS: [number, number, number][] = [
  [0.78, -0.32, 0.6],
  [0.66, 0.32, 0.48],
  [0.5, -0.3, 0.32],
  [0.4, 0.3, 0.3],
];
/** Height of the sapling's leading tip (fraction of the canopy from the top), leaving room for its top leaves. */
const TWIG_TOP = 0.24;
const TWIG_TOP_LEAVES = [-Math.PI / 2 - 1.1, -Math.PI / 2, -Math.PI / 2 + 1.1];
const LEAF_LENGTH = 3.2;
const LEAF_WIDTH = 2;
const WITHERED_TRUNK_TOP = 0.55;
const WITHERED_LIMB_LENGTH = 0.19;
const WITHERED_DEPTH = 3;
const WITHERED_LIMBS = [-0.85, -0.3, 0.3, 0.85];
/** Seed spacing between shape variants of one state. */
const VARIANT_SEED_STEP = 101;
const SEED_RANGE = 1_000_000_007;

/** Leaves per growth state for the `fronds` canopy (capped by the data's `fronds.count`). */
const FRONDS_BY_STATE: Record<Exclude<TreeTextureState, 'withered'>, number> = { sapling: 3, young: 5, mature: Number.POSITIVE_INFINITY };
/** Same for the `blades` canopy: a young tuft is already dense. */
const BLADES_BY_STATE: Record<Exclude<TreeTextureState, 'withered'>, number> = { sapling: 4, young: 8, mature: Number.POSITIVE_INFINITY };
/** Dry blades slump: fraction of the withered box they still reach up to. */
const WITHERED_BLADES_LIFT = 0.85;
/** A dead clump lies flatter: depth of its ground patch over a living one's. */
const WITHERED_PATCH_DEPTH = 0.4;
/** The frond fan never starts higher than this fraction of the crown (so the leaves have room to rise). */
const HERB_MIN_ORIGIN = 0.3;
/** Leaf outline darkness of the bush canopy. */
const BUSH_OUTLINE_AMOUNT = 0.55;
/** Hanging cactus stems per growth state (capped by the data's `leaf.count`), and the share left on a dead plant. */
const RIBS_BY_STATE: Record<TreeStageState, number> = { sapling: 2, young: 5, mature: Number.POSITIVE_INFINITY };
const RIBS_WITHERED_SHARE = 0.4;
/** Room beside the support for the vine, its tendrils and the grass, on each side. */
const VINE_MARGIN_PX = 8;
/** How far a hanging fruit overlaps the stem end it grows on. */
const FRUIT_OVERLAP_PX = 2;
const HERB_WITHERED_TOP = 0.32;
const HERB_WITHERED_LEAVES = 4;
const HERB_WITHERED_SPREAD = (88 * Math.PI) / 180;
/** A dead cane clump is wider than a dead pseudo-stem (over the texture width), and keeps its narrow, whole leaves. */
const WITHERED_CANE_CLUMP = 0.34;
const WITHERED_CANE_BLADE = 0.4;
/** How far the petals of a dead flower have turned brown. */
const WITHERED_PETAL = 0.75;
/** Grass round the foot of a flower plant, over its width. */
const FLOWER_GRASS_WIDTH = 0.7;
/** How far the shoulder of a root turns toward the leaf colour, and how many dead leaves a withered root crop keeps. */
const ROOT_SHOULDER_TINT = 0.45;
const WITHERED_ROOT_LEAVES = 3;
/** Hanging banana bunch and fallen hand, relative to the fruit size. */
const BUNCH_WIDTH = 1.2;
const BUNCH_HEIGHT = 2.3;
const FALLEN_BUNCH_WIDTH = 1.4;
const FALLEN_BUNCH_HEIGHT = 0.75;
/** Ear of grain, relative to the fruit size, and how a fallen one lies. */
const PANICLE_WIDTH = 1.15;
const PANICLE_HEIGHT = 2.8;
const FALLEN_PANICLE: BunchPose = { tilt: 90, bend: 0.08 };
/** Coconut width over its height; a fallen one looks the same. */
const COCONUT_WIDTH = 1.15;
/** Durian: hanging height over width, spike length and base width over the fruit width, stalk length in `k`. */
const DURIAN_HEIGHT = 1.3;
const DURIAN_SPIKE = 0.17;
const DURIAN_SPIKE_BASE = 1.1;
const DURIAN_STALK = 2;
const DURIAN_FALLEN_HEIGHT = 0.8;
/**
 * Hairy fruit (rambutan): spine length over the fruit size (in grid px, at least `MIN_HAIR_PX`), how far a spine curls
 * sideways over its length, rim px per spine, the pale yellow-green that tints the spine tips, how much of each spine
 * is tip, and the spacing (in body radii) of the curls seen across the skin.
 */
const HAIRY_LENGTH = 0.24;
const MIN_HAIR_PX = 2;
const HAIRY_CURL = 0.55;
const HAIRY_SPACING = 1.5;
const HAIRY_TIP = 0xd9e07a;
const HAIRY_TIP_SHARE = 0.34;
const HAIRY_CURL_STEP = 0.62;
const CRESCENT_WIDTH = 1.5;
const CRESCENT_HEIGHT = 1.1;
const MIN_CRESCENT_PX = 6;
/** Beaded pod (tamarind): length and width per fruit size; bead radius per pod width; stalk above a hanging pod (px). */
const BEADED_LENGTH = 2.3;
const BEADED_WIDTH = 1;
const BEADED_BEAD = 0.34;
const BEADED_STALK = 2;
const MIN_BEADED_PX = 5;
/** Bead sizes from the stem end to the tip: the tip bead is the smallest. */
const BEADED_SIZES = [1, 0.97, 0.93, 0.85];
/** Each bead's pale middle, as in a tamarind's lumpy shell. */
const BEADED_PALE = 0.25;

type TextureSize = { width: number; height: number };

/** Rosettes along the back row of an `umbrella` crown per growth state. */
const UMBRELLA_ROSETTES: Record<'young' | 'mature', number> = { young: 4, mature: 7 };

/** Dome centre height as a fraction of the canopy texture height (from the top), and its radii as fractions of w / h. */
const BUSH_CENTRE_HEIGHT = 0.62;
const BUSH_DOME = { x: 0.42, y: 0.4 };
const BUSH_LEAF_FRACTION = 0.17;
const BUSH_LEAF_FLATTEN = 0.72;
/** Leaves hang a little lower than the dome centre so the mound sits flat on the ground. */
const BUSH_LOWER_HALF = 0.9;
const BUSH_LEAVES: Record<Exclude<TreeTextureState, 'withered'>, number> = { sapling: 5, young: 11, mature: 20 };
/** Upright herb (`stems` canopy): stems per growth state, and the share of the mature leaves (`leaf.count`) it carries. */
const HERB_STEMS: Record<TreeStageState, number> = { sapling: 1, young: 3, mature: 4 };
const HERB_LEAF_SHARE: Record<TreeStageState, number> = { sapling: 0.2, young: 0.6, mature: 1 };
const HERB_MIN_LEAVES = 2;

/**
 * Procedural placeholder art for trees and fruit. Everything is generated once at startup and registered by key;
 * per-tree variation is done by tinting at draw time, never by extra textures.
 */
export class TreeTextureFactory {
  constructor(
    private readonly _draw: DrawTexture,
    private readonly _config: RenderConfigValues,
  ) {}

  /** Textures shared by every tree species: ground shadow and spring blossoms. */
  public createShared(add: AddTexture): void {
    const size = this._config.tileSize;
    const flat = Math.max(2, Math.round(size * this._config.isoSquash));
    add(TREE_SHADOW_KEY, this._draw(size, flat, (g) => g.ellipse(size / 2, flat / 2, size / 2, flat / 2).fill(0x000000)));

    // A pixel blossom (petals, yellow heart, soft rim) on the canopy's own pixel grid: a flat disc read as a hole in the leaves.
    const k = this._detail;
    const side = Math.ceil(BLOSSOM_PATTERN.length / k);
    for (let i = 0; i < this._config.tree.blossomVariants; i++) {
      const tones = petalTones(BLOSSOM_COLORS[i % BLOSSOM_COLORS.length]);
      const colorOf: Record<string, number> = { o: tones.rim, L: tones.light, P: tones.mid, S: tones.shadow, Y: BLOSSOM_HEART };
      add(
        blossomKey(i),
        this._pixelTexture(side, side, (px) => {
          const offset = Math.floor((px.width - BLOSSOM_PATTERN.length) / 2);
          BLOSSOM_PATTERN.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && px.set(offset + x, offset + y, colorOf[c])));
        }),
      );
    }
  }

  /**
   * Trunk and canopy for every state plus the fruit textures of one species. Canopies (and mature hanging boughs) are
   * drawn once per shape variant (`tree.shapeVariants`): variant 0 is the species' own shape, the others vary its
   * canopy size and bough layout by up to `tree.shapeJitter`, and each tree picks one.
   */
  public createTree(visual: TreeVisualDefinition, add: AddTexture): void {
    const { unitPx, shapeVariants, shapeJitter } = this._config.tree;
    const variants = Math.max(1, Math.round(shapeVariants));
    TREE_TEXTURE_STATES.forEach((state, index) => {
      const rand = createSeededRandom(hashString(visual.keyPrefix) + index);
      const geometry = treeGeometry(visual, state, unitPx);
      if (state === 'withered') {
        if (isClimbingVisual(visual)) this._addWitheredClimber(visual, add);
        else add(treeTrunkKey(visual.keyPrefix, state), this._witheredTexture(visual, geometry.box, rand));
        return;
      }
      add(treeTrunkKey(visual.keyPrefix, state), this._trunkTexture(visual, state, geometry, rand));
      for (let variant = 0; variant < variants; variant++) {
        const shape = treeShapeVariant(visual.keyPrefix, variant, shapeJitter);
        const shaped = variant === 0 ? geometry : treeGeometry(visual, state, unitPx, shape);
        const random = variant === 0 ? rand : createSeededRandom(hashString(visual.keyPrefix) + index + variant * VARIANT_SEED_STEP);
        const tape = new RandomTape(random);
        add(treeCanopyKey(visual.keyPrefix, state, variant), this._canopyTexture(visual, state, shaped, tape.record, shape));
        const boughSeed = state === 'mature' && hasHangingBoughs(visual) ? Math.floor(random() * SEED_RANGE) : null;
        if (boughSeed !== null) add(treeBoughsKey(visual.keyPrefix, state, variant), this._hangingBoughs(visual, shaped, boughSeed, shape.boughs));
        if (state === 'mature') {
          turnedLeaves(visual).forEach(([season, turned]) => {
            add(treeCanopySeasonKey(visual.keyPrefix, state, season, variant), this._canopyTexture(turned, state, shaped, tape.replay(), shape));
            if (boughSeed !== null) add(treeBoughsSeasonKey(visual.keyPrefix, state, season, variant), this._hangingBoughs(turned, shaped, boughSeed, shape.boughs));
          });
        }
        // A root crop keeps every leaf behind its root, so its leaves have no front part.
        if (visual.canopy.shape === 'basal_leaves' && !isRootVisual(visual) && hasFrontLeaf((visual.leaf as BasalLeaf).count[state])) {
          add(treeFrontKey(visual.keyPrefix, state, variant), this._basalLeaves(visual, state, shaped.canopy, 'front'));
        }
        if (state === 'mature' && isClimbingVisual(visual) && visual.leaf.frontRatio > 0) {
          add(treeFrontKey(visual.keyPrefix, state, variant), this._climbingFoliage(visual, state, shaped, shape, 'front'));
        }
      }
    });

    if (isClimbingVisual(visual)) {
      add(treeSupportKey(visual.keyPrefix), this._support(visual));
      if (visual.autumnColor) this._addAutumnFoliage(visual, add);
    }
    if (visual.flower) {
      const { size, color, shape } = visual.flower;
      const across = Math.max(MIN_APPLE_PX, Math.round(size * unitPx) * 2);
      const leaves = leafTones(visual.canopy.baseColor);
      add(treeFlowerKey(visual.keyPrefix), this._pixelTexture(across, across, (px, k) => paintVineFlower(px, k, shape, color, leaves)));
    }

    if (visual.fruit) {
      const { fruitId, ripeness, shape } = visual.fruit;
      const size = (level: Ripeness) => this._fruitSize(visual, level);
      const [draw, fallen] = this._fruitPainters(visual);
      // A flower plant with `bloom.variantColors` also gets every look in each extra colour, under its own fruit id.
      const looks = [{ id: fruitId, colors: ripeness }, ...(isFlowerVisual(visual) ? (visual.bloom.variantColors ?? []) : []).map((c, i) => ({ id: bloomVariantId(fruitId, i + 1), colors: { unripe: c, ripening: c, ripe: c } }))];
      // Bunches, ears, stalks and the long fruit of climbers are drawn already leaning (and bowed by `fruit.bend`) for every slot tilt, so sprites never rotate.
      const leaning = shape === 'bunch' || shape === 'panicle' || shape === 'stalk' || shape === 'bloom' || isTiltedVineFruit(shape);
      const tilts = leaning ? [...new Set(visual.fruit.slots.map((slot) => Math.round(slot.tilt ?? 0)))].filter((tilt) => tilt !== 0) : [];
      looks.forEach(({ id, colors }) => {
        RIPENESS_LEVELS.forEach((level) => add(fruitKey(id, level), draw(colors[level], level, size(level))));
        add(fruitKey(id, 'fallen'), fallen(colors.ripe, size('ripe')));
        tilts.forEach((tilt) => RIPENESS_LEVELS.forEach((level) => add(fruitKey(id, level, tilt), draw(colors[level], level, size(level), { tilt, bend: visual.fruit!.bend }))));
      });
    }
  }

  private _trunkTexture(visual: TreeVisualDefinition, state: Exclude<TreeTextureState, 'withered'>, geometry: TreeGeometry, rand: () => number): Texture {
    if (visual.canopy.shape === 'basal_leaves' || visual.canopy.shape === 'stems') return this._flowerFoot(geometry, rand);
    switch (visual.trunk.style) {
      case 'stem':
        return this._pseudostem(visual, geometry, rand);
      case 'cane':
        return this._canes(visual, geometry, rand);
      case 'vine':
        return isClimbingVisual(visual) ? this._climbingStem(visual, state) : this._trunk(visual, state, geometry, rand);
      default:
        return this._trunk(visual, state, geometry, rand);
    }
  }

  private _canopyTexture(visual: TreeVisualDefinition, state: Exclude<TreeTextureState, 'withered'>, geometry: TreeGeometry, rand: () => number, variant: TreeShapeVariant): Texture {
    switch (visual.canopy.shape) {
      case 'fronds':
        return this._frondCrown(visual, state, geometry, rand);
      case 'blades':
        return this._bladeTuft(visual, state, geometry.canopy, rand);
      case 'basal_leaves':
        return this._basalLeaves(visual, state, geometry.canopy, 'behind');
      case 'bush':
        return this._bush(visual, state, geometry.canopy, rand);
      case 'stems':
        return isStemsVisual(visual) ? this._leafyStems(visual, state, geometry.canopy, rand) : this._bush(visual, state, geometry.canopy, rand);
      case 'umbrella':
        return state === 'sapling' ? this._twig(visual, geometry.canopy, leafTones(visual.canopy.baseColor)) : this._umbrella(visual, state, geometry, rand);
      case 'column':
        return this._column(visual, geometry.canopy, rand);
      case 'vines':
        return isClimbingVisual(visual) ? this._climbingFoliage(visual, state, geometry, variant, 'behind') : this._canopy(visual, state, geometry, rand);
      default:
        if (visual.canopy.broadLeaves && state !== 'sapling' && visual.canopy.shape !== 'cone') return this._broadLeafCrown(visual, state, geometry, rand);
        return this._canopy(visual, state, geometry, rand);
    }
  }

  private _witheredTexture(visual: TreeVisualDefinition, box: TextureSize, rand: () => number): Texture {
    if (visual.canopy.shape === 'blades') return this._witheredTuft(visual, box, rand);
    if (visual.canopy.shape === 'basal_leaves' && isFlowerVisual(visual)) return this._witheredFlower(visual, box, rand);
    if (isRootVisual(visual)) return this._witheredRootCrop(visual, box, rand);
    switch (visual.trunk.style) {
      case 'stem':
        return this._witheredHerb(box, rand, false, visual.canopy.fronds.leaflets);
      case 'cane':
        return this._witheredHerb(box, rand, true);
      default:
        return this._withered(box, rand, visual.trunk.smooth);
    }
  }

  /** The support is the same for every growth state, so it is drawn once. */
  private _support(visual: ClimbingVisualDefinition): Texture {
    const { unitPx } = this._config.tree;
    const { width, height } = supportFrame(visual, unitPx);
    return this._pixelTexture(width, height, (px, k) => paintSupport(px, k, visual, unitPx, hashString(visual.keyPrefix)));
  }

  /** The vine (or a cactus's stems) climbing the support, with grass round its foot; centred on the plot like the support. */
  private _climbingStem(visual: ClimbingVisualDefinition, state: TreeStageState, dry = false): Texture {
    const { unitPx } = this._config.tree;
    const seed = hashString(visual.keyPrefix);
    const { width, postWidth, main } = supportFrame(visual, unitPx);
    const height = climbHeight(visual, state, unitPx);
    if (visual.leaf.shape === 'rib') {
      const thickness = vineThickness(visual, unitPx);
      return this._pixelTexture(evenRound(postWidth + thickness * 2) + GRASS_MARGIN_PX * 2, height, (px, k) => {
        paintClimbers(px, k, dry ? barkTones(WITHERED_BARK) : stemTones(visual.trunk.color), { post: postWidth, thickness, count: state === 'sapling' ? 1 : 2, seed });
        this._grassTufts(px, k, seed);
      });
    }
    return this._pixelTexture(width + VINE_MARGIN_PX * 2, height, (px, k) => {
      paintVine(px, k, visual, state, unitPx, seed, dry);
      this._grassTufts(px, k, seed, { from: width / 2 + main, width: VINE_MARGIN_PX * 2 });
    });
  }

  /** Leaves (or a cactus's hanging stems) of a climber: those behind its fruit, or the few in front of it. */
  private _climbingFoliage(visual: ClimbingVisualDefinition, state: TreeStageState, geometry: TreeGeometry, variant: TreeShapeVariant, part: 'behind' | 'front', autumn = false): Texture {
    const { unitPx } = this._config.tree;
    const { width, height } = geometry.canopy;
    const seed = hashString(visual.keyPrefix);
    const { leaf } = visual;
    if (leaf.shape === 'rib') {
      const stems = ribStems(leaf, Math.min(leaf.count, RIBS_BY_STATE[state]), this._fruitTips(visual)).filter((stem) => (state === 'mature' && stem.front) === (part === 'front'));
      return this._pixelTexture(width, height, (px, k) => paintRibs(px, k, leafTones(leaf.color), stems, { leaf, unitPx, seed }));
    }
    const tops = state === 'mature' ? this._fruitTops(visual, geometry, variant) : [];
    const leaves = part === 'front' ? frontLeaves(visual, tops, unitPx, seed) : vineLeaves(visual, state, { width, height, ...geometry.canopyBase }, unitPx, seed);
    const origin = { x: -geometry.canopyBase.x, y: -geometry.canopyBase.y };
    return this._pixelTexture(width, height, (px, k) => paintVineLeaves(px, k, leaf, leaves, { origin, stem: visual.trunk.color, autumn, shoots: part === 'behind' ? fruitShoots(visual, tops, unitPx) : [] }));
  }

  /** Autumn leaves of a mature climber, in its own shape (a seasonal canopy has no shape variants). */
  private _addAutumnFoliage(visual: ClimbingVisualDefinition, add: AddTexture): void {
    const { unitPx, shapeJitter } = this._config.tree;
    const geometry = treeGeometry(visual, 'mature', unitPx);
    const shape = treeShapeVariant(visual.keyPrefix, 0, shapeJitter);
    add(treeCanopySeasonKey(visual.keyPrefix, 'mature', 'autumn'), this._climbingFoliage(visual, 'mature', geometry, shape, 'behind', true));
    if (visual.leaf.frontRatio > 0) add(treeFrontSeasonKey(visual.keyPrefix, 'mature', 'autumn'), this._climbingFoliage(visual, 'mature', geometry, shape, 'front', true));
  }

  /** Where the stalk of each slot's fruit starts in this shape variant, from the plot centre on the ground. */
  private _fruitTops(visual: ClimbingVisualDefinition, geometry: TreeGeometry, variant: TreeShapeVariant): { x: number; y: number }[] {
    const { fruit } = visual;
    if (!fruit) return [];
    const { unitPx } = this._config.tree;
    const base = treeGeometry(visual, 'mature', unitPx);
    const half = vineFruitSize(fruit, this._fruitSize(visual, 'ripe')).height / 2;
    return fruit.slots.map((slot) => {
      const at = variantSlotPosition(slot, unitPx, base, geometry, variant, false);
      return { x: at.x + geometry.canopyBase.x, y: at.y + geometry.canopyBase.y - half };
    });
  }

  /** Where each fruit slot's fruit is attached, as fractions of the mature crown (-1..1 across, 0..1 down). */
  private _fruitTips(visual: TreeVisualDefinition): { x: number; y: number }[] {
    if (!visual.fruit) return [];
    const { unitPx } = this._config.tree;
    const { canopy } = treeGeometry(visual, 'mature', unitPx);
    const half = vineFruitSize(visual.fruit, this._fruitSize(visual, 'ripe')).height / 2;
    return visual.fruit.slots.map((slot) => ({ x: (slot.x * unitPx) / (canopy.width / 2), y: 0.5 + (slot.y * unitPx - half + FRUIT_OVERLAP_PX) / canopy.height }));
  }

  /** A dead climber keeps the height it had reached, so there is one dry texture per growth stage; the plain key is the grown one. */
  private _addWitheredClimber(visual: ClimbingVisualDefinition, add: AddTexture): void {
    TREE_STAGE_STATES.forEach((stage) => {
      const texture = this._witheredClimber(visual, stage);
      add(treeWitheredKey(visual.keyPrefix, stage), texture);
      if (stage === 'mature') add(treeTrunkKey(visual.keyPrefix, 'withered'), texture);
    });
  }

  /** Grey, dry vine with the few shrivelled leaves that still hang on it (the support is a sprite of its own). */
  private _witheredClimber(visual: ClimbingVisualDefinition, stage: TreeStageState): Texture {
    const { unitPx } = this._config.tree;
    const { leaf } = visual;
    const seed = hashString(visual.keyPrefix);
    const geometry = treeGeometry(visual, stage, unitPx);
    const height = geometry.box.height;
    const withered = Math.round(visual.canopy.sizeByState.withered.width * unitPx);
    if (leaf.shape === 'rib') {
      const stems = ribStems({ frontRatio: 0 }, Math.max(1, Math.round(Math.min(leaf.count, RIBS_BY_STATE[stage]) * RIBS_WITHERED_SHARE)), this._fruitTips(visual));
      return this._pixelTexture(evenRound(Math.min(withered, geometry.box.width)), height, (px, k) => {
        paintRibs(px, k, leafTones(DRY_LEAF), stems, { leaf, unitPx, seed, limp: true });
        this._grassTufts(px, k, seed);
      });
    }
    const leaves = witheredLeaves(vineLeaves(visual, stage, { ...geometry.canopy, ...geometry.canopyBase }, unitPx, seed));
    const frame = supportFrame(visual, unitPx);
    const width = Math.max(frame.width + VINE_MARGIN_PX * 2, evenRound(withered));
    return this._pixelTexture(width, height, (px, k) => {
      const vine = new PixelCanvas(px.width, climbHeight(visual, stage, unitPx) * k);
      paintVine(vine, k, visual, stage, unitPx, seed, true);
      paintVineLeaves(px, k, leaf, leaves, { origin: { x: 0, y: 0 }, stem: visual.trunk.color, dry: true });
      for (let y = 0; y < vine.height; y++) for (let x = 0; x < vine.width; x++) if (vine.filled(x, y) && !px.filled(x, px.height - vine.height + y)) px.set(x, px.height - vine.height + y, vine.get(x, y));
      this._grassTufts(px, k, seed, { from: width / 2 + frame.main - VINE_MARGIN_PX, width: VINE_MARGIN_PX * 2 });
    });
  }

  /** Upright herb: soft stems from the ground carrying compound leaves (`visual.leaf`); more stems and leaves as it grows. */
  private _leafyStems(visual: TreeVisualDefinition & { leaf: ClimbingLeaf }, state: TreeStageState, size: TextureSize, rand: () => number): Texture {
    const { leaf } = visual;
    const grown = size.height / Math.max(1, Math.round(visual.canopy.sizeByState.mature.height * this._config.tree.unitPx));
    const seed = Math.floor(rand() * SEED_RANGE);
    return this._pixelTexture(size.width, size.height, (px, k) =>
      paintLeafyStems(px, k, {
        stems: HERB_STEMS[state],
        leaves: Math.max(HERB_MIN_LEAVES, Math.round(leaf.count * HERB_LEAF_SHARE[state])),
        leaf: { shape: leaf.shape === 'rib' ? 'pinnate' : leaf.shape, lobes: leaf.lobes, serrated: leaf.serrated, veins: leaf.veins },
        leafSize: leaf.size * this._config.tree.unitPx * Math.max(0.6, grown),
        stem: stemTones(visual.trunk.color),
        tones: leafTones(leaf.color),
        seed,
      }),
    );
  }

  /** Low dome of many small, outlined leaves (tomato-like); fuller with each growth state. */
  private _bush(visual: TreeVisualDefinition, state: Exclude<TreeTextureState, 'withered'>, size: TextureSize, rand: () => number): Texture {
    const { width: w, height: h } = size;
    const base = visual.canopy.baseColor;
    const shade = lerpColor(base, 0x000000, SHADE_AMOUNT);
    const outline = lerpColor(base, 0x000000, BUSH_OUTLINE_AMOUNT);
    const light = lerpColor(base, 0xffffff, LIGHT_AMOUNT);
    const dome = { x: w / 2, y: h * BUSH_CENTRE_HEIGHT, rx: w * BUSH_DOME.x, ry: h * BUSH_DOME.y };
    const rx = Math.max(2, w * BUSH_LEAF_FRACTION);
    const ry = rx * BUSH_LEAF_FLATTEN;

    const leaves = Array.from({ length: BUSH_LEAVES[state] }, () => {
      const angle = rand() * FULL_TURN;
      const reach = Math.sqrt(rand());
      return { x: dome.x + Math.cos(angle) * dome.rx * reach, y: dome.y + Math.sin(angle) * dome.ry * reach * BUSH_LOWER_HALF };
    }).sort((a, b) => a.y - b.y);

    return this._draw(w, h, (g) => {
      g.ellipse(dome.x, dome.y, dome.rx, dome.ry).fill(outline);
      leaves.forEach((l) => g.ellipse(l.x + 1, l.y + 1, rx + 1, ry + 1).fill(outline));
      leaves.forEach((l) => g.ellipse(l.x, l.y + 1, rx, ry).fill(shade));
      leaves.forEach((l) => g.ellipse(l.x, l.y, rx, ry).fill(base));
      leaves.forEach((l) => g.ellipse(l.x - rx * 0.25, l.y - ry * 0.3, rx * 0.45, ry * 0.4).fill(light));
    });
  }

  /** Hanging and fallen fruit texture painters for a fruit shape. */
  private _fruitPainters(visual: TreeVisualDefinition): [(color: number, ripeness: Ripeness, d: number, pose?: BunchPose) => Texture, (color: number, d: number) => Texture] {
    if (isClimbingVisual(visual) && isVineFruit(visual.fruit?.shape)) {
      return [(color, ripeness, d, pose) => this._vineFruit(visual, color, ripeness, d, pose?.tilt), (color, d) => this._vineFruit(visual, color, 'ripe', d, 0, true)];
    }
    if (isFlowerVisual(visual)) {
      return [(color, ripeness, _d, pose) => this._flowerStem(visual, color, ripeness, pose?.tilt ?? 0), (color) => this._fallenFlower(visual, color)];
    }
    switch (visual.fruit?.shape) {
      case 'hairy':
        return [(color, ripeness, d) => this._hairy(color, ripeness, d, true), (color, d) => this._hairy(color, 'ripe', d, false)];
      case 'crescent':
        return [this._crescent.bind(this), this._fallenCrescent.bind(this)];
      case 'beaded':
        return [(color, ripeness, d) => this._beadedPod(color, ripeness, d, true), (color, d) => this._beadedPod(color, 'ripe', d, false)];
      case 'pear':
        return [this._pear.bind(this), this._fallenPear.bind(this)];
      case 'mango':
        return [(color, ripeness, d) => this._mango(color, ripeness, d, true), (color, d) => this._mango(color, 'ripe', d, false)];
      case 'bunch':
        return [this._bunch.bind(this), this._fallenBunch.bind(this)];
      case 'panicle':
        return [this._panicle.bind(this), (color, d) => this._panicle(color, 'ripe', d, FALLEN_PANICLE)];
      case 'stalk':
        return [(color, _ripeness, d, pose) => this._grainStalk(visual, color, d, pose?.tilt ?? 0), (color, d) => this._panicle(color, 'ripe', d, FALLEN_PANICLE)];
      case 'root':
        return [(color, ripeness, d) => this._root(visual, color, ripeness, d), (color, d) => this._pulledRoot(visual, color, d)];
      case 'coconut':
        return [(color, _ripeness, d) => this._coconut(color, d), this._coconut.bind(this)];
      case 'durian':
        return [(color, _ripeness, d) => this._durian(color, d, true), (color, d) => this._durian(color, d, false)];
      default:
        return [this._apple.bind(this), this._fallenApple.bind(this)];
    }
  }

  /** Umbrella crown (dragon tree): forked limbs carrying rosettes of sword leaves in a dome; see `umbrella-painter.ts`. */
  private _umbrella(visual: TreeVisualDefinition, state: 'young' | 'mature', geometry: TreeGeometry, rand: () => number): Texture {
    const seed = Math.floor(rand() * SEED_RANGE);
    return this._pixelTexture(geometry.canopy.width, geometry.canopy.height, (px, k) =>
      paintUmbrellaCrown(px, k, leafTones(visual.canopy.baseColor), barkTones(visual.trunk.color), {
        rosettes: UMBRELLA_ROSETTES[state],
        trunk: Math.max(MIN_TRUNK_PX, geometry.trunk.width) * k,
        seed,
      }),
    );
  }

  /** Columnar crown (Italian cypress): a tall, narrow flame of dense sprays, the same at every growth state; see `column-painter.ts`. */
  private _column(visual: TreeVisualDefinition, size: TextureSize, rand: () => number): Texture {
    const seed = Math.floor(rand() * SEED_RANGE);
    return this._pixelTexture(size.width, size.height, (px, k) => paintColumnCrown(px, k, leafTones(visual.canopy.baseColor), { seed }));
  }

  /** Herbaceous pseudo-stem (see `herbaceous-painter.ts`) in tones derived from `trunk.color`, a little wider than the stem for its flared foot and the grass. */
  private _pseudostem(visual: TreeVisualDefinition, geometry: TreeGeometry, rand: () => number): Texture {
    const bark = stemTones(visual.trunk.color);
    const seed = Math.floor(rand() * SEED_RANGE);
    const body = Math.max(MIN_TRUNK_PX, geometry.trunk.width);
    const width = evenRound(body * (1 + PSEUDOSTEM_FOOT_FLARE * 2)) + GRASS_MARGIN_PX * 2;
    return this._pixelTexture(width, geometry.trunk.height, (px, k) => {
      paintPseudostem(px, k, bark, { cx: px.width / 2, top: 0, bottom: px.height - 1, body: body * k, seed });
      px.outline(PIXEL_OUTLINE);
      this._grassTufts(px, k, seed);
    });
  }

  /** Crown of torn leaves fanning out from the stem top, which sits `overlap` above the canopy texture bottom. */
  private _frondCrown(visual: TreeVisualDefinition, state: Exclude<TreeTextureState, 'withered'>, geometry: TreeGeometry, rand: () => number): Texture {
    const { width, height } = geometry.canopy;
    const seed = Math.floor(rand() * SEED_RANGE);
    const stemTop = height - geometry.trunk.height - geometry.canopyBase.y;
    return this._pixelTexture(width, height, (px, k) =>
      paintFronds(px, k, leafTones(visual.canopy.baseColor), {
        origin: { x: px.width / 2, y: Math.min(px.height - k, Math.max(px.height * HERB_MIN_ORIGIN, stemTop * k)) },
        count: Math.min(visual.canopy.fronds.count, FRONDS_BY_STATE[state]),
        droop: visual.canopy.fronds.droop,
        blade: visual.canopy.fronds.blade,
        torn: visual.canopy.fronds.torn,
        leaflets: visual.canopy.fronds.leaflets,
        seed,
      }),
    );
  }

  /** Clump of jointed canes (see `paintCanes`) in tones from `trunk.color`, with grass round the foot. */
  private _canes(visual: TreeVisualDefinition, geometry: TreeGeometry, rand: () => number): Texture {
    const bark = stemTones(visual.trunk.color);
    const seed = Math.floor(rand() * SEED_RANGE);
    const body = Math.max(MIN_TRUNK_PX, geometry.trunk.width);
    return this._pixelTexture(evenRound(body) + GRASS_MARGIN_PX * 2, geometry.trunk.height, (px, k) => {
      paintCanes(px, k, bark, { cx: px.width / 2, top: 0, bottom: px.height - 1, body: body * k, seed });
      this._grassTufts(px, k, seed);
    });
  }

  /** Tuft of grass blades rising from the bottom of the canopy texture. */
  private _bladeTuft(visual: TreeVisualDefinition, state: Exclude<TreeTextureState, 'withered'>, size: TextureSize, rand: () => number): Texture {
    const seed = Math.floor(rand() * SEED_RANGE);
    const { count, droop, blade } = visual.canopy.fronds;
    return this._pixelTexture(size.width, size.height, (px, k) =>
      paintBlades(px, k, leafTones(visual.canopy.baseColor), {
        origin: { x: px.width / 2, y: px.height - 1 },
        count: Math.min(count, BLADES_BY_STATE[state]),
        droop,
        seed,
        blade,
        patch: this._tuftPatch(visual, size, k),
      }),
    );
  }

  /** Ground patch of a wide tuft in grid px; undefined = it grows from one foot. */
  private _tuftPatch(visual: TreeVisualDefinition, size: TextureSize, k: number): { width: number; depth: number } | undefined {
    const { spread } = visual.canopy.fronds;
    return spread ? { width: size.width * spread * k, depth: tuftDepth(visual, size.width) * k } : undefined;
  }

  /** Dry, slumped blades. */
  private _witheredTuft(visual: TreeVisualDefinition, box: TextureSize, rand: () => number): Texture {
    const seed = Math.floor(rand() * SEED_RANGE);
    const count = Math.min(visual.canopy.fronds.count, BLADES_BY_STATE.young);
    return this._pixelTexture(box.width, box.height, (px, k) => {
      const patch = this._tuftPatch(visual, box, k);
      paintBlades(px, k, leafTones(DRY_LEAF), { origin: { x: px.width / 2, y: px.height - 1 }, count, droop: 1, seed, lift: WITHERED_BLADES_LIFT, blade: visual.canopy.fronds.blade, patch: patch && { ...patch, depth: patch.depth * WITHERED_PATCH_DEPTH } });
      this._grassTufts(px, k, seed);
    });
  }

  /** A flower plant has no trunk of its own (each bloom brings its stem), only grass round its foot. */
  private _flowerFoot(geometry: TreeGeometry, rand: () => number): Texture {
    const seed = Math.floor(rand() * SEED_RANGE);
    return this._pixelTexture(Math.max(MIN_TRUNK_PX, evenRound(geometry.box.width * FLOWER_GRASS_WIDTH)), geometry.trunk.height, (px, k) => this._grassTufts(px, k, seed));
  }

  /** Leaves from the ground: those behind the flower stems, or those in front of them. */
  private _basalLeaves(visual: TreeVisualDefinition, state: TreeStageState, size: TextureSize, part: 'behind' | 'front'): Texture {
    const { shape, count, color, spread } = visual.leaf as BasalLeaf;
    // A root crop has no front part: all its leaves stand behind the root.
    const only = isRootVisual(visual) ? undefined : part;
    return this._pixelTexture(size.width, size.height, (px, k) => paintBasalLeaves(px, k, leafTones(color), { shape, count: count[state], seed: hashString(visual.keyPrefix), part: only, spread }));
  }

  /** Tones of a root crop's root: the body from its ripeness colour, the shoulder turning toward the leaf colour. */
  private _rootLook(visual: TreeVisualDefinition, color: number, ripeness: Ripeness): RootLook {
    return { form: visual.root!.form, ripeness, body: petalTones(color), shoulder: petalTones(lerpColor(color, visual.canopy.baseColor, ROOT_SHOULDER_TINT)), soil: petalTones(ROOT_SOIL) };
  }

  /** A root standing in the soil, its foot at the texture centre like a grain stalk. */
  private _root(visual: TreeVisualDefinition, color: number, ripeness: Ripeness, d: number): Texture {
    const size = rootExtent(visual.root!.form, d, ripeness);
    return this._pixelTexture(size.width, size.height, (px, k) => paintRoot(px, k, d, this._rootLook(visual, color, ripeness)));
  }

  /** A pulled root lying on its side. */
  private _pulledRoot(visual: TreeVisualDefinition, color: number, d: number): Texture {
    const size = pulledRootSize(visual.root!.form, d);
    return this._pixelTexture(size.width, size.height, (px, k) => paintPulledRoot(px, k, d, this._rootLook(visual, color, 'ripe')));
  }

  /** Dead root crop: its leaves yellow and limp on the ground round a small, dried-up root (a bush lies down as broad leaves). */
  private _witheredRootCrop(visual: TreeVisualDefinition, box: TextureSize, rand: () => number): Texture {
    const seed = Math.floor(rand() * SEED_RANGE);
    const { shape, spread } = visual.canopy.shape === 'basal_leaves' ? (visual.leaf as BasalLeaf) : { shape: 'lanceolate' as const, spread: undefined };
    const d = this._fruitSize(visual, 'unripe');
    return this._pixelTexture(box.width, box.height, (px, k) => {
      paintBasalLeaves(px, k, leafTones(FADED_LEAF), { shape, count: WITHERED_ROOT_LEAVES, seed, limp: true, spread });
      const root = new PixelCanvas(px.width, px.height + px.height);
      paintRoot(root, k, d, this._rootLook(visual, lerpColor(visual.fruit!.ripeness.ripe, WITHERED_BARK, WITHERED_PETAL), 'unripe'));
      for (let y = 0; y < px.height; y++) for (let x = 0; x < px.width; x++) if (root.filled(x, y + 1)) px.set(x, y, root.get(x, y + 1));
      this._grassTufts(px, k, seed);
    });
  }

  /** Stem measures of a species' flowers in logical px. */
  private _stemOf(visual: FlowerVisualDefinition, lean: number): FlowerStem {
    const { unitPx } = this._config.tree;
    return { size: visual.bloom.size, stalk: visual.trunk.height * unitPx, thickness: visual.trunk.width * unitPx, lean };
  }

  private _bloomHead(visual: FlowerVisualDefinition, color: number, ripeness: Ripeness): BloomHead {
    const { form, petals, center } = visual.bloom;
    return { form, petals, center, ripeness, tones: petalTones(color), sepal: stemTones(visual.trunk.color) };
  }

  /** A whole flower with its root at the texture centre, like a grain stalk. */
  private _flowerStem(visual: FlowerVisualDefinition, color: number, ripeness: Ripeness, lean: number): Texture {
    const stem = this._stemOf(visual, lean);
    const size = flowerStemExtent(stem, visual.bloom.form, ripeness);
    return this._pixelTexture(size.width, size.height, (px, k) => paintFlowerStem(px, k, stem, this._bloomHead(visual, color, ripeness)));
  }

  private _fallenFlower(visual: FlowerVisualDefinition, color: number): Texture {
    const size = fallenBloomSize(visual.bloom.form, visual.bloom.size);
    return this._pixelTexture(size.width, size.height, (px, k) => paintFallenBloom(px, k, this._stemOf(visual, 0).thickness, this._bloomHead(visual, color, 'ripe')));
  }

  private _witheredFlower(visual: FlowerVisualDefinition, box: TextureSize, rand: () => number): Texture {
    const seed = Math.floor(rand() * SEED_RANGE);
    const { form, petals, size, color } = visual.bloom;
    return this._pixelTexture(box.width, box.height, (px, k) => {
      paintWitheredFlower(px, k, {
        leaves: leafTones(FADED_LEAF),
        stem: barkTones(WITHERED_BARK),
        petals: petalTones(lerpColor(color, WITHERED_BARK, WITHERED_PETAL)),
        form,
        petalCount: petals,
        size,
        thickness: this._stemOf(visual, 0).thickness,
        leaf: (visual.leaf as BasalLeaf).shape,
        spread: (visual.leaf as BasalLeaf).spread,
        seed,
      });
      this._grassTufts(px, k, seed);
    });
  }

  /** Dead pseudo-stem with a few dry leaves hanging down from its top. */
  /** Dead pseudo-stem (or, with `canes`, a dead cane clump) with a few dry leaves hanging from its top. */
  private _witheredHerb(box: TextureSize, rand: () => number, canes = false, leaflets = false): Texture {
    const seed = Math.floor(rand() * SEED_RANGE);
    return this._pixelTexture(box.width, box.height, (px, k) => {
      const top = Math.round(px.height * HERB_WITHERED_TOP);
      const stem = new PixelCanvas(px.width, px.height);
      const body = Math.max(MIN_TRUNK_PX * k, px.width * (canes ? WITHERED_CANE_CLUMP : 0.16));
      if (canes) {
        paintCanes(stem, k, barkTones(WITHERED_BARK), { cx: px.width / 2, top, bottom: px.height - 1, body, seed });
      } else {
        paintPseudostem(stem, k, barkTones(WITHERED_BARK), { cx: px.width / 2, top, bottom: px.height - 1, body, seed });
        stem.outline(PIXEL_OUTLINE);
      }
      paintFronds(px, k, leafTones(DRY_LEAF), {
        origin: { x: px.width / 2, y: top + k },
        count: HERB_WITHERED_LEAVES,
        droop: 1,
        seed,
        spread: HERB_WITHERED_SPREAD,
        lift: 0.3,
        leaflets,
        ...(canes ? { blade: WITHERED_CANE_BLADE, torn: false } : {}),
      });
      px.underlay(stem);
      this._grassTufts(px, k, seed);
    });
  }

  private _vineFruit(visual: ClimbingVisualDefinition, color: number, ripeness: Ripeness, d: number, tilt = 0, fallen = false): Texture {
    const fruit = visual.fruit!;
    const { width, height } = vineFruitSize(fruit, d, { tilt, fallen });
    return this._pixelTexture(width, height, (px, k) => paintVineFruit(px, k, fruit, color, d, { ripeness, stem: stemTones(visual.canopy.baseColor), tilt, fallen }));
  }

  /** Fruit size in px at a ripeness, before the shape's own proportions. */
  private _fruitSize(visual: TreeVisualDefinition, level: Ripeness): number {
    const { unitPx, appleSizeByRipeness } = this._config.tree;
    return Math.max(MIN_APPLE_PX, Math.round(unitPx * appleSizeByRipeness[level] * (visual.fruit?.scale ?? 1)));
  }

  private _coconut(color: number, d: number): Texture {
    return this._pixelTexture(evenRound(d * COCONUT_WIDTH), d, (px, k) => paintCoconut(px, k, color));
  }

  private _bunch(color: number, _ripeness: Ripeness, d: number, pose: BunchPose = { tilt: 0, bend: 0 }): Texture {
    const upright = { width: Math.round(d * BUNCH_WIDTH), height: Math.round(d * BUNCH_HEIGHT) };
    const size = pose.tilt === 0 ? upright : bunchExtent(upright.width, upright.height, pose);
    return this._pixelTexture(size.width, size.height, (px, k) => paintBunch(px, k, color, pose, { width: upright.width * k, height: upright.height * k }));
  }

  private _panicle(color: number, _ripeness: Ripeness, d: number, pose: BunchPose = { tilt: 0, bend: 0 }): Texture {
    const upright = { width: evenRound(d * PANICLE_WIDTH), height: Math.round(d * PANICLE_HEIGHT) };
    const size = pose.tilt === 0 ? upright : bunchExtent(upright.width, upright.height, pose);
    return this._pixelTexture(size.width, size.height, (px, k) => paintPanicle(px, k, color, pose, { width: upright.width * k, height: upright.height * k }));
  }

  /** A whole grain stalk, its root at the texture centre; stalk tones come from `trunk.color`. */
  private _grainStalk(visual: TreeVisualDefinition, color: number, d: number, lean: number): Texture {
    const size = grainStalkExtent(d, lean);
    return this._pixelTexture(size.width, size.height, (px, k) => paintGrainStalk(px, k, color, stemTones(visual.trunk.color), d, lean));
  }

  private _fallenBunch(color: number, d: number): Texture {
    return this._pixelTexture(Math.round(d * FALLEN_BUNCH_WIDTH), Math.max(3, Math.round(d * FALLEN_BUNCH_HEIGHT)), (px, k) => paintFallenBunch(px, k, color));
  }

  /** Curved finger fruit (banana): a thick arc, stem end up, with a dark tip. */
  private _crescent(color: number, _ripeness: Ripeness, d: number): Texture {
    const { w, h } = this._crescentBox(d);
    return this._draw(w, h, (g) => this._paintCrescent(g, w, h, color, true));
  }

  private _fallenCrescent(color: number, d: number): Texture {
    const { w, h } = this._crescentBox(d);
    return this._draw(w, h, (g) => this._paintCrescent(g, w, h, color, false));
  }

  private _crescentBox(d: number): { w: number; h: number } {
    return { w: Math.max(MIN_CRESCENT_PX, Math.round(d * CRESCENT_WIDTH)), h: Math.max(MIN_CRESCENT_PX - 1, Math.round(d * CRESCENT_HEIGHT)) };
  }

  /** `hanging` bends the arc downward like a fruit on the bunch; otherwise it lies flat on the ground. */
  private _paintCrescent(g: Graphics, w: number, h: number, color: number, hanging: boolean): void {
    const dark = lerpColor(color, 0x000000, SHADE_AMOUNT);
    const light = lerpColor(color, 0xffffff, LIGHT_AMOUNT);
    const thickness = Math.max(2, Math.round(h * 0.45));
    const startY = hanging ? h * 0.3 : h * 0.5;
    const endY = hanging ? h * 0.2 : h * 0.5;
    const bend = hanging ? h * 1.05 : h * 0.9;
    const arc = (dy: number, width: number, tint: number) =>
      g
        .moveTo(w * 0.1, startY + dy)
        .quadraticCurveTo(w * 0.5, bend + dy, w * 0.92, endY + dy)
        .stroke({ width, color: tint, cap: 'round' });
    arc(1, thickness, dark);
    arc(0, thickness, color);
    arc(-Math.max(1, thickness / 3), 1, light);
    g.rect(Math.round(w * 0.9), Math.max(0, Math.round(endY - 1)), 1, 2).fill(APPLE_STEM);
  }

  /** Grid pixels per logical px for the pixel-art textures. */
  private get _detail(): number {
    return Math.max(1, Math.round(this._config.tree.pixelDetail));
  }

  /** Builds a pixel-art texture of the given logical size on a `_detail`× finer grid. */
  private _pixelTexture(width: number, height: number, build: (px: PixelCanvas, k: number) => void): Texture {
    const k = this._detail;
    const px = new PixelCanvas(width * k, height * k);
    build(px, k);
    return this._draw(width, height, (g) => px.paint(g, 1 / k), k);
  }

  /** Woody trunk: tapered and root-flared, bark ridges, dark contour, grass tufts at the base. Wider than the trunk so the roots can spread. */
  private _trunk(visual: TreeVisualDefinition, state: Exclude<TreeTextureState, 'withered'>, geometry: TreeGeometry, rand: () => number): Texture {
    const bark = barkTones(visual.trunk.color);
    const seed = Math.floor(rand() * SEED_RANGE);
    const body = state === 'sapling' ? geometry.trunk.width : Math.max(MIN_TRUNK_PX, geometry.trunk.width);
    const roots = body * TRUNK_ROOT_SPREAD[state];
    // A twisted trunk bends in an S, so its texture leaves room for the bend on both sides.
    const bend = visual.trunk.twisted && state !== 'sapling' ? body * TWISTED_BEND * 2 : 0;
    const rootWidth = evenRound(body + roots * 2 + bend) + GRASS_MARGIN_PX * 2;
    const width = state === 'sapling' ? evenRound(geometry.box.width * SAPLING_GROUND_WIDTH) : rootWidth;

    return this._pixelTexture(width, geometry.trunk.height, (px, k) => {
      if (state === 'sapling') {
        this._stemColumn(px, px.width / 2, 0, px.height - 1, bark, 2 * k);
      } else {
        const pale = state === 'mature';
        if (visual.trunk.twisted) paintTwistedTrunk(px, k, bark, { cx: px.width / 2, top: 0, bottom: px.height - 1, body: body * k, spread: roots * k, seed, hollows: pale && !visual.trunk.smooth });
        else this._paintTrunk(px, bark, k, { cx: px.width / 2, top: 0, bottom: px.height - 1, body: body * k, spread: roots * k, seed, pale, straight: visual.trunk.straight === true });
        if (pale && !visual.trunk.smooth && !visual.trunk.twisted) {
          this._hollow(px, bark, px.width / 2 - body * k * 0.08, px.height * HOLLOW_HEIGHT, body * k * 0.2, px.height * 0.11, k);
          this._hollow(px, bark, px.width / 2 + body * k * 0.18, px.height * KNOT_HEIGHT, body * k * 0.09, px.height * 0.05, k);
        }
        px.outline(PIXEL_OUTLINE);
      }
      this._grassTufts(px, k, seed);
    });
  }

  /**
   * Weeping boughs (for crops whose data sets `canopy.hangingBoughs`): each leaves the crown (its start is hidden behind the leaves), arches outward and
   * drapes down toward the base as a curtain of leaf tufts that thins to the tip. The texture is as wide as the tree,
   * its bottom on the ground and its top `BOUGH_HEADROOM` into the crown above the trunk top; the view hangs it in the
   * crown, behind the canopy, so it sways and takes the canopy tint.
   */
  private _hangingBoughs(visual: TreeVisualDefinition, geometry: TreeGeometry, seed: number, boughs: readonly BoughShape[]): Texture {
    const frame = boughFrame(geometry);
    return this._pixelTexture(frame.width, frame.height, (px, k) =>
      this._paintBoughs(px, leafTones(visual.canopy.baseColor), barkTones(visual.trunk.color), k, seed, frame, boughs, boughLeafForm(visual)),
    );
  }

  private _paintBoughs(
    px: PixelCanvas,
    leaves: LeafTones,
    bark: BarkTones,
    k: number,
    seed: number,
    frame: { width: number; height: number; head: number },
    boughs: readonly BoughShape[],
    leafForm: BoughLeafForm = 'round',
  ): void {
    const { width: w, height: h } = px;
    const rand = createSeededRandom(seed + 9);
    // The boughs wear the crown's own leaves: round tufts, long drooping leaves (mango) or compound leaves (longan).
    const leafTuft: (px: PixelCanvas, cx: number, cy: number, r: number, leaves: LeafTones, seed: number, lower: number, wide: number) => void =
      leafForm === 'long'
        ? this._longLeafTuft.bind(this)
        : leafForm === 'pinnate'
          ? (canvas, cx, cy, r, tones, tuftSeed, lower) => this._pinnateTuft(canvas, cx, cy, r, tones, tuftSeed, lower, k)
          : leafForm === 'twig'
            ? (canvas, cx, cy, r, tones, tuftSeed, lower, wide) => this._boughTwig(canvas, cx, cy, r, tones, bark.mid, tuftSeed, lower, wide, k)
            : this._leafTuft.bind(this);
    const wood = new PixelCanvas(w, h);
    const foliage = new PixelCanvas(w, h);
    boughs.forEach((bough) => {
      const { side, wide } = bough;
      const tufts = Array.from({ length: BOUGH_TUFTS }, (_, i) => ({ sway: (i % 2 ? 1 : -1) * (0.3 + rand() * 0.4), size: 0.85 + rand() * 0.3 }));
      // The shared curve (also used to keep fruit on the boughs) is in logical px; the canvas is `k` times finer.
      const at = (t: number) => {
        const p = boughPoint(bough, frame, t);
        return { x: p.x * k, y: p.y * k };
      };
      let prev = at(0);
      for (let i = 1; i <= BOUGH_SEGMENTS; i++) {
        const next = at(i / BOUGH_SEGMENTS);
        const thick = Math.max(1, Math.round(2 * k * (1 - i / BOUGH_SEGMENTS)) + 1);
        wood.line(prev.x, prev.y, next.x, next.y, thick, thick, bark.mid);
        prev = next;
      }
      tufts.forEach((tuft, i) => {
        const t = 0.22 + (0.78 * i) / (BOUGH_TUFTS - 1);
        const p = at(t);
        const r = BOUGH_TUFT_RADIUS * k * tuft.size * (1.15 - t * 0.6);
        // A smaller tuft on the other side of the branch keeps the curtain full around it.
        // Shaded like the lower crown it hangs from: darker below it and on the right, away from the light.
        const lower = BOUGH_SHADE + side * 0.25 + t * 0.2;
        leafTuft(foliage, p.x - tuft.sway * r * 0.9 * wide, p.y + r * 0.4, r * 0.6, leaves, seed + i + BOUGH_TUFTS, lower + 0.3, wide);
        leafTuft(foliage, p.x + tuft.sway * r * wide, p.y, r, leaves, seed + i, lower, wide);
      });
    });
    wood.shadeEdges(bark.mid, bark.light, bark.shadow);
    foliage.outline(PIXEL_OUTLINE);
    foliage.underlay(wood);
    px.underlay(foliage);
  }

  /** One round leaf tuft, lit from the upper left with a darker underside; `lower` darkens it (crown-style depth); `wide` stretches it sideways. */
  private _leafTuft(px: PixelCanvas, cx: number, cy: number, r: number, leaves: LeafTones, seed: number, lower: number, wide = 1): void {
    const tones = [leaves.deep, leaves.dark, leaves.mid, leaves.light];
    const rx = r * wide;
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / r;
        const d = Math.sqrt(nx * nx + ny * ny);
        if (d > 1 + (hashUnit(seed, x, y) - 0.5) * CLUMP_RAGGED * 2) continue;
        let v = 1.8 - lower - (nx * 0.5 + ny * 0.8) * 0.8 + (hashUnit(seed + 1, x, y) - 0.5) * LEAF_DITHER;
        if (d > 0.65 && ny > 0.2) v -= 0.9;
        const tone = tones[Math.max(0, Math.min(3, Math.round(v)))];
        px.set(x, y, tone === leaves.light && nx < -0.1 && ny < -0.1 && hashUnit(seed + 2, x, y) > 0.7 ? leaves.spec : tone);
      }
    }
  }

  /**
   * A tuft of long pointed leaves (mango) fanning out from (cx, cy) and turning down toward the ground. Each leaf is a
   * lens lit from the upper left like `_leafTuft`, its lower half and midrib a tone darker; the lowest tips are drawn
   * first, so the upper leaves lie over them. `lower` and `wide` work as in `_leafTuft`.
   */
  private _longLeafTuft(px: PixelCanvas, cx: number, cy: number, r: number, leaves: LeafTones, seed: number, lower: number, wide = 1): void {
    const tones = [leaves.deep, leaves.dark, leaves.mid, leaves.light];
    const rand = createSeededRandom(seed);
    const width = Math.max(1, r * LONG_LEAF_WIDTH);
    const start = rand() * FULL_TURN;
    const fan = Array.from({ length: LONG_LEAF_COUNT }, (_, i) => {
      const own = start + (i * FULL_TURN) / LONG_LEAF_COUNT + (rand() - 0.5) * 0.5;
      // Turned part of the way toward straight down (pi / 2), along the shorter way round.
      const angle = own + Math.atan2(Math.sin(Math.PI / 2 - own), Math.cos(Math.PI / 2 - own)) * LONG_LEAF_DROOP;
      return { cos: Math.cos(angle), sin: Math.sin(angle), length: r * LONG_LEAF_LENGTH * (0.8 + rand() * 0.35) };
    }).sort((a, b) => b.sin - a.sin);
    fan.forEach((leaf, index) => {
      const tipX = cx + leaf.cos * leaf.length * wide;
      const tipY = cy + leaf.sin * leaf.length;
      const tilt = (leaf.cos * 0.5 + leaf.sin * 0.8) * 0.8;
      for (let y = Math.floor(Math.min(cy, tipY) - width - 1); y <= Math.ceil(Math.max(cy, tipY) + width + 1); y++) {
        for (let x = Math.floor(Math.min(cx, tipX) - width - 1); x <= Math.ceil(Math.max(cx, tipX) + width + 1); x++) {
          const dx = (x + 0.5 - cx) / wide;
          const dy = y + 0.5 - cy;
          const u = (dx * leaf.cos + dy * leaf.sin) / leaf.length;
          const v = -dx * leaf.sin + dy * leaf.cos;
          if (u < 0.08 || u > 1) continue;
          const half = width * Math.sin(Math.PI * u) ** 0.8;
          if (Math.abs(v) > half) continue;
          let tone = 1.8 - lower - tilt * u + (hashUnit(seed + index, x, y) - 0.5) * LEAF_DITHER;
          // The half of the leaf facing the ground (its normal points down) is in shade, and so is the midrib.
          if (v * leaf.cos > 0) tone -= LONG_LEAF_UNDERSIDE;
          if (half >= 1.5 && Math.abs(v) < 0.5 && u < 0.85) tone -= 1;
          const shade = tones[Math.max(0, Math.min(3, Math.round(tone)))];
          px.set(x, y, shade === leaves.light && u > 0.3 && u < 0.7 && hashUnit(seed + 2, x, y) > 0.7 ? leaves.spec : shade);
        }
      }
    });
  }

  /**
   * A twig of small leaves on a hanging bough (`canopy.twigLeaves`): it leaves the bough at (cx, cy) and hangs toward the
   * ground, spread to one side or the other; `wide` stretches it sideways as it does the round tufts.
   */
  private _boughTwig(px: PixelCanvas, cx: number, cy: number, r: number, leaves: LeafTones, twig: number, seed: number, lower: number, wide: number, k: number): void {
    const swing = (hashUnit(seed, 3, 5) - 0.5) * 2 * BOUGH_TWIG_SPREAD;
    const angle = Math.atan2(Math.sin(Math.PI / 2 + swing), Math.cos(Math.PI / 2 + swing) * wide);
    const spray: TwigSpray = { x: cx, y: cy - r * 0.6, angle, length: r * BOUGH_TWIG_LENGTH, leaf: TWIG_LEAF.mature * k, bend: TWIG_BEND * 0.5 };
    paintTwigSpray(px, spray, leaves, twig, k, seed, lower);
  }

  /**
   * Wood of a twig crown. Painted over the clump bodies, under the twigs: leaders up from the fork and a limb from the
   * nearest leader to every clump that is not on the underside. Returned: the lower part of every leader, outlined, for
   * the caller to paint over the twigs, so long branches show through the foliage.
   */
  private _twigLimbs(
    px: PixelCanvas,
    bark: BarkTones,
    k: number,
    seed: number,
    frame: { w: number; h: number; forkY: number; trunkBody: number },
    clumps: readonly { x: number; y: number; r: number }[],
    smooth: boolean,
  ): PixelCanvas {
    const { w, h, forkY, trunkBody } = frame;
    const wood = new PixelCanvas(w, h);
    const shown = new PixelCanvas(w, h);
    const limb = Math.max(3 * k, Math.round(trunkBody * 0.3));
    const lines: { x0: number; y0: number; x1: number; y1: number; thick: number }[] = [];
    const points: { x: number; y: number; thick: number }[] = [];
    const branch = (x0: number, y0: number, x1: number, y1: number, from: number, to: number): void => {
      wood.line(x0, y0, x1, y1, from, to, bark.mid);
      lines.push({ x0, y0, x1, y1, thick: (from + to) / 2 });
      for (let i = 0; i <= 12; i++) points.push({ x: x0 + ((x1 - x0) * i) / 12, y: y0 + ((y1 - y0) * i) / 12, thick: from + ((to - from) * i) / 12 });
    };
    const tipThick = Math.max(2, Math.round(limb * 0.45));
    TWIG_LEADERS.forEach(([tx, ty]) => {
      branch(w / 2, forkY, w * tx, h * ty, limb, tipThick);
      const x = w / 2 + (w * tx - w / 2) * TWIG_LEADER_SHOWN;
      const y = forkY + (h * ty - forkY) * TWIG_LEADER_SHOWN;
      shown.line(w / 2, forkY, x, y, limb, Math.max(2, Math.round(k * 1.5)), bark.mid);
    });
    clumps
      .filter((c) => c.y < forkY - c.r * 0.5)
      .forEach((c) => {
        const from = points.filter((p) => p.y >= c.y).reduce((best, p) => (Math.hypot(p.x - c.x, p.y - c.y) < Math.hypot(best.x - c.x, best.y - c.y) ? p : best), points[0]);
        if (Math.hypot(from.x - c.x, from.y - c.y) < c.r * 0.3) return;
        branch(from.x, from.y, c.x, c.y, Math.max(2, Math.round(Math.min(from.thick, limb) * 0.6)), Math.max(1, k));
      });
    wood.shadeEdges(bark.mid, bark.light, bark.shadow);
    lines.forEach((b, index) => this._woodGrain(wood, bark, b, seed + 131 * (index + 1), smooth));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (wood.filled(x, y)) px.set(x, y, wood.get(x, y));
    // The shown part keeps the bark of the full limbs under it, inside a dark outline.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (shown.filled(x, y)) shown.set(x, y, wood.get(x, y));
    shown.outline(PIXEL_OUTLINE, true);
    return shown;
  }

  /** Fills a tapered, root-flared trunk between rows `top` and `bottom` (grid px): light left, shadow right, bark ridges and grain. */
  private _paintTrunk(
    px: PixelCanvas,
    bark: BarkTones,
    k: number,
    o: { cx: number; top: number; bottom: number; body: number; spread: number; seed: number; pale?: boolean; straight?: boolean },
  ): void {
    const span = Math.max(1, o.bottom - o.top);
    for (let y = o.top; y <= o.bottom; y++) {
      const t = (y - o.top) / span;
      const flare = Math.max(0, (t - ROOT_START) / (1 - ROOT_START));
      const half = (o.body / 2) * (0.85 + 0.15 * t) + o.spread * flare ** 2;
      const lean = o.straight ? 0 : Math.round(Math.sin(Math.max(0, (t - LEAN_START) / (1 - LEAN_START)) * Math.PI) * o.body * TRUNK_LEAN);
      const left = Math.round(o.cx + lean - half);
      const right = Math.round(o.cx + lean + half);
      for (let x = left; x < right; x++) {
        const u = (x - left + 0.5) / (right - left);
        let tone = barkTone(bark, k, o.seed, u, x - lean, y, o.pale);
        if (flare > 0.5 && (Math.abs(u - 0.32) < 0.035 || Math.abs(u - 0.7) < 0.035)) tone = bark.crevice;
        px.set(x, y, tone);
      }
    }
  }

  /** Thin outlined stem: outline | `inner` px (light left half, shadow right half) | outline. */
  private _stemColumn(px: PixelCanvas, cx: number, top: number, bottom: number, bark: BarkTones, inner: number): void {
    const left = Math.floor(cx - inner / 2);
    for (let y = Math.round(top); y <= Math.round(bottom); y++) {
      px.set(left - 1, y, PIXEL_OUTLINE);
      for (let i = 0; i < inner; i++) px.set(left + i, y, inner === 1 ? bark.mid : i < inner / 2 ? bark.light : bark.shadow);
      px.set(left + inner, y, PIXEL_OUTLINE);
    }
  }

  /** A hollow in the bark: dark hole with a pale lit rim on the upper left and a shadowed lip on the lower right. */
  private _hollow(px: PixelCanvas, bark: BarkTones, cx: number, cy: number, rx: number, ry: number, k: number): void {
    const rim = k * 1.5;
    px.fillEllipse(cx, cy, rx + rim, ry + rim, (nx, ny) => (nx + ny < 0 ? bark.pale : bark.shadow));
    px.fillEllipse(cx, cy, rx, ry, (nx, ny) => (ny > 0.55 && nx > -0.3 ? bark.crevice : HOLLOW));
  }

  /** Short two-tone grass blades along the bottom rows; `span` (logical px) limits them to part of a wide texture. */
  private _grassTufts(px: PixelCanvas, k: number, seed: number, span = { from: 0, width: px.width / k }): void {
    const rand = createSeededRandom(seed + 1);
    const blades = Math.max(3, Math.round((span.width * k) / GRASS_SPACING));
    for (let i = 0; i < blades; i++) {
      const x = Math.floor(span.from * k + rand() * span.width * k);
      const tall = 1 + Math.floor(rand() * GRASS_MAX_HEIGHT * k);
      const lean = rand() < 0.5 ? -1 : 1;
      for (let dy = 0; dy < tall; dy++) {
        const shift = tall > 2 && dy >= tall * 0.6 ? lean : 0;
        const tone = dy === tall - 1 ? GRASS_BLADE_TONES[2] : dy < tall / 3 ? GRASS_BLADE_TONES[0] : GRASS_BLADE_TONES[1];
        px.set(x + shift, px.height - 1 - dy, tone);
      }
    }
  }

  /**
   * Leafy crown built from overlapping clumps, each made of small leaf tufts, laid out symmetrically about the
   * vertical axis. Upper clumps and tufts sit in front and throw a shadow onto the ones below; shading is stepped
   * from the upper left with a little dither. The trunk shows only where it enters the bottom of the crown.
   */
  /**
   * A spray of feathery compound leaves (tamarind) from (cx, cy): each leaf is a thin stalk lined with pairs of tiny
   * leaflets that shrink toward its tip, turned part of the way toward the ground; the lowest leaves are drawn first so the
   * upper ones lie over them. Leaflets facing the ground are a tone darker; `lower` darkens the spray as in `_leafTuft`.
   */
  private _pinnateTuft(px: PixelCanvas, cx: number, cy: number, r: number, leaves: LeafTones, seed: number, lower: number, k: number): void {
    const tones = [leaves.deep, leaves.dark, leaves.mid, leaves.light];
    const rand = createSeededRandom(seed);
    const start = rand() * FULL_TURN;
    const fan = Array.from({ length: PINNATE_LEAF_COUNT }, (_, i) => {
      const own = start + (i * FULL_TURN) / PINNATE_LEAF_COUNT + (rand() - 0.5) * 0.6;
      const angle = own + Math.atan2(Math.sin(Math.PI / 2 - own), Math.cos(Math.PI / 2 - own)) * PINNATE_DROOP;
      return { cos: Math.cos(angle), sin: Math.sin(angle), length: r * PINNATE_LENGTH * (0.8 + rand() * 0.35) };
    }).sort((a, b) => b.sin - a.sin);
    const step = Math.max(1.5, PINNATE_STEP * k);
    fan.forEach((leaf, index) => {
      const tilt = (leaf.cos * 0.5 + leaf.sin * 0.8) * 0.8;
      const pairs = Math.max(2, Math.floor(leaf.length / step));
      for (let i = 1; i <= pairs; i++) {
        const u = i / pairs;
        const ax = cx + leaf.cos * leaf.length * u;
        const ay = cy + leaf.sin * leaf.length * u;
        const half = PINNATE_LEAFLET * k * (1 - u * PINNATE_TAPER);
        [-1, 1].forEach((side) => {
          // Out from the stalk and a little toward its tip.
          const dx = -leaf.sin * side * 0.8 + leaf.cos * 0.6;
          const dy = leaf.cos * side * 0.8 + leaf.sin * 0.6;
          const lx = ax + dx * half;
          const ly = ay + dy * half;
          let tone = PINNATE_LIGHT - lower - tilt * u + (hashUnit(seed + index, Math.round(lx), Math.round(ly)) - 0.5) * LEAF_DITHER;
          if (leaf.cos * side > 0) tone -= PINNATE_UNDERSIDE;
          const shade = tones[Math.max(0, Math.min(3, Math.round(tone)))];
          const lit = shade === leaves.light && hashUnit(seed + 2, Math.round(lx), Math.round(ly)) > 0.75;
          this._leaflet(px, lx, ly, dx, dy, half, Math.max(0.7, half * 0.4), lit ? leaves.spec : shade, leaves.deep);
        });
      }
      px.line(cx, cy, cx + leaf.cos * leaf.length, cy + leaf.sin * leaf.length, 1, 1, leaves.dark);
    });
  }

  /**
   * One leaflet: an ellipse centred on (x, y) along the unit direction (dx, dy), `half` long and `width` wide each way,
   * inside a rim of `edge` one grid pixel wide, which keeps it apart from the leaflets and leaves under it.
   */
  private _leaflet(px: PixelCanvas, x: number, y: number, dx: number, dy: number, half: number, width: number, color: number, edge: number): void {
    const reach = Math.ceil(half + 2);
    for (let yy = Math.floor(y - reach); yy <= Math.ceil(y + reach); yy++) {
      for (let xx = Math.floor(x - reach); xx <= Math.ceil(x + reach); xx++) {
        const ox = xx + 0.5 - x;
        const oy = yy + 0.5 - y;
        const along = ox * dx + oy * dy;
        const across = oy * dx - ox * dy;
        if ((along / half) ** 2 + (across / width) ** 2 <= 1) px.set(xx, yy, color);
        else if ((along / (half + 1)) ** 2 + (across / (width + 1)) ** 2 <= 1) px.set(xx, yy, edge);
      }
    }
  }

  private _canopy(visual: TreeVisualDefinition, state: Exclude<TreeTextureState, 'withered'>, geometry: TreeGeometry, rand: () => number): Texture {
    const leaves = leafTones(visual.canopy.baseColor);
    if (state === 'sapling') return this._twig(visual, geometry.canopy, leaves);

    const bark = barkTones(visual.trunk.color);
    const seed = Math.floor(rand() * SEED_RANGE);
    const { radius } = CANOPY_CLUMPS[state];
    const cone = visual.canopy.shape === 'cone';
    const sparse = !cone && visual.canopy.sparse === true;
    const longLeaves = !cone && visual.canopy.longLeaves === true;
    const pinnate = !cone && !longLeaves && visual.canopy.pinnateLeaves === true;
    const twiggy = !cone && !longLeaves && !pinnate && visual.canopy.twigLeaves === true;
    // Clumps are sized by the crown's height, so a twig crown wider than tall gets more of them to keep its edge full.
    const stretch = twiggy ? Math.max(1, geometry.canopy.width / geometry.canopy.height) : 1;
    const outer = Math.round(CANOPY_CLUMPS[state].outer * stretch);
    const inner = Math.round(CANOPY_CLUMPS[state].inner * stretch);

    return this._pixelTexture(geometry.canopy.width, geometry.canopy.height, (px, k) => {
      const { width: w, height: h } = px;
      const centre = { x: w / 2, y: h / 2 };
      const r = Math.min(w, h) * radius;

      // Mirrored pairs of outer clumps share their jitter so both halves of the crown match. Clumps below `underside`
      // are lifted onto it, giving a wide dome whose underside is high in the middle (room for the branches beneath)
      // and droops toward the sides.
      const clumps: { x: number; y: number; r: number }[] = [];
      if (cone) {
        const tiers = CONE_TIERS[state];
        const coneR = r * CONE_CLUMP_SCALE;
        const apex = coneR * 1.1;
        const base = h * CONE_BASE;
        for (let i = 0; i < tiers; i++) {
          const t = i / (tiers - 1);
          const half = (w / 2 - coneR * CROWN_SIDE_MARGIN) * (CONE_APEX_WIDTH + (1 - CONE_APEX_WIDTH) * t);
          const n = i === 0 ? 1 : Math.max(2, Math.round((2 * half) / (coneR * CONE_SPACING)) + 1);
          for (let j = 0; j < n; j++) {
            const side = n === 1 ? 0 : (j / (n - 1)) * 2 - 1;
            const jitter = (rand() - 0.5) * coneR * 0.3;
            clumps.push({ x: centre.x + side * half + jitter, y: apex + t * (base - apex) + (rand() - 0.5) * coneR * 0.4 + Math.abs(side) * coneR * 0.35, r: coneR * (0.9 + rand() * 0.2) });
          }
        }
      } else if (sparse) {
        const clumpR = longLeaves ? r * LONG_LEAF_CLUMP : r;
        clumps.push(...this._sparseClumps(w, h, clumpR, state, rand));
        // The limbs under the crown reach past the open clumps, so each ends in a clump of its own: no branch is left bare.
        if (state === 'mature') clumps.push(...UNDER_LIMBS.map(([tx, ty]) => ({ x: w * tx, y: h * ty, r: clumpR * SPARSE_CLUMP_SCALE * SPARSE_LIMB_TIP })));
      } else {
        const underside = (x: number) => centre.y + (h / 2 - r) * CROWN_UNDERSIDE + ((x - centre.x) / (w / 2)) ** 2 * h * CROWN_DROOP;
        // `canopy.taper`: a teardrop instead of an ellipse, narrow at the top and widest low down (cos θ · (1 + taper · sin θ),
        // scaled so its widest point still fills the texture), with a sharper tip.
        const taper = visual.canopy.taper ?? 0;
        const peakSin = taper > 0 ? (Math.sqrt(1 + 8 * taper * taper) - 1) / (4 * taper) : 0;
        const peak = Math.sqrt(1 - peakSin * peakSin) * (1 + taper * peakSin);
        const across = (angle: number) => (Math.cos(angle) * (1 + taper * Math.sin(angle))) / peak;
        const point = CROWN_POINT + TAPER_POINT * taper;
        clumps.push({ x: centre.x, y: centre.y, r });
        const outerJitter = Array.from({ length: outer }, () => ({ angle: (rand() - 0.5) * 0.25, size: 0.88 + rand() * 0.2 }));
        for (let i = 0; i < outer; i++) {
          const pair = Math.min(i, (outer - i) % outer);
          const mirror = i > outer / 2 ? -1 : 1;
          const angle = -Math.PI / 2 + (i * FULL_TURN) / outer + (pair === 0 ? 0 : outerJitter[pair].angle * mirror);
          const cr = r * outerJitter[pair].size;
          const crest = Math.max(0, -Math.sin(angle)) ** 1.5;
          const x = centre.x + across(angle) * (w / 2 - cr * CROWN_SIDE_MARGIN) * (1 - point * crest);
          const y = centre.y + Math.sin(angle) * (h / 2 - cr * 1.15);
          clumps.push({ x, y: Math.min(y, underside(x)), r: cr });
        }
        for (let i = 0; i < inner - 1; i++) {
          const angle = -Math.PI / 2 + ((i + 0.5) * FULL_TURN) / (inner - 1);
          const crest = Math.max(0, -Math.sin(angle)) ** 2;
          const x = centre.x + across(angle) * (w / 2 - r) * INNER_RING * (1 - point * crest);
          const y = centre.y + Math.sin(angle) * (h / 2 - r) * INNER_RING;
          clumps.push({ x, y: Math.min(y, underside(x)), r });
        }
      }
      clumps.sort((a, b) => b.y - a.y);

      const tones = [leaves.deep, leaves.dark, leaves.mid, leaves.light];
      const sprays: { spray: TwigSpray; seed: number; lower: number }[] = [];
      clumps.forEach((c) => {
        const lower = ((c.y - centre.y) / (h / 2)) * 0.8 + ((c.x - centre.x) / (w / 2)) * 0.3;
        const tuftR = Math.max(2.5, c.r * TUFT_RADIUS);
        const count = Math.max(2, Math.round((c.r / tuftR) ** 2 * TUFT_DENSITY * (cone ? CONE_DENSITY : sparse ? SPARSE_DENSITY : pinnate ? PINNATE_DENSITY : twiggy ? TWIG_DENSITY : 1)));
        const tufts = Array.from({ length: count }, () => {
          const angle = rand() * FULL_TURN;
          const reach = Math.sqrt(rand()) * (c.r - tuftR * 0.6) * (longLeaves ? LONG_LEAF_REACH : pinnate ? PINNATE_REACH : twiggy ? TWIG_REACH : 1);
          return { x: c.x + Math.cos(angle) * reach, y: c.y + Math.sin(angle) * reach };
        }).sort((a, b) => b.y - a.y);

        // Dark clump body first, so the gaps between tufts read as depth instead of holes.
        const body = c.r * (cone ? CONE_BODY : longLeaves ? LONG_LEAF_BODY : pinnate ? PINNATE_BODY : twiggy ? TWIG_BODY : sparse ? SPARSE_BODY : 0.92);
        px.fillEllipse(c.x, c.y, body, body, (_nx, ny) => (ny < -0.3 - lower * 0.3 ? leaves.dark : leaves.deep));
        if (twiggy) {
          // Twigs point away from the crown centre, rising a little; they are painted once every clump body is down,
          // after the limbs, so the wood shows between them.
          tufts.forEach((t, i) => {
            const cnx = (t.x - c.x) / c.r;
            const cny = (t.y - c.y) / c.r;
            const rim = Math.hypot(cnx, cny) > 0.6 && cny > 0.15 ? 0.8 : 0;
            const spin = rand();
            const away = Math.hypot(t.x - centre.x, t.y - centre.y) < r * TWIG_CENTRE ? spin * FULL_TURN : Math.atan2(t.y - centre.y, t.x - centre.x) + (spin - 0.5) * 1.2;
            const angle = away + Math.atan2(Math.sin(-Math.PI / 2 - away), Math.cos(-Math.PI / 2 - away)) * TWIG_RISE;
            sprays.push({
              spray: { x: t.x, y: t.y, angle, length: tuftR * TWIG_LENGTH * (0.8 + rand() * 0.4), leaf: TWIG_LEAF[state] * k, bend: TWIG_BEND },
              seed: seed + 97 * (i + 1) + Math.round(c.x * 13 + c.y * 7),
              lower: lower + (cnx * 0.55 + cny * 0.85) * 1.5 + rim,
            });
          });
          return;
        }
        if (pinnate) {
          tufts.forEach((t, i) => {
            const cnx = (t.x - c.x) / c.r;
            const cny = (t.y - c.y) / c.r;
            const rim = Math.hypot(cnx, cny) > 0.6 && cny > 0.15 ? 0.8 : 0;
            this._pinnateTuft(px, t.x, t.y, tuftR, leaves, seed + 97 * (i + 1) + Math.round(c.x * 13 + c.y * 7), lower + (cnx * 0.55 + cny * 0.85) * 1.5 + rim, k);
          });
          return;
        }
        if (longLeaves) {
          // Each tuft is shaded by where it sits in its clump, as the round tufts are pixel by pixel.
          tufts.forEach((t, i) => {
            const cnx = (t.x - c.x) / c.r;
            const cny = (t.y - c.y) / c.r;
            const rim = Math.hypot(cnx, cny) > 0.6 && cny > 0.15 ? 0.8 : 0;
            this._longLeafTuft(px, t.x, t.y, tuftR, leaves, seed + 97 * (i + 1) + Math.round(c.x * 13 + c.y * 7), lower + (cnx * 0.55 + cny * 0.85) * 1.5 + rim);
          });
          return;
        }
        tufts.forEach((t) => {
          for (let y = Math.floor(t.y - tuftR - 1); y <= Math.ceil(t.y + tuftR + 1); y++) {
            for (let x = Math.floor(t.x - tuftR - 1); x <= Math.ceil(t.x + tuftR + 1); x++) {
              const tnx = (x + 0.5 - t.x) / tuftR;
              const tny = (y + 0.5 - t.y) / tuftR;
              const td = Math.sqrt(tnx * tnx + tny * tny);
              if (td > 1 + (hashUnit(seed, x, y) - 0.5) * CLUMP_RAGGED) continue;
              const cnx = (x + 0.5 - c.x) / c.r;
              const cny = (y + 0.5 - c.y) / c.r;
              let v = 1.8 - (cnx * 0.55 + cny * 0.85) * 1.5 - lower - (tnx * 0.5 + tny * 0.8) * 0.8;
              v += (hashUnit(seed + 1, x, y) - 0.5) * LEAF_DITHER;
              if (td > 0.65 && tny > 0.25) v -= 0.8;
              if (Math.sqrt(cnx * cnx + cny * cny) > 0.78 && cny > 0.15) v -= 1.1;
              const tone = tones[Math.max(0, Math.min(3, Math.round(v)))];
              px.set(x, y, tone === leaves.light && tnx < -0.1 && tny < -0.1 && hashUnit(seed + 2, x, y) > 0.7 ? leaves.spec : tone);
            }
          }
        });
      });

      // Branches fan out from the trunk top under the flat underside (behind the leaves); the trunk stub joins them.
      const forkY = Math.round(h * FORK_HEIGHT);
      const trunkBody = Math.max(MIN_TRUNK_PX, geometry.trunk.width) * k;
      if (twiggy) {
        const shown = this._twigLimbs(px, bark, k, seed, { w, h, forkY, trunkBody }, clumps, visual.trunk.smooth === true);
        const paint = ({ spray, seed: own, lower }: (typeof sprays)[number]) => paintTwigSpray(px, spray, leaves, bark.mid, k, own, lower);
        sprays.forEach(paint);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (shown.filled(x, y)) px.set(x, y, shown.get(x, y));
        const onLeader = (s: TwigSpray) => shown.filled(Math.round(s.x), Math.round(s.y)) || shown.filled(Math.round(s.x + s.leaf * 0.6), Math.round(s.y)) || shown.filled(Math.round(s.x - s.leaf * 0.6), Math.round(s.y));
        sprays.filter((s) => onLeader(s.spray) && hashUnit(s.seed, 11, 13) < TWIG_LEADER_COVER).forEach(paint);
      }
      const wood = new PixelCanvas(w, h);
      const limb = Math.max(3 * k, Math.round(trunkBody * 0.3));
      const branches: { x0: number; y0: number; x1: number; y1: number; thick: number }[] = [];
      const branch = (x0: number, y0: number, x1: number, y1: number, from: number, to: number): void => {
        wood.line(x0, y0, x1, y1, from, to, bark.mid);
        branches.push({ x0, y0, x1, y1, thick: (from + to) / 2 });
      };
      if (state === 'mature') UNDER_LIMBS.forEach(([tx, ty]) => branch(w / 2, h * 0.95, w * tx, h * ty, limb, Math.max(3, Math.round(limb * 0.7))));
      if (sparse) {
        // Each clump sits on a limb of its own, which shows through the gaps of the open crown.
        clumps.forEach((c) => branch(w / 2, h * 0.95, c.x, c.y + c.r * 0.35, Math.max(3, Math.round(limb * 0.85)), Math.max(2, Math.round(limb * 0.4))));
      }
      if (cone) {
        // A central leader up to the apex and a limb to every clump, so no leaf cluster hangs in the air.
        const apexY = Math.min(...clumps.map((c) => c.y));
        const leader = Math.max(limb, 2 * k + 1);
        branch(w / 2, h * 0.95, w / 2, apexY, leader, Math.max(2, Math.round(leader * 0.5)));
        clumps.forEach((c) => {
          const reach = Math.abs(c.x - w / 2);
          if (reach < 2) return;
          branch(w / 2, Math.min(h * 0.95, c.y + reach * 0.6), c.x, c.y, Math.max(2, Math.round(leader * 0.6)), 2);
        });
      }
      wood.shadeEdges(bark.mid, bark.light, bark.shadow);
      branches.forEach((b, index) => this._woodGrain(wood, bark, b, seed + 101 * (index + 1), visual.trunk.smooth === true));
      wood.outline(PIXEL_OUTLINE, true);
      const stub = new PixelCanvas(w, h);
      if (visual.trunk.twisted) paintTwistedTrunk(stub, k, bark, { cx: w / 2, top: forkY, bottom: h - 1, body: trunkBody * 0.85, spread: 0, seed });
      else this._paintTrunk(stub, bark, k, { cx: w / 2, top: forkY, bottom: h - 1, body: trunkBody * 0.85, spread: 0, seed, pale: state === 'mature', straight: visual.trunk.straight === true });
      stub.outline(PIXEL_OUTLINE, true);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (y >= forkY && stub.filled(x, y)) px.set(x, y, stub.get(x, y));
          else if (!px.filled(x, y) && wood.filled(x, y)) px.set(x, y, wood.get(x, y));
        }
      }
      px.outline(PIXEL_OUTLINE, true);
    });
  }

  /**
   * Open crown of leafy twigs (`canopy.broadLeaves`, guava). Each twig grows from a limb and carries opposite pairs of broad
   * veined leaves (`paintLeafSpray`). A twig sits just above every group of fruit slots, so the fruit hangs among leaves;
   * the others are scattered over the dome, apart enough for the limbs to show between them. Every twig is joined to the
   * nearest wood at or below its base. With `trunk.lowBranches` the texture reaches the ground: the whole trunk is painted
   * in it and limbs leave it from near the foot up to a low fork; otherwise they leave the trunk top, like the other crowns.
   */
  private _broadLeafCrown(visual: TreeVisualDefinition, state: 'young' | 'mature', geometry: TreeGeometry, rand: () => number): Texture {
    const leaves = leafTones(visual.canopy.baseColor);
    const bark = barkTones(visual.trunk.color);
    const seed = Math.floor(rand() * SEED_RANGE);
    const low = crownReachesGround(visual, state);
    const { unitPx } = this._config.tree;
    const grown = treeGeometry(visual, 'mature', unitPx).canopy;

    return this._pixelTexture(geometry.canopy.width, geometry.canopy.height, (px, k) => {
      const { width: w, height: h } = px;
      const cx = w / 2;
      const trunkPx = geometry.trunk.height * k;
      const trunkBody = Math.max(MIN_TRUNK_PX, geometry.trunk.width) * k;
      const fork = low ? Math.round(h - trunkPx) : Math.round(h * FORK_HEIGHT);
      const leaf = BROAD_LEAF_SIZE[state] * unitPx * k;
      const reach = leaf * BROAD_REACH;
      const top = reach * 1.05;
      const bottom = low ? h - trunkPx * BROAD_LOWEST_TWIG : h * SPARSE_UNDERSIDE;
      const rx = w / 2 - reach * 1.05;
      const ry = (bottom - top) / 2;
      const cy = (top + bottom) / 2;

      // Slots are authored for the mature crown; a younger one holds its buds at the same share of its size.
      const twigs: { x: number; y: number; r: number }[] = fruitGroups(visual.fruit?.slots ?? [], BROAD_FRUIT_GROUP).map((g) => ({
        x: cx + (g.x * unitPx * k * geometry.canopy.width) / grown.width,
        y: Math.max(top, Math.min(bottom, h / 2 + (g.y * unitPx * k * geometry.canopy.height) / grown.height - reach * BROAD_ANCHOR_LIFT)),
        r: reach,
      }));
      const apart = (x: number, y: number, r: number) => twigs.every((t) => Math.hypot(t.x - x, t.y - y) >= (t.r + r) * BROAD_GAP);
      if (apart(cx, top, reach)) twigs.push({ x: cx, y: top, r: reach });
      for (let tries = 0; tries < BROAD_TRIES && twigs.length < BROAD_TWIGS[state]; tries++) {
        const angle = rand() * FULL_TURN;
        const out = Math.sqrt(rand());
        const x = cx + Math.cos(angle) * out * rx;
        const y = cy + Math.sin(angle) * out * ry;
        const r = reach * (0.85 + rand() * 0.25);
        // The trunk stays clear below the crown.
        if (y > fork - reach * 0.4 && Math.abs(x - cx) < trunkBody / 2 + reach * 0.8) continue;
        if (apart(x, y, r)) twigs.push({ x, y, r });
      }

      // Wood: the trunk (low fork) or its stub, leaders up from the fork, and a limb to every twig.
      const limb = Math.max(3 * k, Math.round(trunkBody * 0.32));
      const wood = new PixelCanvas(w, h);
      const lines: { x0: number; y0: number; x1: number; y1: number; thick: number }[] = [];
      const points: { x: number; y: number; thick: number }[] = [];
      const branch = (x0: number, y0: number, x1: number, y1: number, from: number, to: number): void => {
        wood.line(x0, y0, x1, y1, from, to, bark.mid);
        lines.push({ x0, y0, x1, y1, thick: (from + to) / 2 });
        for (let i = 0; i <= 12; i++) points.push({ x: x0 + ((x1 - x0) * i) / 12, y: y0 + ((y1 - y0) * i) / 12, thick: from + ((to - from) * i) / 12 });
      };
      const lowest = low ? h - trunkPx * BROAD_LOWEST_LIMB : fork;
      for (let y = fork; y <= lowest; y += k) points.push({ x: cx, y, thick: trunkBody * 0.6 });
      BROAD_LEADERS.forEach(([fx, fy]) => {
        const x = cx + w * fx + (rand() - 0.5) * reach * 0.4;
        const y = top + (fork - top) * fy + (rand() - 0.5) * reach * 0.4;
        branch(cx + Math.sign(fx) * trunkBody * 0.15, fork + limb * 0.5, x, y, limb, Math.max(2, Math.round(limb * 0.55)));
      });
      const sprays = twigs
        .sort((a, b) => b.y - a.y)
        .map((t) => {
          const away = Math.atan2(t.y - fork, t.x - cx);
          const angle = away + Math.atan2(Math.sin(-Math.PI / 2 - away), Math.cos(-Math.PI / 2 - away)) * BROAD_RISE;
          const base = { x: t.x - Math.cos(angle) * t.r * BROAD_TWIG_BACK, y: t.y - Math.sin(angle) * t.r * BROAD_TWIG_BACK };
          // The nearest wood below the base, preferring a limb that rises about as much as it reaches out.
          const cost = (p: { x: number; y: number }) => Math.hypot(p.x - base.x, p.y - base.y) + Math.abs(Math.abs(p.x - base.x) - (p.y - base.y)) * BROAD_LIMB_SLANT;
          const below = points.filter((p) => p.y >= base.y - t.r * 0.2);
          const from = (below.length > 0 ? below : points).reduce((best, p) => (cost(p) < cost(best) ? p : best));
          branch(from.x, from.y, base.x, base.y, Math.max(2, Math.min(from.thick, limb) * 0.6), Math.max(1, k));
          return { x: base.x, y: base.y, angle, length: t.r * BROAD_TWIG_LENGTH, leaf: leaf * (t.r / reach) };
        });
      wood.shadeEdges(bark.mid, bark.light, bark.shadow);
      lines.forEach((b, index) => this._woodGrain(wood, bark, b, seed + 101 * (index + 1), visual.trunk.smooth === true));

      const stub = new PixelCanvas(w, h);
      const pale = state === 'mature';
      const spread = low ? Math.max(MIN_TRUNK_PX, geometry.trunk.width) * TRUNK_ROOT_SPREAD[state] * k : 0;
      const body = low ? trunkBody : trunkBody * 0.85;
      if (visual.trunk.twisted) paintTwistedTrunk(stub, k, bark, { cx, top: fork, bottom: h - 1, body, spread, seed, hollows: low && pale && !visual.trunk.smooth });
      else this._paintTrunk(stub, bark, k, { cx, top: fork, bottom: h - 1, body, spread, seed, pale });
      if (low && pale && !visual.trunk.smooth && !visual.trunk.twisted) {
        this._hollow(stub, bark, cx - body * 0.08, h - trunkPx * (1 - HOLLOW_HEIGHT), body * 0.2, trunkPx * 0.11, k);
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (stub.filled(x, y)) wood.set(x, y, stub.get(x, y));
      wood.outline(PIXEL_OUTLINE, true);

      sprays.forEach((spray, i) => {
        const lower = ((spray.y - cy) / (ry || 1)) * 0.4 + ((spray.x - cx) / (w / 2)) * 0.3;
        paintLeafSpray(px, spray, leaves, bark.mid, k, seed + 211 * (i + 1), lower);
      });
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (y >= fork && stub.filled(x, y)) px.set(x, y, wood.get(x, y));
          else if (!px.filled(x, y) && wood.filled(x, y)) px.set(x, y, wood.get(x, y));
        }
      }
      px.outline(PIXEL_OUTLINE, true);
      if (low) this._grassTufts(px, k, seed, { from: (w / k - body / k - spread * 2 / k) / 2, width: (body + spread * 2) / k });
    });
  }

  /**
   * Open crown (`canopy.sparse`): separate clumps scattered over the dome, kept apart so the sky and the limbs show
   * between them. One clump crowns the top; the others are tried at random spots and kept only when far enough from all.
   */
  private _sparseClumps(w: number, h: number, r: number, state: 'young' | 'mature', rand: () => number): { x: number; y: number; r: number }[] {
    const cr = r * SPARSE_CLUMP_SCALE;
    const rx = w / 2 - cr * CROWN_SIDE_MARGIN;
    const ry = h / 2 - cr * 1.15;
    const centre = { x: w / 2, y: h / 2 - cr * 0.2 };
    const clumps = [{ x: centre.x, y: centre.y - ry * 0.85, r: cr }];
    for (let tries = 0; tries < SPARSE_TRIES && clumps.length < SPARSE_CLUMPS[state]; tries++) {
      const angle = rand() * FULL_TURN;
      const reach = Math.sqrt(rand());
      const x = centre.x + Math.cos(angle) * reach * rx;
      // The flat underside stays clear for the limbs.
      const y = Math.min(centre.y + Math.sin(angle) * reach * ry, h * SPARSE_UNDERSIDE);
      const size = cr * (0.8 + rand() * 0.35);
      if (clumps.every((c) => Math.hypot(c.x - x, c.y - y) >= (c.r + size) * SPARSE_GAP)) clumps.push({ x, y, r: size });
    }
    return clumps;
  }

  /** Sapling crown: a slim outlined stem with alternate side shoots, each carrying small outlined leaves. */
  private _twig(visual: TreeVisualDefinition, size: TextureSize, leaves: LeafTones): Texture {
    const bark = barkTones(visual.trunk.color);
    return this._pixelTexture(size.width, size.height, (foliage, k) => {
      const { width: w, height: h } = foliage;
      const cx = w / 2;
      const stem = new PixelCanvas(w, h);
      this._stemColumn(stem, cx, h * 0.55, h - 1, bark, 2 * k);
      this._stemColumn(stem, cx, h * TWIG_TOP, h * 0.55, bark, k);

      TWIG_SHOOTS.forEach(([fromY, toX, toY]) => {
        const tip = { x: cx + w * toX, y: h * toY };
        stem.line(cx, h * fromY, tip.x, tip.y, k, 1, bark.mid);
        const angle = Math.atan2(tip.y - h * fromY, tip.x - cx);
        this._leaf(foliage, tip.x, tip.y, angle, k, leaves);
        this._leaf(foliage, (cx + tip.x) / 2, (h * fromY + tip.y) / 2 + 1.5 * k, angle + Math.PI / 3, k, leaves);
      });
      TWIG_TOP_LEAVES.forEach((angle) => this._leaf(foliage, cx + Math.cos(angle) * 3 * k, h * TWIG_TOP + Math.sin(angle) * 2.5 * k, angle, k, leaves));
      foliage.outline(PIXEL_OUTLINE);
      foliage.underlay(stem);
    });
  }

  /** Pointed lens-shaped leaf centred on (x, y) along `angle`: light upper half, mid lower half, a darker midrib when wide enough. */
  private _leaf(px: PixelCanvas, x: number, y: number, angle: number, k: number, leaves: LeafTones): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const length = LEAF_LENGTH * k;
    const width = LEAF_WIDTH * k;
    const reach = Math.ceil(length);
    for (let yy = Math.floor(y - reach); yy <= Math.ceil(y + reach); yy++) {
      for (let xx = Math.floor(x - reach); xx <= Math.ceil(x + reach); xx++) {
        const dx = xx + 0.5 - x;
        const dy = yy + 0.5 - y;
        const u = (dx * cos + dy * sin) / length;
        const v = -dx * sin + dy * cos;
        if (Math.abs(u) > 1 || Math.abs(v) > width * (1 - u * u)) continue;
        const rib = k > 1 && Math.abs(v) < 0.5 && Math.abs(u) < 0.7;
        px.set(xx, yy, rib ? leaves.dark : dy < 0 ? leaves.light : leaves.mid);
      }
    }
  }

  /** Dead tree: grey root-flared trunk with a hollow (unless `smooth`), gnarled outlined limbs and thin bare twigs. */
  /**
   * Wood grain along one dead limb: a lit streak on its upper-left side, a shaded one opposite, and a broken dark crack
   * between them, with a few pale flecks. Only plain bark pixels are touched, so the silhouette and edge shading stay.
   */
  private _woodGrain(wood: PixelCanvas, bark: BarkTones, limb: { x0: number; y0: number; x1: number; y1: number; thick: number }, seed: number, smooth: boolean): void {
    const length = Math.hypot(limb.x1 - limb.x0, limb.y1 - limb.y0);
    if (length < 2) return;
    const dx = (limb.x1 - limb.x0) / length;
    const dy = (limb.y1 - limb.y0) / length;
    // Offset along the normal (-dy, dx), signed so that positive points toward the light (upper left).
    const lit = 0.6 * dy - 0.8 * dx >= 0 ? 1 : -1;
    const reach = limb.thick * 0.28;
    const stripes: { offset: number; color: number; broken: number }[] =
      limb.thick >= 3
        ? [
            { offset: lit * reach, color: bark.light, broken: 0.25 },
            { offset: 0, color: bark.crevice, broken: 0.55 },
            { offset: -lit * reach, color: bark.shadow, broken: 0.2 },
          ]
        : [{ offset: 0, color: bark.crevice, broken: 0.6 }];
    stripes.forEach((stripe, n) => {
      for (let t = 0; t <= length; t += 0.5) {
        if (hashUnit(seed + n * 31, Math.floor(t / 3), n) < stripe.broken) continue;
        const wobble = smooth ? 0 : (hashUnit(seed + 7, Math.floor(t / 4), n) - 0.5) * 0.8;
        const x = Math.round(limb.x0 + dx * t - dy * (stripe.offset + wobble));
        const y = Math.round(limb.y0 + dy * t + dx * (stripe.offset + wobble));
        if (wood.get(x, y) === bark.mid) wood.set(x, y, stripe.color);
      }
    });
    if (smooth || limb.thick < 4) return;
    for (let t = 1; t < length; t += 3) {
      if (hashUnit(seed + 13, Math.floor(t), 5) < 0.7) continue;
      const x = Math.round(limb.x0 + dx * t);
      const y = Math.round(limb.y0 + dy * t);
      if (wood.get(x, y) === bark.mid) wood.set(x, y, bark.pale);
    }
  }

  private _withered(box: TextureSize, rand: () => number, smooth = false): Texture {
    const bark = barkTones(WITHERED_BARK);
    const seed = Math.floor(rand() * SEED_RANGE);
    return this._pixelTexture(box.width, box.height, (wood, k) => {
      const { width: w, height: h } = wood;
      const cx = w / 2;
      const top = Math.round(h * WITHERED_TRUNK_TOP);
      const body = Math.max(4 * k, Math.round(w * 0.18));
      const twigs = new PixelCanvas(w, h);
      this._paintTrunk(wood, bark, k, { cx, top, bottom: h - 1, body, spread: w * 0.16, seed });
      const limbs: { x0: number; y0: number; x1: number; y1: number; thick: number }[] = [];

      const grow = (x: number, y: number, angle: number, length: number, thick: number, depth: number): void => {
        const bend = angle + (rand() - 0.5) * 0.5;
        const mid = { x: x + Math.sin(angle) * length * 0.5, y: y - Math.cos(angle) * length * 0.5 };
        const end = { x: mid.x + Math.sin(bend) * length * 0.5, y: mid.y - Math.cos(bend) * length * 0.5 };
        const target = thick >= 2 ? wood : twigs;
        const color = thick >= 2 ? bark.mid : depth % 2 === 0 ? bark.shadow : bark.mid;
        const next = Math.max(1, Math.round(thick * 0.62));
        target.line(x, y, mid.x, mid.y, thick, thick, color);
        target.line(mid.x, mid.y, end.x, end.y, thick, next, color);
        if (thick >= 2) {
          limbs.push({ x0: x, y0: y, x1: mid.x, y1: mid.y, thick });
          limbs.push({ x0: mid.x, y0: mid.y, x1: end.x, y1: end.y, thick: (thick + next) / 2 });
        }
        if (depth === 0) return;
        const spread = 0.35 + rand() * 0.3;
        grow(end.x, end.y, bend - spread, length * 0.72, next, depth - 1);
        grow(end.x, end.y, bend + spread, length * 0.72, next, depth - 1);
      };
      WITHERED_LIMBS.forEach((angle, i) => grow(cx + angle * body * 0.35, top + k + (i % 2) * 4 * k, angle, h * WITHERED_LIMB_LENGTH, 3 * k, WITHERED_DEPTH));

      wood.shadeEdges(bark.mid, bark.light, bark.shadow);
      limbs.forEach((limb, index) => this._woodGrain(wood, bark, limb, seed + index, smooth));
      if (!smooth) wood.fillEllipse(Math.round(cx), Math.round(top + (h - top) * 0.4), 1.4 * k, 2.2 * k, PIXEL_OUTLINE);
      for (let i = 0; i < 3; i++) {
        const x = Math.round(cx + (rand() - 0.5) * body * 0.6);
        const y = Math.round(top + (h - top) * (0.55 + rand() * 0.25));
        for (let dy = 0; dy < (3 + Math.floor(rand() * 3)) * k; dy++) if (wood.filled(x, y + dy)) wood.set(x, y + dy, bark.crevice);
      }
      wood.outline(PIXEL_OUTLINE);
      wood.underlay(twigs);
      for (let i = 0; i < 6 * k; i++) wood.set(Math.floor(cx + (rand() - 0.5) * w * 0.7), h - 1 - Math.floor(rand() * k), bark.crevice);
    });
  }

  /** Round fruit: outlined, shaded from the upper left, a specular glint, stem and (when ripe) a leaf. */
  private _apple(color: number, ripeness: Ripeness, d: number): Texture {
    return this._pixelTexture(d, d, (px, k) => {
      const size = px.width;
      const radius = (size - k) / 2;
      this._fruitBody(px, size / 2, k + radius, radius, radius, color, k);
      const stemX = Math.floor(size / 2 - k / 2);
      for (let y = 0; y < k + 1; y++) for (let x = 0; x < Math.max(1, k - 1); x++) px.set(stemX + x, y, APPLE_STEM);
      if (ripeness === 'ripe') for (let x = 1; x <= 2 * k; x++) px.set(stemX + x, Math.min(k - 1, Math.floor(x / k)), APPLE_LEAF);
    });
  }

  private _fallenApple(color: number, d: number): Texture {
    const h = Math.max(3, Math.round(d * FALLEN_FLATTEN));
    return this._pixelTexture(d, h, (px, k) => this._fruitBody(px, px.width / 2, px.height / 2, px.width / 2, px.height / 2, color, k));
  }

  /**
   * Hairy fruit (rambutan): a round body as `_apple` draws it, ringed with soft spines that curl the same way round the
   * fruit, dark on the shaded lower right and fading to pale yellow-green tips, with short curls across the skin. A
   * hanging fruit has no spines under its stem (and a leaf there when ripe); a fallen one lies a little squashed.
   */
  private _hairy(color: number, ripeness: Ripeness, d: number, hanging: boolean): Texture {
    const k = this._detail;
    const hair = Math.max(MIN_HAIR_PX, Math.round(d * k * HAIRY_LENGTH));
    const margin = Math.ceil(hair / k);
    const width = d + 2 * margin;
    const height = hanging ? width + 1 : Math.max(3, Math.round(width * (1 + FALLEN_FLATTEN) / 2));
    return this._pixelTexture(width, height, (px) => {
      const rx = (d * k - k) / 2;
      const ry = hanging ? rx : rx * FALLEN_FLATTEN;
      const cx = px.width / 2;
      const cy = px.height - margin * k - ry - (hanging ? 0 : 0.5);
      this._fruitBody(px, cx, cy, rx, ry, color, k);
      const small = Math.min(rx, ry) < SMALL_FRUIT_RADIUS * k;
      const lit = lerpColor(color, APPLE_HIGHLIGHT, 0.2);
      const shaded = lerpColor(color, PIXEL_OUTLINE, small ? 0.3 : 0.45);
      const tip = lerpColor(color, HAIRY_TIP, 0.7);

      // Spines round the rim, each leaving the skin square to it and curling clockwise as it goes out.
      const count = Math.max(10, Math.round((Math.PI * (rx + ry)) / HAIRY_SPACING));
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * FULL_TURN + 0.2;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        if (hanging && dy < -0.85) continue;
        const length = hair * (0.8 + 0.4 * (((i * 7) % 5) / 4));
        const base = -(dx * 0.6 + dy * 0.8) > 0 ? lit : shaded;
        for (let t = 0; t <= length; t += 0.5) {
          const curl = HAIRY_CURL * hair * (t / length) ** 2;
          const x = cx + dx * (rx + 0.5 + t) - dy * curl;
          const y = cy + dy * (ry + 0.5 + t) + dx * curl;
          px.set(Math.floor(x), Math.floor(y), t > length * (1 - HAIRY_TIP_SHARE) ? tip : base);
        }
      }

      // Curls across the skin: a pale hook with a dark tail, on a staggered grid inside the body.
      const step = Math.max(3, Math.round(rx * HAIRY_CURL_STEP));
      for (let gy = -ry, row = 0; gy <= ry; gy += step, row++) {
        for (let gx = -rx + (row % 2) * (step / 2); gx <= rx; gx += step) {
          if ((gx / rx) ** 2 + (gy / ry) ** 2 > 0.5) continue;
          const x = Math.round(cx + gx);
          const y = Math.round(cy + gy);
          px.set(x, y, tip);
          px.set(x + 1, y + 1, shaded);
        }
      }
      px.set(Math.round(cx - rx * 0.4), Math.round(cy - ry * 0.4), lerpColor(color, APPLE_HIGHLIGHT, 0.8));
      if (!hanging) return;
      const stemX = Math.floor(cx - k / 2);
      for (let y = 0; y < cy - ry + 1; y++) for (let x = 0; x < Math.max(1, k - 1); x++) px.set(stemX + x, y, APPLE_STEM);
      if (ripeness === 'ripe') for (let x = 1; x <= 2 * k; x++) px.set(stemX + x, Math.min(k - 1, Math.floor(x / k)), APPLE_LEAF);
    });
  }

  /**
   * Durian: an oval husk studded with big pointed pyramid spikes (each lit on its upper-left face, shaded on the other,
   * with a dark crease at its foot), hanging from a short brown stalk, or lying on its side when fallen.
   */
  private _durian(color: number, d: number, hanging: boolean): Texture {
    const height = hanging ? Math.round(d * DURIAN_HEIGHT) : Math.max(6, Math.round(d * DURIAN_FALLEN_HEIGHT));
    return this._pixelTexture(d, height, (px, k) => {
      const spike = Math.max(3, Math.round(px.width * DURIAN_SPIKE));
      const stalk = hanging ? DURIAN_STALK * k : 0;
      const rx = px.width / 2 - spike - 0.5;
      const ry = (px.height - stalk) / 2 - spike - 0.5;
      const cx = px.width / 2;
      const cy = stalk + ry + spike;
      this._fruitBody(px, cx, cy, rx, ry, color, k);
      const crease = lerpColor(color, PIXEL_OUTLINE, 0.6);
      const shadow = lerpColor(color, PIXEL_OUTLINE, 0.35);
      const light = lerpColor(color, APPLE_HIGHLIGHT, 0.45);
      const tip = lerpColor(color, APPLE_HIGHLIGHT, 0.75);
      const baseWidth = spike * DURIAN_SPIKE_BASE;

      // One spike: base centre, outward direction, length. Its two faces are split along its own axis.
      const drawSpike = (bx: number, by: number, dx: number, dy: number, length: number, width: number): void => {
        const facing = -(-dy * 0.6 + dx * 0.8);
        for (let t = 0; t <= length; t += 0.5) {
          const half = (width / 2) * (1 - t / length);
          for (let o = -half; o <= half; o += 0.5) {
            const face = o * facing >= 0 ? light : shadow;
            const tone = t < 1 ? crease : t > length - 1 ? (face === light ? tip : face) : face;
            px.set(Math.floor(bx + dx * t - dy * o), Math.floor(by + dy * t + dx * o), tone);
          }
        }
      };

      // Outer ring, drawn from the back (shaded lower right) to the front so the near spikes overlap their neighbours.
      const count = Math.max(8, Math.round((Math.PI * (rx + ry)) / (baseWidth * 0.7)));
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * FULL_TURN;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        if (hanging && dy < -0.9 && Math.abs(dx) < 0.3) continue;
        const length = spike * (0.9 + 0.25 * (((i * 7) % 5) / 4));
        drawSpike(cx + dx * (rx - 1.5), cy + dy * (ry - 1.5), dx, dy, length + 1.5, baseWidth);
      }

      // Spikes seen head-on across the husk: small three-pixel pyramids on a staggered grid.
      const step = Math.max(4, Math.round(spike * 1.3));
      for (let gy = -ry * 0.7, row = 0; gy <= ry * 0.7; gy += step, row++) {
        for (let gx = -rx * 0.75 + (row % 2) * (step / 2); gx <= rx * 0.75; gx += step) {
          if ((gx / rx) ** 2 + (gy / ry) ** 2 > 0.55) continue;
          const x = Math.round(cx + gx);
          const y = Math.round(cy + gy);
          px.set(x, y, tip);
          px.set(x - 1, y + 1, light);
          px.set(x, y + 1, color);
          px.set(x + 1, y + 1, shadow);
          px.set(x - 1, y + 2, crease);
          px.set(x, y + 2, crease);
          px.set(x + 1, y + 2, crease);
        }
      }
      if (hanging) for (let y = 0; y < cy - ry + 1; y++) for (let x = 0; x < Math.max(2, k); x++) px.set(Math.floor(cx - k / 2) + x, y, APPLE_STEM);
      px.outline(PIXEL_OUTLINE);
    });
  }

  /** Pear: a narrow neck on a round belly, stem leaning right, a glint on the neck and on the belly. */
  private _pear(color: number, ripeness: Ripeness, d: number): Texture {
    return this._pixelTexture(d, Math.round(d * PEAR_HEIGHT), (px, k) => {
      const w = px.width;
      const stem = k + 1;
      const belly = (w - k) / 2;
      const bellyY = px.height - belly - 0.5;
      const neck = { cx: w / 2, cy: stem + belly * PEAR_NECK_HEIGHT, rx: belly * PEAR_NECK_WIDTH, ry: belly * PEAR_NECK_HEIGHT };
      this._fruitBody(px, w / 2, bellyY, belly, belly * 0.95, color, k, neck);
      const stemX = Math.floor(w / 2 - k / 2);
      for (let y = 0; y < stem; y++) for (let x = 0; x < Math.max(1, k - 1); x++) px.set(stemX + x + (y < k / 2 ? Math.ceil(k / 2) : 0), y, APPLE_STEM);
      if (ripeness === 'ripe') for (let x = 1; x <= 2 * k; x++) px.set(stemX + Math.ceil(k / 2) + x, Math.min(k - 1, Math.floor(x / k)), APPLE_LEAF);
    });
  }

  /** A fallen pear lies on its side, neck to the left. */
  private _fallenPear(color: number, d: number): Texture {
    const h = Math.max(3, Math.round(d * FALLEN_FLATTEN));
    return this._pixelTexture(Math.round(d * PEAR_HEIGHT), h, (px, k) => {
      const ry = px.height / 2;
      const rx = ry / FALLEN_FLATTEN;
      const cx = px.width - rx - 0.5;
      const neck = { cx: rx * PEAR_NECK_HEIGHT + k / 2, cy: ry, rx: rx * PEAR_NECK_HEIGHT, ry: ry * PEAR_NECK_WIDTH };
      this._fruitBody(px, cx, ry, rx, ry, color, k, neck);
    });
  }

  /**
   * Mango: a kidney-shaped body leaning aslant, its shoulder high on the right under a short stem, its tip low on the
   * left, with a long leaf drooping to the right of the stem when ripe. A fallen mango lies on its side, tip to the
   * left, no stem. Every pixel is shaded by the nearest point of the spine, so the body has no seam.
   */
  private _mango(color: number, ripeness: Ripeness, d: number, hanging: boolean): Texture {
    const width = Math.max(4, Math.round(d * MANGO_WIDTH));
    const height = Math.round(d * MANGO_HEIGHT);
    const size = hanging ? { w: width, h: height } : { w: height - 1, h: Math.max(3, Math.round(width * FALLEN_FLATTEN)) };
    return this._pixelTexture(size.w, size.h, (px, k) => {
      const stem = hanging ? k + 1 : 0;
      const across = hanging ? px.width : px.height;
      const along = (hanging ? px.height : px.width) - stem;
      // The spine is given for a hanging mango; a fallen one is turned a quarter turn.
      const place = (p: { x: number; y: number }) => (hanging ? { x: p.x * across, y: stem + p.y * along } : { x: (1 - p.y) * along, y: p.x * across });
      const [a, c, b] = MANGO_SPINE.map(place);
      const radius = MANGO_RADIUS * across;
      const spine = Array.from({ length: MANGO_SAMPLES + 1 }, (_, i) => {
        const t = i / MANGO_SAMPLES;
        const s = 1 - t;
        const r = radius * (1 - MANGO_SWELL * (1 - Math.sin(Math.PI * t))) * (1 - MANGO_TIP * t);
        return { x: s * s * a.x + 2 * s * t * c.x + t * t * b.x, y: s * s * a.y + 2 * s * t * c.y + t * t * b.y, r };
      });
      const small = radius < SMALL_FRUIT_RADIUS * k;
      const shade = this._fruitShader(color, small);
      for (let y = 0; y < px.height; y++) {
        for (let x = 0; x < px.width; x++) {
          let best = { distance: Infinity, nx: 0, ny: 0 };
          for (const point of spine) {
            const nx = (x + 0.5 - point.x) / point.r;
            const ny = (y + 0.5 - point.y) / point.r;
            const distance = nx * nx + ny * ny;
            if (distance < best.distance) best = { distance, nx, ny };
          }
          if (best.distance <= 1) px.set(x, y, shade(best.nx, best.ny));
        }
      }
      this._fruitRim(px, color, small, spine[MANGO_SAMPLES / 2], radius * 0.3);
      // A pale streak on the upper left of the shoulder, slanting down to the left as the fruit leans, glint on top.
      const shoulder = spine[Math.round(MANGO_SAMPLES * 0.25)];
      const hx = Math.round(shoulder.x - shoulder.r * 0.35);
      const hy = Math.round(shoulder.y - shoulder.r * 0.5);
      const pale = lerpColor(color, APPLE_HIGHLIGHT, 0.5);
      for (let row = 0; row < 2 * k; row++) {
        const from = hx - Math.floor(row / 2) * (hanging ? 1 : 0);
        for (let dx = 0; dx < k + 1; dx++) if (px.filled(from + dx, hy + row)) px.set(from + dx, hy + row, pale);
      }
      px.set(hx + 1, hy, lerpColor(color, APPLE_HIGHLIGHT, 0.8));
      if (!hanging) return;
      const stemX = Math.floor(a.x);
      for (let y = 0; y < stem; y++) for (let x = 0; x < Math.max(1, k - 1); x++) px.set(stemX + x + (y < k / 2 ? Math.ceil(k / 2) : 0), y, APPLE_STEM);
      if (ripeness !== 'ripe') return;
      // A long leaf droops from the stem to the right, widest in its middle, lit along its top and dark below.
      const leaf = 3 * k;
      for (let i = 0; i <= leaf; i++) {
        const x = stemX + k + i;
        const mid = 1 + i * 0.55;
        const half = Math.max(0.5, k * 0.8 * Math.sin((Math.PI * (i + 1)) / (leaf + 2)));
        for (let y = Math.round(mid - half); y < Math.round(mid + half); y++) px.set(x, y, y < mid ? MANGO_LEAF : MANGO_LEAF_DARK);
      }
    });
  }

  /**
   * Beaded pod (tamarind): round beads pinched into a chain that bulges gently to one side, each with a dark seam where
   * it overlaps the next and a pale middle. A hanging pod hangs from a short stalk (with a leaf when ripe); a fallen one
   * lies on its side, stem end to the right.
   */
  private _beadedPod(color: number, ripeness: Ripeness, d: number, hanging: boolean): Texture {
    const stalk = hanging ? BEADED_STALK : 0;
    const across = Math.max(MIN_BEADED_PX, Math.round(d * BEADED_WIDTH));
    const along = Math.round(d * BEADED_LENGTH) + stalk;
    return this._pixelTexture(hanging ? across : along, hanging ? along : across, (px, k) => {
      const cross = hanging ? px.width : px.height;
      const length = (hanging ? px.height : px.width) - stalk * k;
      const radius = cross * BEADED_BEAD;
      const bulge = Math.max(0, cross / 2 - radius - 0.5);
      const last = BEADED_SIZES.length - 1;
      const step = (length - 2 * radius) / last;
      const bead = (i: number) => {
        const a = stalk * k + radius + step * i;
        const c = cross / 2 + bulge * Math.sin((Math.PI * i) / last);
        return hanging ? { x: c, y: a, r: radius * BEADED_SIZES[i] } : { x: px.width - a, y: c, r: radius * BEADED_SIZES[i] };
      };
      // Each bead goes over the one drawn before it, up and to the left of it, so its seam falls on its shaded side.
      const order = BEADED_SIZES.map((_, i) => (hanging ? last - i : i));
      order.forEach((i) => {
        const { x, y, r } = bead(i);
        const small = r < SMALL_FRUIT_RADIUS * k;
        px.fillEllipse(x, y, r + 1, r + 1, lerpColor(color, PIXEL_OUTLINE, small ? 0.5 : 0.7));
        this._fruitBody(px, x, y, r, r, color, k);
        if (r >= 2 * k) px.fillEllipse(x - r * 0.1, y - r * 0.1, r * 0.45, r * 0.45, lerpColor(color, APPLE_HIGHLIGHT, BEADED_PALE));
        px.set(Math.round(x - r * 0.4), Math.round(y - r * 0.4), lerpColor(color, APPLE_HIGHLIGHT, 0.8));
      });
      if (!hanging) return;
      const top = bead(0);
      const stemX = Math.floor(top.x - k / 2);
      for (let y = 0; y < top.y - top.r + 1; y++) for (let x = 0; x < Math.max(1, k - 1); x++) px.set(stemX + x, y, APPLE_STEM);
      if (ripeness === 'ripe') for (let x = 1; x <= 2 * k; x++) px.set(stemX + x, Math.min(k - 1, Math.floor(x / k)), APPLE_LEAF);
    });
  }

  /** `neck` adds a second, smaller lobe (pear); it is shaded and outlined together with the body. */
  private _fruitBody(px: PixelCanvas, cx: number, cy: number, rx: number, ry: number, color: number, k: number, neck?: FruitLobe): void {
    const small = Math.min(rx, ry) < SMALL_FRUIT_RADIUS * k;
    const shade = this._fruitShader(color, small);
    if (neck) px.fillEllipse(neck.cx, neck.cy, neck.rx, neck.ry, shade);
    px.fillEllipse(cx, cy, rx, ry, shade);
    const centre = neck ? { x: (cx + neck.cx) / 2, y: (cy + neck.cy) / 2 } : { x: cx, y: cy };
    this._fruitRim(px, color, small, centre, neck ? Math.min(rx, ry) * 0.1 : Math.min(rx, ry) * 0.3);
    const glint = lerpColor(color, APPLE_HIGHLIGHT, 0.8);
    px.set(Math.round(cx - rx * 0.4), Math.round(cy - ry * 0.4), glint);
    if (neck) px.set(Math.round(neck.cx - neck.rx * 0.3), Math.round(neck.cy - neck.ry * 0.2), glint);
  }

  /** Fruit skin lit from the upper left: shadow on the lower right, a light band on the upper left (`nx`, `ny` in -1..1). */
  private _fruitShader(color: number, small: boolean): PixelShader {
    const shadow = lerpColor(color, PIXEL_OUTLINE, small ? 0.25 : 0.35);
    const light = lerpColor(color, APPLE_HIGHLIGHT, 0.35);
    return (nx, ny) => {
      const lit = -(nx * 0.6 + ny * 0.8);
      return lit < -0.3 ? shadow : lit > 0.55 ? light : color;
    };
  }

  /**
   * Outlines the fruit, keeping the dark rim on its shaded lower right only: past `reach` px up and left of `centre`,
   * the lit edge stays the fruit colour.
   */
  private _fruitRim(px: PixelCanvas, color: number, small: boolean, centre: { x: number; y: number }, reach: number): void {
    const rim = lerpColor(color, PIXEL_OUTLINE, small ? 0.5 : 0.7);
    px.outline(rim);
    for (let y = 0; y < px.height; y++) {
      for (let x = 0; x < px.width; x++) {
        if (px.get(x, y) === rim && x + 0.5 - centre.x + (y + 0.5 - centre.y) < -reach) px.set(x, y, color);
      }
    }
  }
}

interface FruitLobe {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

function evenRound(value: number): number {
  return Math.round(value / 2) * 2;
}

/** Remembers the random numbers that drew a crown, so that the same crown can be drawn again in another colour. */
class RandomTape {
  private readonly _values: number[] = [];

  constructor(private readonly _rand: () => number) {}

  public readonly record = (): number => {
    const value = this._rand();
    this._values.push(value);
    return value;
  };

  public replay(): () => number {
    let next = 0;
    return () => this._values[next++];
  }
}

/** The seasons in which the leaves of a tree have a colour of their own, each with the tree in that colour. */
function turnedLeaves(visual: TreeVisualDefinition): [Season, TreeVisualDefinition][] {
  return SEASONS.flatMap((season): [Season, TreeVisualDefinition][] => {
    const baseColor = visual.seasonal?.[season]?.leafColor;
    return baseColor === undefined ? [] : [[season, { ...visual, canopy: { ...visual.canopy, baseColor } }]];
  });
}

/** Leaf tufts on the hanging boughs: the same leaves as the crown, long ones winning over compound ones as they do there. */
type BoughLeafForm = 'round' | 'long' | 'pinnate' | 'twig';

function boughLeafForm(visual: TreeVisualDefinition): BoughLeafForm {
  if (visual.canopy.longLeaves === true) return 'long';
  if (visual.canopy.pinnateLeaves === true) return 'pinnate';
  return visual.canopy.twigLeaves === true ? 'twig' : 'round';
}
