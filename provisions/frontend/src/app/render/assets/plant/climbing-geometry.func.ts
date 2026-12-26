import { ClimbingVisualDefinition, TreeStageState } from '@farming/index';
import { hashUnit } from '@core/graphics/seeded-random.func';

/** Half the distance between the posts of a trellis, and half the bar of an arbor, over the mature plant width. */
const TRELLIS_SPAN = 0.36;
const ARBOR_SPAN = 0.44;
/** Highest and lowest trellis bar, and the step between arbor bars, over the support height. */
const TRELLIS_TOP_BAR = 0.95;
const TRELLIS_LOW_BAR = 0.2;
const ARBOR_TOP_BAR = 0.97;
const ARBOR_BAR_STEP = 0.1;
/** Distance of the outer tripod feet from the middle pole, over the support height. */
const TRIPOD_SPREAD = 0.2;
const MIN_POST_PX = 3;
/** Room for the contour on each side. */
const FRAME_MARGIN_PX = 1;
/** Heights of the ties: even along a lone post, gathered under the joint of the others. */
const JOINT_TIE_TOP = 0.96;
const JOINT_TIE_STEP = 0.06;

/**
 * Layout of a climbing support in logical px: `x` runs from the middle of the plot, heights run up from the ground.
 */
export interface SupportFrame {
  /** Texture size; the texture stands on the ground, centred on the plot. */
  width: number;
  height: number;
  postWidth: number;
  /** Centres of the upright posts. */
  posts: number[];
  /** The upright post the vine climbs; the plant is rooted at its foot. */
  main: number;
  /** Heights of the horizontal bars, top first. */
  bars: number[];
  /** Half the length of a bar, or how far the tripod feet and the ring reach. */
  span: number;
}

export function supportFrame(visual: ClimbingVisualDefinition, unitPx: number): SupportFrame {
  const { kind, height: tall, width: wide, crossbars, ring } = visual.support;
  const height = Math.max(1, Math.round(tall * unitPx));
  const postWidth = Math.max(MIN_POST_PX, Math.round(wide * unitPx));
  const plant = visual.canopy.sizeByState.mature.width * unitPx;
  const frame = (span: number, over: Partial<SupportFrame> = {}): SupportFrame => ({
    width: 2 * Math.ceil(span + postWidth / 2 + FRAME_MARGIN_PX),
    height,
    postWidth,
    posts: [0],
    main: 0,
    bars: [],
    span,
    ...over,
  });

  switch (kind) {
    case 'tripod':
      return frame(Math.round(height * TRIPOD_SPREAD));
    case 'trellis': {
      const span = Math.round(plant * TRELLIS_SPAN);
      const step = crossbars > 1 ? (TRELLIS_TOP_BAR - TRELLIS_LOW_BAR) / (crossbars - 1) : 0;
      return frame(span, { posts: [-span, span], main: -span, bars: Array.from({ length: crossbars }, (_, i) => Math.round(height * (TRELLIS_TOP_BAR - step * i))) });
    }
    case 'arbor':
      return frame(Math.round(plant * ARBOR_SPAN), { bars: Array.from({ length: crossbars }, (_, i) => Math.round(height * (ARBOR_TOP_BAR - ARBOR_BAR_STEP * i))) });
    case 'post_ring':
      return frame(Math.round(ring.radius * unitPx));
    default:
      return frame(0);
  }
}

/** Heights (px above the ground) at which straw ties bind the plant to its post, lowest first. */
export function tieHeights(visual: ClimbingVisualDefinition, unitPx: number): number[] {
  const { kind, ties, height } = visual.support;
  const tall = height * unitPx;
  const at = (i: number) => (kind === 'pole' ? (i + 0.5) / ties : JOINT_TIE_TOP - JOINT_TIE_STEP * (ties - 1 - i));
  return Array.from({ length: ties }, (_, i) => Math.round(tall * at(i)));
}

/** How high the vine has climbed at a growth stage, in px. */
export function climbHeight(visual: ClimbingVisualDefinition, stage: TreeStageState, unitPx: number): number {
  return Math.max(1, Math.round(visual.support.height * unitPx * visual.vine.climb[stage]));
}

