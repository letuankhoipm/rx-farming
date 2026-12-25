import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { DepthLayer } from '@render/layers/depth-layer';
import { PEN_PREVIEW_INVALID, PEN_PREVIEW_VALID, PenRenderer } from '@render/livestock/pen-renderer';
import { PenAnimalView, PenSource, PenView } from '@render/livestock/pen-view';
import { RenderConfigValues } from '@render/config/render.config';
import { createLayerKit } from '../kits/layers-test-kit';

function animal(id: number, animation: PenAnimalView['animation'] = 'idle'): PenAnimalView {
  return { id, speciesId: 'chicken', look: { painter: 'bird', color: '#f4efe2', accent: '#d4262c', detail: '#e8a33a', drawnSize: 0.8 }, size: 1, animation };
}

function pen(id: number, overrides: Partial<PenView> = {}): PenView {
  return {
    id,
    typeId: 'chicken_coop',
    x: 2 + id * 5,
    y: 2,
    cols: 3,
    rows: 3,
    ground: 'straw',
    look: { wall: '#c98d4f', roof: '#b5452f', trim: '#f2e3c2' },
    level: 1,
    sheltered: false,
    count: 0,
    capacity: 4,
    alerts: [],
    animals: [],
    ...overrides,
  };
}

class FakeSource implements PenSource {
  public views: PenView[] = [];
  private readonly _listeners = new Set<() => void>();
  public pens(): readonly PenView[] {
    return this.views;
  }
  public onChange(listener: () => void): () => void {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }
  public isPenTile(x: number, y: number): boolean {
    return this.views.some((p) => x >= p.x && x < p.x + p.cols && y >= p.y && y < p.y + p.rows);
  }
  public set(views: PenView[]): void {
    this.views = views;
    this._listeners.forEach((l) => l());
  }
}

function setup(options: { animations?: boolean; renderConfig?: Partial<RenderConfigValues> } = {}) {
  const kit = createLayerKit({ animations: options.animations ?? false, renderConfig: options.renderConfig });
  const source = new FakeSource();
  const layer = new DepthLayer();
  const plane = new Container();
  const signs = new Container();
  const overlay = new Container();
  const renderer = new PenRenderer({ ctx: kit.ctx, source, layer, plane, signs, overlay, bake: () => Texture.WHITE, appFont: () => 'monospace' });
  source.onChange(() => renderer.sync());
  return { kit, source, layer, plane, signs, overlay, renderer };
}

