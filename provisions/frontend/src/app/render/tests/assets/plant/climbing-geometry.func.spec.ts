import { TREE_STAGE_STATES } from '@farming/index';
import { climberVisual } from '@render/tests/kits/climbing-test-kit';
import { climbHeight, frontLeafCount, frontLeaves, fruitShoots, supportFrame, tieHeights, vineLeafCount, vineLeaves } from '@render/assets/plant/climbing-geometry.func';

const UNIT = 32;
const BOX = { width: 60, height: 50, x: 0, y: -14 };

describe('climbing geometry', () => {
  const support = (over: object) => climberVisual({ support: over });

  it('makes a pole as tall and wide as the data says', () => {
    const frame = supportFrame(support({ kind: 'pole', height: 2, width: 0.25 }), UNIT);
    expect(frame).toEqual(jasmine.objectContaining({ height: 64, postWidth: 8, posts: [0], main: 0, bars: [] }));
    expect(frame.width).toBeGreaterThanOrEqual(frame.postWidth);
    expect(frame.width % 2).toBe(0);
  });

  it('keeps the thinnest post wide enough to draw', () => {
    expect(supportFrame(support({ width: 0.01 }), UNIT).postWidth).toBe(3);
  });

  it('gives a trellis two posts with its bars between them, the plant rooted at the left one', () => {
    const frame = supportFrame(support({ kind: 'trellis', crossbars: 3 }), UNIT);
    expect(frame.posts).toEqual([-frame.span, frame.span]);
    expect(frame.main).toBe(-frame.span);
    expect(frame.bars.length).toBe(3);
    expect([...frame.bars].sort((a, b) => b - a)).toEqual(frame.bars);
    expect(supportFrame(support({ kind: 'trellis', crossbars: 1 }), UNIT).bars.length).toBe(1);
  });

  it('gives an arbor bars at the top of its post, reaching out to both sides', () => {
    const frame = supportFrame(support({ kind: 'arbor', crossbars: 2 }), UNIT);
    expect(frame.posts).toEqual([0]);
    frame.bars.forEach((h) => expect(h).toBeGreaterThan(frame.height * 0.8));
    expect(frame.width).toBeGreaterThan(frame.postWidth * 4);
  });

  it('spreads a tripod by its feet and a ring post by its ring', () => {
    expect(supportFrame(support({ kind: 'tripod', height: 2.5 }), UNIT).span).toBe(16);
    expect(supportFrame(support({ kind: 'post_ring', ring: { radius: 0.75 } }), UNIT).span).toBe(24);
  });

  it('spaces the ties evenly along a pole and gathers them under the joint of a tripod', () => {
    const pole = tieHeights(support({ kind: 'pole', ties: 4 }), UNIT);
    expect(pole).toEqual([8, 24, 40, 56]);
    const tripod = tieHeights(support({ kind: 'tripod', ties: 2 }), UNIT);
    expect(tripod.length).toBe(2);
    tripod.forEach((h) => expect(h).toBeGreaterThan(64 * 0.8));
  });

  it('climbs and grows leaves in proportion to the stage', () => {
    const visual = climberVisual({ leaf: { count: 20 } });
    expect(TREE_STAGE_STATES.map((stage) => climbHeight(visual, stage, UNIT))).toEqual([19, 42, 64]);
    expect(TREE_STAGE_STATES.map((stage) => vineLeafCount(visual, stage))).toEqual([6, 13, 20]);
  });

  it('puts the front share of the leaves over the fruit of a mature plant only, and never more than there is fruit', () => {
    const visual = climberVisual({ leaf: { count: 20, frontRatio: 0.1 } });
    expect(frontLeafCount(visual, 'mature')).toBe(2);
    expect(frontLeafCount(visual, 'young')).toBe(0);
    expect(vineLeaves(visual, 'mature', BOX, UNIT, 1).length).toBe(18);
    expect(frontLeafCount(climberVisual({ leaf: { count: 40, frontRatio: 0.4 } }), 'mature')).toBe(4);
  });

  ['pole', 'tripod', 'trellis', 'arbor'].forEach((kind) =>
    TREE_STAGE_STATES.forEach((stage) =>
      it(`keeps every leaf of a ${stage} plant on a ${kind} inside its foliage box`, () => {
        const visual = climberVisual({ support: { kind } });
        const leaves = vineLeaves(visual, stage, BOX, UNIT, 7);
        leaves.forEach((leaf) => {
          expect(Math.abs(leaf.x)).toBeLessThanOrEqual(BOX.width / 2);
          expect(leaf.y).toBeLessThanOrEqual(BOX.y);
          expect(leaf.y).toBeGreaterThanOrEqual(BOX.y - BOX.height);
        });
      }),
    ),
  );

  it('alternates the leaves of a pole left and right from root to tip, the last ones young and small', () => {
    const leaves = vineLeaves(climberVisual(), 'mature', BOX, UNIT, 7);
    leaves.forEach((leaf, i) => expect(Math.sign(leaf.x)).toBe(i % 2 === 0 ? -1 : 1));
    expect(leaves.map((leaf) => leaf.y)).toEqual(leaves.map((leaf) => leaf.y).sort((a, b) => b - a));
    expect(leaves.filter((leaf) => leaf.young)).toEqual(leaves.slice(-2));
    expect(leaves[leaves.length - 1].size).toBeLessThan(leaves[0].size);
    expect(leaves.some((leaf) => leaf.back)).toBeTrue();
  });

  it('gathers most leaves of a mature arbor along its bar, and none before the vine reaches it', () => {
    const visual = climberVisual({ support: { kind: 'arbor' } });
    const bar = supportFrame(visual, UNIT).bars[0];
    const onBar = (stage: 'young' | 'mature') => {
      const leaves = vineLeaves(visual, stage, BOX, UNIT, 7);
      return leaves.filter((leaf) => leaf.from.y === -bar).length / leaves.length;
    };
    expect(onBar('mature')).toBeGreaterThan(0.6);
    expect(onBar('young')).toBe(0);
  });

  it('gives the same leaves for the same seed', () => {
    expect(vineLeaves(climberVisual(), 'mature', BOX, UNIT, 7)).toEqual(vineLeaves(climberVisual(), 'mature', BOX, UNIT, 7));
  });

  it('hangs each front leaf at the top of a different fruit', () => {
    const tops = [-12, 12, -18, 18].map((x, i) => ({ x, y: -40 + i * 5 }));
    const leaves = frontLeaves(climberVisual({ leaf: { count: 20, frontRatio: 0.2 } }), tops, UNIT, 1);
    expect(leaves.length).toBe(4);
    expect(new Set(leaves.map((leaf) => leaf.from.x)).size).toBe(4);
    leaves.forEach((leaf) => expect(tops.some((top) => Math.hypot(top.x - leaf.x, top.y - leaf.y) < leaf.size)).toBeTrue());
  });

  it('carries every fruit on a shoot: down from the bar above it, or out of the post', () => {
    const top = { x: 14, y: -30 };
    const arbor = climberVisual({ support: { kind: 'arbor', crossbars: 1 } });
    expect(fruitShoots(arbor, [top], UNIT)).toEqual([{ from: { x: 14, y: -supportFrame(arbor, UNIT).bars[0] }, to: top }]);
    const [shoot] = fruitShoots(climberVisual(), [top], UNIT);
    expect(shoot.from.x).toBe(0);
    expect(shoot.from.y).toBeLessThan(top.y);
  });
});
