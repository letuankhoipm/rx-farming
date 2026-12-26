import { resolveMapLayout } from '@farming/index';
import { createFixture } from '@farming/testing/farming-test-kit';
import { FarmRenderer } from '@render/renderer/farm-renderer';
import { createFarmState } from '@render/core/farm-state';
import { HOUSE_CONFIG } from './house.config';
import { HouseService } from './house.service';

/** Pixi smoke specs for the house; skipped when the browser cannot create a WebGL/Canvas renderer. */
describe('HouseRenderer (through FarmRenderer)', () => {
  let container: HTMLElement;
  const layout = resolveMapLayout({ worldCols: 40, worldRows: 30, playableCols: 8, playableRows: 8, blockSize: 8, playableOrigin: { x: 28, y: 4 }, starterBlocks: [{ col: 0, row: 0 }] });
  const config = { ...HOUSE_CONFIG, origin: { x: 4, y: 6 }, safeOrigin: { x: 4, y: 6 } };

  beforeEach(() => {
    container = document.createElement('div');
    container.style.cssText = 'width:320px;height:240px;position:absolute;left:-9999px';
    document.body.appendChild(container);
  });

  afterEach(() => container.remove());

  async function start() {
    const farm = createFixture({ width: 40, height: 30 });
    const house = new HouseService({ config, layout, movable: true });
    const renderer = new FarmRenderer({ bus: farm.bus, house, manifestUrl: null, config: { animationsEnabled: false } });
    try {
      await renderer.init(container, createFarmState(farm.grid, farm.registry, undefined, undefined, (x, y) => house.isLotTile(x, y)));
    } catch {
      renderer.destroy();
      pending('no WebGL/Canvas renderer available');
    }
    const view = (renderer as unknown as { _house: { spriteCount: number; _roof: { alpha: number }; _glow: { alpha: number }; _smoke: { visible: boolean } } })._house;
    return { renderer, house, view };
  }

  it('draws base, vine, roof, glow, the vent smoke and the low garden wall', async () => {
    const { renderer, view } = await start();
    // base, vine, roof, glow, smoke, 4 front wall sections (the door column is open) and 2 x 2 side sections.
    expect(view.spriteCount).toBe(5 + 4 + 4);
    renderer.destroy();
  });

  it('fades the roof while an actor is hidden behind the house, and brings it back', async () => {
    const { renderer, view } = await start();
    renderer.setHouseActors([{ x: 5, y: 4 }]);
    expect(view._roof.alpha).toBeCloseTo(config.effects.roofFadeAlpha, 2);
    renderer.setHouseActors([{ x: 6, y: 12 }]);
    expect(view._roof.alpha).toBe(1);
    renderer.destroy();
  });

  it('lights the doorway, lamps and brazier at night', async () => {
    const { renderer, view } = await start();
    expect(view._glow.alpha).toBe(0);
    renderer.setNight(true);
    expect(view._glow.alpha).toBe(1);
    renderer.setNight(false);
    expect(view._glow.alpha).toBe(0);
    renderer.destroy();
  });

  it('dims the night glow together with the roof when an actor is under it', async () => {
    const { renderer, view } = await start();
    renderer.setNight(true);
    renderer.setHouseActors([{ x: 5, y: 4 }]);
    expect(view._glow.alpha).toBeCloseTo(config.effects.roofFadeAlpha, 2);
    renderer.destroy();
  });

  it('redraws when the house moves, and shows the footprint preview', async () => {
    const { renderer, house, view } = await start();
    expect(house.moveTo({ x: 12, y: 10 }).ok).toBeTrue();
    expect(view.spriteCount).toBe(13);
    renderer.setHousePreview({ x: 1, y: 1 }, false);
    renderer.setHousePreview(null);
    renderer.destroy();
  });

  it('smoke is thicker in winter than in summer', async () => {
    const { renderer, view } = await start();
    renderer.setSeason({ from: 'summer', to: 'summer', t: 0 });
    const summer = (view._smoke as unknown as { alpha: number }).alpha;
    renderer.setSeason({ from: 'winter', to: 'winter', t: 0 });
    expect((view._smoke as unknown as { alpha: number }).alpha).toBeGreaterThan(summer);
    renderer.destroy();
  });
});