/** Share of an arbor's leaves that grow along the top bar once the plant has reached it. */
const ARBOR_ROOF_SHARE = 0.7;
/** Leaves keep this many leaf lengths from their centre to the edge of the foliage texture. */
const LEAF_EDGE = 0.62;
/** The last leaves of a vine are young: smaller toward the tip. */
const YOUNG_LEAVES = 2;
const YOUNG_LEAF_SIZE = 0.6;
const LEAF_SIZE_JITTER = 0.2;
/** Leaves on a trellis or bar hang, those on a lone post reach outwards. */
const LEAF_TILT = (62 * Math.PI) / 180;
const LEAF_REACH_TILT = (40 * Math.PI) / 180;
const LEAF_TILT_JITTER = 0.5;
/** Share of the leaves behind the fruit that sit at the very back, one tone darker. */
const LEAF_BACK_SHARE = 0.35;
/** A leaf over the fruit covers its top: how far its centre sits above the fruit's top edge, in leaf lengths. */
const FRONT_LEAF_RISE = 0.12;
/** The fractional parts of this one's multiples spread any number of points evenly. */
const GOLDEN = 0.618034;
const MIN_LEAF_REACH = 0.1;
const LEAF_STALK_RISE = 0.15;

/** One leaf in logical px from the plot centre on the ground (`y` negative upwards), hanging from its stalk's foot `from`. */
export interface VineLeaf {
  x: number;
  y: number;
  from: { x: number; y: number };
  size: number;
  /** Direction of the leaf tip in radians: 0 = right, π/2 = down. */
  angle: number;
  young: boolean;
  back: boolean;
}

/** Number of leaves at a growth stage: the mature count in proportion to how far the vine has climbed. */
export function vineLeafCount(visual: ClimbingVisualDefinition, stage: TreeStageState): number {
  return Math.max(2, Math.round(visual.leaf.count * visual.vine.climb[stage]));
}

/** Leaves of a stage that are drawn over the fruit; only a mature plant has fruit to cover. */
export function frontLeafCount(visual: ClimbingVisualDefinition, stage: TreeStageState): number {
  const slots = visual.fruit?.slots.length ?? 0;
  return stage === 'mature' ? Math.min(slots, Math.round(vineLeafCount(visual, stage) * visual.leaf.frontRatio)) : 0;
}

/**
 * Places the leaves behind the fruit inside the foliage box, root to tip: alternating sides of a lone post, spread over
 * a trellis, or mostly along the top bar of an arbor. `box` is the foliage texture around the plot centre.
 */
