import { DepthLayer, OccluderBox, orderAroundOccluder } from '@render/layers/depth-layer';
import { Container } from 'pixi.js';

/** A thing standing at the centre of tile (x, y), sorted by its depth `x + y` like crops and trees. */
interface Thing {
  name: string;
  x: number;
  y: number;
}

const at = (name: string, x: number, y: number): Thing => ({ name, x: x + 0.5, y: y + 0.5 });
const depth = (t: Thing) => Math.floor(t.x) + Math.floor(t.y);
const tileOf = (t: Thing) => ({ x: t.x, y: t.y });
const names = (list: readonly Thing[]) => list.map((t) => t.name);

describe('DepthLayer: ordering around the house', () => {
  // A 5 × 3 house at (10, 10): its faces towards the viewer are x = 15 and y = 13.
  const box: OccluderBox = { x: 10, y: 10, cols: 5, rows: 3 };
  const house: Thing = { name: 'house', x: 12.5, y: 11.5 };
  const order = (things: Thing[]) => names(orderAroundOccluder([...things].sort((a, b) => depth(a) - depth(b)), [house], box, tileOf));

  it('draws a tree behind the back of the house under it and one in front of it over it', () => {
    const result = order([at('back', 12, 9), at('front', 12, 14)]);
    expect(result).toEqual(['back', 'house', 'front']);
  });

  it('draws a tree beside the front-left corner over the house, though its depth is below a tree behind the back-right corner', () => {
    const corner = at('corner', 9, 13); // depth 22
    const behind = at('behind', 14, 9); // depth 23
    const result = order([corner, behind]);
    expect(result.indexOf('corner')).toBeGreaterThan(result.indexOf('house'));
    expect(result.indexOf('behind')).toBeLessThan(result.indexOf('house'));
  });

  it('draws a tree beside the right face over the house', () => {
    const result = order([at('right', 15, 10), at('left', 9, 12)]);
    expect(result).toEqual(['left', 'house', 'right']);
  });

  it('keeps depth order between things far across the screen from the house', () => {
    const far = [at('a', 0, 30), at('b', 1, 30), at('c', 30, 2)];
    const result = order(far);
    expect(result.filter((n) => n !== 'house')).toEqual(['a', 'b', 'c']);
  });

  it('keeps depth order between trees that move together in front of the house', () => {
    const result = order([at('near', 9, 13), at('nearer', 9, 14), at('behind', 14, 9)]);
    expect(result.indexOf('near')).toBeLessThan(result.indexOf('nearer'));
  });

  it('puts the parts of the house together, in their own order', () => {
    const roof: Thing = { name: 'roof', x: 12.5, y: 11.5 };
    const result = orderAroundOccluder([at('back', 12, 9), at('front', 12, 14)], [house, roof], box, tileOf);
    expect(names(result)).toEqual(['back', 'house', 'roof', 'front']);
  });

  it('returns the things unchanged without a house', () => {
    expect(names(orderAroundOccluder([at('a', 1, 1)], [], box, tileOf))).toEqual(['a']);
  });

  it('sorts its children by depth, and the house parts by their sides once it has a box', () => {
    const layer = new DepthLayer();
    const child = (x: number, y: number) => {
      const c = new Container();
      c.position.set(x + 0.5, y + 0.5);
      c.zIndex = x + y;
      return c;
    };
    const corner = child(9, 13);
    const behind = child(14, 9);
    const part = new Container();
    part.zIndex = 100;
    layer.addChild(behind, corner);
    layer.addOccluderPart(part);
    layer.sortChildren();
    expect(layer.children).toEqual([corner, behind, part]);

    layer.setOccluder(box, (c) => ({ x: c.position.x, y: c.position.y }));
    layer.sortChildren();
    expect(layer.children).toEqual([behind, part, corner]);

    layer.setOccluder(null);
    layer.sortChildren();
    expect(layer.children).toEqual([corner, behind, part]);
  });
});