describe('PenRenderer', () => {
  it('builds a pen with its floor, fences, shelter and sign', () => {
    const { source, renderer, layer, plane, signs } = setup();
    source.set([pen(1)]);
    expect(renderer.penCount).toBe(1);
    expect(plane.children.length).toBe(1);
    expect(signs.children.length).toBe(1);
    // 2 × cols + 2 × rows fence runs and the shelter.
    expect(layer.children.length).toBe(2 * 3 + 2 * 3 + 1);
  });

  it('adds and removes pens to match the source', () => {
    const { source, renderer, layer, plane, signs } = setup();
    source.set([pen(1), pen(2)]);
    expect(renderer.penCount).toBe(2);
    source.set([pen(2)]);
    expect(renderer.penCount).toBe(1);
    expect(plane.children.length).toBe(1);
    expect(signs.children.length).toBe(1);
    expect(layer.children.length).toBe(13);
    source.set([]);
    expect(renderer.penCount).toBe(0);
    expect(layer.children.length).toBe(0);
  });

  it('adds and removes animals, keeping the place of those that stay', () => {
    const { source, renderer, layer } = setup({ animations: true });
    source.set([pen(1, { animals: [animal(1, 'walk'), animal(2)], count: 2 })]);
    expect(renderer.animalCount(1)).toBe(2);
    renderer.update(0);
    renderer.update(200);
    renderer.update(400);
    const before = renderer.animalTile(1, 1);
    source.set([pen(1, { animals: [animal(1, 'walk'), animal(3)], count: 2 })]);
    expect(renderer.animalCount(1)).toBe(2);
    expect(renderer.animalTile(1, 2)).toBeNull();
    expect(renderer.animalTile(1, 3)).not.toBeNull();
    expect(renderer.animalTile(1, 1)).toEqual(before);
    expect(layer.children.filter((c) => c instanceof Sprite).length).toBe(1 + 2);
  });

  it('writes count/capacity on the sign and follows changes', () => {
    const { source, renderer } = setup();
    source.set([pen(1, { count: 2, capacity: 4 })]);
    expect(renderer.signText(1)).toBe('2/4');
    source.set([pen(1, { count: 3, capacity: 6, level: 2 })]);
    expect(renderer.signText(1)).toBe('3/6');
  });

  it('shows one icon per alert on the sign, four at most', () => {
    const { source, renderer } = setup();
    source.set([pen(1, { alerts: ['hungry'] })]);
    expect(renderer.signIconCount(1)).toBe(1);
    source.set([pen(1, { alerts: ['sick', 'hungry', 'dirty', 'ready'] })]);
    expect(renderer.signIconCount(1)).toBe(4);
    source.set([pen(1, { alerts: [] })]);
    expect(renderer.signIconCount(1)).toBe(0);
  });

  it('colours the preview green where a pen may go and red where not', () => {
    const { renderer } = setup();
    renderer.setPreview({ x: 3, y: 3, cols: 3, rows: 3, valid: true });
    expect(renderer.previewColor).toBe(PEN_PREVIEW_VALID);
    renderer.setPreview({ x: 3, y: 3, cols: 3, rows: 3, valid: false });
    expect(renderer.previewColor).toBe(PEN_PREVIEW_INVALID);
    renderer.setPreview(null);
    expect(renderer.previewColor).toBeNull();
    expect(renderer.preview).toBeNull();
  });

  it('keeps walking animals still while tweens are off (reduced motion)', () => {
    const { source, renderer } = setup({ animations: false });
    source.set([pen(1, { animals: [animal(1, 'walk')] })]);
    const start = renderer.animalTile(1, 1);
    renderer.update(0);
    renderer.update(1000);
    renderer.update(2000);
    expect(renderer.animalTile(1, 1)).toEqual(start);
  });

  it('moves only the animals that walk', () => {
    const { source, renderer } = setup({ animations: true });
    source.set([pen(1, { animals: [animal(1, 'walk'), animal(2, 'eat')] })]);
    const walker = renderer.animalTile(1, 1);
    const eater = renderer.animalTile(1, 2);
    for (let t = 0; t <= 2000; t += 100) renderer.update(t);
    expect(renderer.animalTile(1, 1)).not.toEqual(walker);
    expect(renderer.animalTile(1, 2)).toEqual(eater);
  });

  it('puts sheltered animals to sleep by the shelter door', () => {
    const { source, renderer, kit } = setup();
    source.set([pen(1, { sheltered: true, animals: [animal(1, 'walk'), animal(2)] })]);
    const size = kit.ctx.config.tileSize;
    const sprite = renderer.animalSprite(1, 1)!;
    expect(sprite.position.y).toBeCloseTo((2 + 1.15) * size, 3);
  });

  it('faces a walking animal the way it goes by flipping its sprite', () => {
    const { source, renderer } = setup({ animations: true });
    source.set([pen(1, { animals: [animal(4, 'walk')] })]);
    const signs = new Set<number>();
    for (let t = 0; t <= 20000; t += 100) {
      renderer.update(t);
      signs.add(Math.sign(renderer.animalSprite(1, 4)!.scale.x));
    }
    expect(signs.size).toBe(2);
  });

  it('sorts an animal at the front of the yard after one at the back', () => {
    const { source, renderer } = setup({ renderConfig: { viewMode: 'isometric' } });
    source.set([pen(1, { animals: [animal(1), animal(2), animal(3), animal(4)] })]);
    const tiles = [1, 2, 3, 4].map((id) => ({ tile: renderer.animalTile(1, id)!, z: renderer.animalSprite(1, id)!.zIndex }));
    tiles.sort((a, b) => a.tile.x + a.tile.y - (b.tile.x + b.tile.y));
    for (let i = 1; i < tiles.length; i++) expect(tiles[i].z).toBeGreaterThanOrEqual(tiles[i - 1].z);
  });

  it('hides a pen off screen and shows it again', () => {
    const { source, renderer, plane } = setup();
    source.set([pen(1, { animals: [animal(1)] })]);
    renderer.cull(new Rectangle(-100000, -100000, 10, 10));
    expect(plane.children[0].renderable).toBeFalse();
    expect(renderer.animalSprite(1, 1)!.renderable).toBeFalse();
    renderer.cull(null);
    expect(plane.children[0].renderable).toBeTrue();
  });

  it('rebuilds every pen, keeping the preview', () => {
    const { source, renderer } = setup();
    source.set([pen(1, { count: 1, animals: [animal(1)] })]);
    renderer.setPreview({ x: 0, y: 0, cols: 3, rows: 3, valid: true });
    renderer.rebuild();
    expect(renderer.penCount).toBe(1);
    expect(renderer.animalCount(1)).toBe(1);
    expect(renderer.previewColor).toBe(PEN_PREVIEW_VALID);
  });

  it('changes its footprint key only when a pen is placed, moved or removed', () => {
    const { source, renderer } = setup();
    source.set([pen(1)]);
    const key = renderer.footprintKey;
    source.set([pen(1, { count: 2 })]);
    expect(renderer.footprintKey).toBe(key);
    source.set([pen(1, { x: 20 })]);
    expect(renderer.footprintKey).not.toBe(key);
  });

  it('removes everything it drew on destroy', () => {
    const { source, renderer, layer, plane, signs, overlay } = setup();
    source.set([pen(1, { animals: [animal(1)] })]);
    renderer.destroy();
    expect(layer.children.length).toBe(0);
    expect(plane.children.length).toBe(0);
    expect(signs.children.length).toBe(0);
    expect(overlay.children.length).toBe(0);
  });
});