export function vineLeaves(
  visual: ClimbingVisualDefinition,
  stage: TreeStageState,
  box: { width: number; height: number; x: number; y: number },
  unitPx: number,
  seed: number,
): VineLeaf[] {
  const { kind } = visual.support;
  const count = vineLeafCount(visual, stage) - frontLeafCount(visual, stage);
  const frame = supportFrame(visual, unitPx);
  const climb = climbHeight(visual, stage, unitPx);
  const size = visual.leaf.size * unitPx;
  const edge = size * LEAF_EDGE;
  const top = box.y - box.height;
  const roof = kind === 'arbor' && climb >= (frame.bars[frame.bars.length - 1] ?? Infinity) ? Math.round(count * ARBOR_ROOF_SHARE) : 0;
  const along = count - roof;
  const spread = { x: Math.max(0, box.width / 2 - edge), low: box.y - edge, high: top + edge };

  return Array.from({ length: count }, (_, i) => {
    const noise = (salt: number) => hashUnit(seed, i, salt);
    const onRoof = i >= along;
    const side = i % 2 === 0 ? -1 : 1;
    let x: number;
    let y: number;
    let from: { x: number; y: number };
    if (onRoof) {
      const t = roof > 1 ? (i - along) / (roof - 1) : 0.5;
      x = box.x + spread.x * (2 * t - 1);
      y = top + edge + (((i * GOLDEN) % 1) * size) / 2;
      from = { x: clamp(x - side * size * 0.4, -frame.span, frame.span), y: -frame.bars[0] };
    } else if (kind === 'trellis') {
      x = box.x + spread.x * (2 * ((0.5 + i * GOLDEN) % 1) - 1);
      const t = along > 1 ? i / (along - 1) : 0;
      y = spread.low + (spread.high - spread.low) * t;
      // Shoots hang from the bar above; until the vine gets there they grow out of the post.
      const above = frame.bars.filter((h) => h <= climb && h >= -y);
      from = above.length > 0 ? { x, y: -Math.min(...above) } : { x: frame.main, y: y - size * 0.3 };
    } else {
      const t = along > 1 ? i / (along - 1) : 0;
      const reach = MIN_LEAF_REACH + (1 - MIN_LEAF_REACH) * (((i >> 1) * GOLDEN + (side > 0 ? 0.5 : 0)) % 1);
      const inner = frame.postWidth / 2 + size * 0.3;
      x = frame.main + side * (inner + Math.max(0, spread.x - inner) * reach) + (box.x - frame.main);
      y = spread.low + (spread.high - spread.low) * t;
      // The stalk rises from the vine and the leaf hangs over from its end.
      from = { x: frame.main, y: Math.min(-1, Math.max(-climb, y + size * LEAF_STALK_RISE)) };
    }
    const fromTip = count - 1 - i;
    const young = !onRoof && fromTip < YOUNG_LEAVES;
    const outward = onRoof || kind === 'trellis' ? (x < from.x || (x === from.x && side < 0) ? -1 : 1) : side;
    const tilt = (onRoof || kind === 'trellis' ? LEAF_TILT : LEAF_REACH_TILT) + (noise(1) - 0.5) * LEAF_TILT_JITTER;
    return {
      x: clamp(x, box.x - spread.x, box.x + spread.x),
      y: clamp(y, spread.high, Math.max(spread.high, spread.low)),
      from,
      size: size * (1 + (noise(2) - 0.5) * LEAF_SIZE_JITTER) * (young ? YOUNG_LEAF_SIZE : 1),
      angle: outward > 0 ? tilt : Math.PI - tilt,
      young,
      back: !young && (i * GOLDEN) % 1 < LEAF_BACK_SHARE,
    };
  });
}

/** Leaves drawn over the fruit: each hangs from the top of one fruit, whose position in the box is in `tops`. */
export function frontLeaves(visual: ClimbingVisualDefinition, tops: readonly { x: number; y: number }[], unitPx: number, seed: number): VineLeaf[] {
  const size = visual.leaf.size * unitPx;
  const count = frontLeafCount(visual, 'mature');
  return Array.from({ length: count }, (_, i) => {
    // Every other slot first, so a few leaves do not all cover neighbours.
    const top = tops[(i * 2 + (i * 2 >= tops.length && tops.length % 2 === 0 ? 1 : 0)) % tops.length];
    const side = top.x < 0 ? -1 : 1;
    const tilt = LEAF_TILT + (hashUnit(seed, i, 4) - 0.5) * LEAF_TILT_JITTER;
    const x = top.x + side * size * 0.15;
    const y = top.y - size * FRONT_LEAF_RISE;
    return { x, y, from: { x: top.x, y: top.y - size * 0.4 }, size, angle: side > 0 ? tilt : Math.PI - tilt, young: false, back: false };
  });
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** A shoot that carries one fruit, from the vine to the fruit's top. */
export interface FruitShoot {
  from: { x: number; y: number };
  to: { x: number; y: number };
}

/** Height a fruit shoot drops on its way from a lone post to the fruit, over its length. */
const SHOOT_DROP = 0.35;

/** One shoot per fruit, so none hangs in the air: straight down from the bar above it, or slanting down from the post. */
export function fruitShoots(visual: ClimbingVisualDefinition, tops: readonly { x: number; y: number }[], unitPx: number): FruitShoot[] {
  const { bars, main, span, height } = supportFrame(visual, unitPx);
  return tops.map((to) => {
    const above = bars.filter((h) => h >= -to.y && Math.abs(to.x) <= span);
    if (above.length > 0) return { from: { x: to.x, y: -Math.min(...above) }, to };
    return { from: { x: main, y: Math.max(-height, to.y - Math.abs(to.x - main) * SHOOT_DROP) }, to };
  });
}
