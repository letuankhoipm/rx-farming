import { ClimbingVisualDefinition, SUPPORT_KINDS, SUPPORT_MATERIALS, TREE_STAGE_STATES, TreeStageState } from '@farming/index';
import { climbHeight, supportFrame, vineLeaves } from '@render/assets/plant/climbing-geometry.func';
import { climberVisual, countPixels, spanOf } from '@render/tests/kits/climbing-test-kit';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { AUTUMN_LEAF_COLORS, barkTones, leafTones, woodTones } from '@render/assets/pixel-palette';
import { paintSupport, paintVine, paintVineLeaves, vinePath, vineThickness, witheredLeaves } from '@render/assets/plant/vine-painter';

const UNIT = 32;
const K = 2;

describe('vine painter', () => {
  const supportOf = (visual: ClimbingVisualDefinition, k = K) => {
    const frame = supportFrame(visual, UNIT);
    const px = new PixelCanvas(frame.width * k, frame.height * k);
    paintSupport(px, k, visual, UNIT, 1);
    return px;
  };
  const vineOf = (visual: ClimbingVisualDefinition, stage: TreeStageState, dry = false) => {
    const px = new PixelCanvas((supportFrame(visual, UNIT).width + 16) * K, climbHeight(visual, stage, UNIT) * K);
    paintVine(px, K, visual, stage, UNIT, 1, dry);
    return px;
  };

  it('gives a woody vine bark that peels in pale strips, and a soft vine none', () => {
    const pale = (woody: boolean) => {
      const visual = climberVisual({ vine: { woody } });
      return countPixels(vineOf(visual, 'mature'), (c) => c === barkTones(visual.trunk.color).pale);
    };
    expect(pale(true)).toBeGreaterThan(10);
    expect(pale(false)).toBe(0);
  });

  describe('support', () => {
    SUPPORT_KINDS.forEach((kind) =>
      [1, 2].forEach((k) =>
        it(`stands a ${kind} on the ground at full height, at pixel detail ${k}`, () => {
          const visual = climberVisual({ support: { kind } });
          const px = supportOf(visual, k);
          const { main } = supportFrame(visual, UNIT);
          const post = px.width / 2 + main * k;
          expect(spanOf(px, { column: post })).toBe(px.height);
        }),
      ),
    );

    it('draws a pole at the width of the data', () => {
      const px = supportOf(climberVisual({ support: { kind: 'pole', width: 0.25 } }));
      expect(spanOf(px, { row: 5 })).toBe(8 * K);
    });

    it('derives every tone from the one colour of the data, whatever the material', () => {
      const straw = supportOf(climberVisual({ support: { kind: 'pole', color: '#808080' } }));
      const allowed = new Set([...Object.values(woodTones(0x808080)), 0x141824]);
      SUPPORT_MATERIALS.forEach((material) => {
        const px = supportOf(climberVisual({ support: { kind: 'pole', material, color: '#808080' } }));
        expect(countPixels(px, (color) => !allowed.has(color)))
          .withContext(material)
          .toBe(0);
      });
      expect(straw.filled(straw.width / 2, 3)).toBeTrue();
    });

    it('gives each material its own surface', () => {
      const look = (material: string) => {
        const px = supportOf(climberVisual({ support: { kind: 'pole', material } }));
        return Array.from({ length: px.width * px.height }, (_, i) => px.get(i % px.width, Math.floor(i / px.width))).join();
      };
      expect(new Set(SUPPORT_MATERIALS.map(look)).size).toBe(SUPPORT_MATERIALS.length);
    });

    it('adds one straw ring per tie', () => {
      const rings = (ties: number) => {
        const px = supportOf(climberVisual({ support: { kind: 'pole', ties } }));
        const plain = supportOf(climberVisual({ support: { kind: 'pole', ties: 0 } }));
        const rows = Array.from({ length: px.height }, (_, y) => spanOf(px, { row: y }) > spanOf(plain, { row: y }));
        return rows.filter((wider, y) => wider && !rows[y - 1]).length;
      };
      expect([0, 1, 4].map(rings)).toEqual([0, 1, 4]);
    });

    it('stretches a net between the posts of a trellis only when asked for', () => {
      const net = supportOf(climberVisual({ support: { kind: 'trellis', net: true } }));
      const bare = supportOf(climberVisual({ support: { kind: 'trellis' } }));
      const middle = { row: Math.round(net.height / 2) };
      const filled = (px: PixelCanvas) => countPixels(px, (_color, _x, y) => y === middle.row);
      expect(filled(net)).toBeGreaterThan(filled(bare));
      expect(countPixels(net) - countPixels(bare)).toBeLessThan((net.width * net.height) / 2);
    });

    it('ties the bar of an arbor', () => {
      expect(countPixels(supportOf(climberVisual({ support: { kind: 'arbor', ties: 3 } })), (c) => c === 0xd9c27a)).toBeGreaterThan(
        countPixels(supportOf(climberVisual({ support: { kind: 'arbor' } })), (c) => c === 0xd9c27a),
      );
    });
  });

  describe('vine', () => {
    it('winds exactly `coils` times round the whole post, in the direction of the data', () => {
      [1, 3, 6].forEach((coils) => {
        const path = vinePath(climberVisual({ vine: { coils } }), 64, UNIT);
        const turns = path.filter((p, i) => i > 0 && p.behind && !path[i - 1].behind).length;
        expect(turns).toBe(coils);
      });
      const right = vinePath(climberVisual({ vine: { coilDirection: 'ccw' } }), 8, UNIT);
      const left = vinePath(climberVisual({ vine: { coilDirection: 'cw' } }), 8, UNIT);
      expect(right[right.length >> 1].x).toBeCloseTo(-left[left.length >> 1].x);
    });

    it('never passes behind the post without coils, and stays beside its middle', () => {
      const path = vinePath(climberVisual({ vine: { coils: 0 } }), 64, UNIT);
      expect(path.some((p) => p.behind)).toBeFalse();
      path.forEach((p) => expect(Math.abs(p.x)).toBeLessThan(5));
    });

    it('is as thick as the data says, or follows the trunk width', () => {
      expect(vineThickness(climberVisual({ vine: { thickness: 5 } }), UNIT)).toBe(5);
      expect(vineThickness(climberVisual({ trunk: { width: 0.03 } }), UNIT)).toBe(1);
      expect(vineThickness(climberVisual(), UNIT)).toBe(2);
    });

    it('reaches the top of its canvas at every stage', () => {
      const visual = climberVisual({ vine: { coils: 0 } });
      TREE_STAGE_STATES.forEach((stage) => {
        const px = vineOf(visual, stage);
        expect(spanOf(px, { row: 0 })).toBeGreaterThan(0);
        expect(spanOf(px, { row: px.height - 1 })).toBeGreaterThan(0);
      });
    });

    it('hides the part behind the post', () => {
      const visual = climberVisual({ vine: { coils: 1, tendrils: 0 } });
      const px = vineOf(visual, 'mature');
      // Half way up its single turn the vine is right behind the post.
      expect(px.filled(px.width / 2, px.height / 2)).toBeFalse();
    });

    it('curls one tendril per count from the mature vine, fewer from a young one, none from a dry one', () => {
      const color = 0xff00ff;
      const visual = climberVisual({ vine: { tendrils: 6, tendrilColor: '#ff00ff' } });
      const of = (stage: TreeStageState, dry = false) => countPixels(vineOf(visual, stage, dry), (c) => c === color);
      expect(of('young')).toBeGreaterThan(0);
      expect(of('mature')).toBeGreaterThan(of('young'));
      expect(of('mature', true)).toBe(0);
      expect(countPixels(vineOf(climberVisual({ vine: { tendrilColor: '#ff00ff' } }), 'mature'), (c) => c === color)).toBe(0);
    });

    it('runs along the bars it has reached', () => {
      const visual = climberVisual({ support: { kind: 'arbor' }, vine: { tendrils: 0 } });
      expect(spanOf(vineOf(visual, 'mature'), { row: 6 })).toBeGreaterThan(40);
      expect(spanOf(vineOf(visual, 'young'), { row: 6 })).toBeLessThan(40);
      const trellis = climberVisual({ support: { kind: 'trellis' }, vine: { tendrils: 0 } });
      const low = (stage: TreeStageState) => {
        const px = vineOf(trellis, stage);
        return spanOf(px, { row: px.height - supportFrame(trellis, UNIT).bars[1] * K });
      };
      expect(low('mature')).toBeGreaterThan(low('young'));
    });

    it('binds the vine to its pole with the straw ties', () => {
      const ties = (n: number) => countPixels(vineOf(climberVisual({ support: { ties: n }, vine: { coils: 0 } }), 'mature'), (c) => c === 0xd9c27a);
      expect(ties(0)).toBe(0);
      expect(ties(4)).toBeGreaterThan(0);
    });

    it('turns grey-brown when dry', () => {
      const green = (c: number) => ((c >> 8) & 0xff) > ((c >> 16) & 0xff) * 1.2;
      expect(countPixels(vineOf(climberVisual(), 'mature'), green)).toBeGreaterThan(0);
      expect(countPixels(vineOf(climberVisual(), 'mature', true), green)).toBe(0);
    });
  });

  describe('leaves', () => {
    const BOX = { width: 52, height: 50, x: 0, y: -14 };
    const foliage = (visual: ClimbingVisualDefinition, stage: TreeStageState, dry = false) => {
      const px = new PixelCanvas(BOX.width * K, BOX.height * K);
      const leaves = vineLeaves(visual, stage, BOX, UNIT, 3);
      paintVineLeaves(px, K, visual.leaf, dry ? witheredLeaves(leaves) : leaves, { origin: { x: 0, y: -BOX.y }, stem: visual.trunk.color, dry });
      return px;
    };

    it('fills out from stage to stage', () => {
      const [sapling, young, mature] = TREE_STAGE_STATES.map((stage) => countPixels(foliage(climberVisual(), stage)));
      expect(sapling).toBeLessThan(young);
      expect(young).toBeLessThan(mature);
    });

    it('keeps about 40 % of the leaves on a dead plant, hanging down and dry', () => {
      const visual = climberVisual({ leaf: { count: 20, frontRatio: 0 } });
      const leaves = vineLeaves(visual, 'mature', BOX, UNIT, 3);
      const dead = witheredLeaves(leaves);
      expect(dead.length).toBe(8);
      dead.forEach((leaf) => expect(Math.abs(leaf.angle - Math.PI / 2)).toBeLessThan(0.5));
      const green = (c: number) => ((c >> 8) & 0xff) > ((c >> 16) & 0xff) * 1.2 && c !== 0x141824;
      expect(countPixels(foliage(visual, 'mature'), green)).toBeGreaterThan(200);
      expect(countPixels(foliage(visual, 'mature', true), green)).toBeLessThan(20);
      expect(countPixels(foliage(visual, 'mature', true))).toBeLessThan(countPixels(foliage(visual, 'mature')) * 0.5);
    });

    it('turns each leaf of an autumn plant one of the autumn colours, keeping its shape', () => {
      const visual = climberVisual({ leaf: { count: 20, frontRatio: 0 } });
      const leaves = vineLeaves(visual, 'mature', BOX, UNIT, 3);
      const draw = (autumn: boolean) => {
        const px = new PixelCanvas(BOX.width * K, BOX.height * K);
        paintVineLeaves(px, K, visual.leaf, leaves, { origin: { x: 0, y: -BOX.y }, stem: visual.trunk.color, autumn });
        return px;
      };
      const [summer, autumn] = [draw(false), draw(true)];
      expect(countPixels(autumn)).toBe(countPixels(summer));
      const seen = AUTUMN_LEAF_COLORS.filter((color) => countPixels(autumn, (c) => Object.values(leafTones(color)).includes(c)) > 0);
      expect(seen.length).toBeGreaterThan(2);
    });

    it('draws the shoots that carry the fruit, and nothing for a cactus', () => {
      const px = new PixelCanvas(40, 40);
      paintVineLeaves(px, K, climberVisual().leaf, [], { origin: { x: 0, y: 0 }, stem: 0x5f8f2e, shoots: [{ from: { x: 0, y: -18 }, to: { x: 0, y: -4 } }] });
      expect(spanOf(px, { column: 20 })).toBeGreaterThan(24);

      const cactus = climberVisual({ leaf: { shape: 'rib' } });
      expect(countPixels(foliage(cactus, 'mature'))).toBe(0);
    });
  });
});
