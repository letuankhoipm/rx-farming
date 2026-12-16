import { GroundRenderer } from '@render/layers/ground-renderer';
import { createLayerKit } from '@render/tests/kits/layers-test-kit';

describe('GroundRenderer', () => {
  function setup() {
    const kit = createLayerKit({ width: 24, height: 16 });
    const ground = kit.layer();
    const decor = kit.layer();
    return { ...kit, ground, decor, renderer: new GroundRenderer(ground, decor, kit.ctx) };
  }

  it('lays one grass sprite per tile and seeded decor on some tiles', () => {
    const t = setup();
    t.renderer.build();
    expect(t.ground.children.length).toBe(24 * 16);
    expect(t.renderer.decorCount).toBeGreaterThan(0);
    expect(t.decor.children.length).toBe(t.renderer.decorCount);
  });

  it('is identical across rebuilds with the same seed', () => {
    const t = setup();
    t.renderer.build();
    const first = t.decor.children.map((c) => `${c.x},${c.y}`);
    t.renderer.build();
    expect(t.decor.children.map((c) => `${c.x},${c.y}`)).toEqual(first);
    expect(t.ground.children.length).toBe(24 * 16);
  });

  it('hides decor on tilled tiles and shows it again when untilled', () => {
    const t = setup();
    t.renderer.build();
    const sprite = t.decor.children[0];
    const x = Math.floor(sprite.x / t.ctx.config.tileSize);
    const y = Math.floor(sprite.y / t.ctx.config.tileSize);
    t.farm.grid.get(x, y)!.state = 'tilled';
    t.renderer.reconcile(x, y);
    expect(sprite.visible).toBeFalse();
    t.farm.grid.get(x, y)!.state = 'untilled';
    t.renderer.reconcile(x, y);
    expect(sprite.visible).toBeTrue();
  });

  it('edge case 11: clear destroys the old display objects', () => {
    const t = setup();
    t.renderer.build();
    t.renderer.clear();
    expect(t.ground.children.length).toBe(0);
    expect(t.decor.children.length).toBe(0);
    expect(t.renderer.decorCount).toBe(0);
  });

  it('isometric: adds a bank under every front-edge tile and stands grass at the projected tile centre', () => {
    const kit = createLayerKit({ width: 4, height: 3, renderConfig: { viewMode: 'isometric' } });
    const ground = kit.layer();
    new GroundRenderer(ground, kit.layer(), kit.ctx).build();
    const banks = 4 + 3;
    expect(ground.children.length).toBe(4 * 3 + banks);
    const size = kit.ctx.config.tileSize;
    const center = kit.ctx.projection.toScreen(size / 2, size / 2);
    expect({ x: ground.children[banks].x, y: ground.children[banks].y }).toEqual(center);
  });

  it('optionally adds a border', () => {
    const kit = createLayerKit({ width: 4, height: 4, renderConfig: { gridBorder: true } });
    const ground = kit.layer();
    new GroundRenderer(ground, kit.layer(), kit.ctx).build();
    expect(ground.children.length).toBe(4 * 4 + 1);
  });
});
