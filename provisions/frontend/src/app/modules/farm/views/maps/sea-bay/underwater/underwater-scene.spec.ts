import { TestBed } from '@angular/core/testing';
import { SeaFarmStore, SeaTileView } from '@state/index';
import { richPlayer, seaProviders, stockShrimp, T0, TestClock } from '../testing/sea-bay-test-kit';
import { SeaWeatherMix } from '../weather/sea-weather-look';
import { SeafoodFactory } from '@aquaculture/index';
import { spriteSize } from '../art/seafood-painter';
import { DENSITY, drawnScale, MAX_DRAWN, SCENE_H, SCENE_W, seeded, UnderwaterScene } from './underwater-scene';

describe('UnderwaterScene', () => {
  let clock: TestClock;
  let sea: SeaFarmStore;
  let canvas: HTMLCanvasElement;

  function sceneOf(view: SeaTileView | null): UnderwaterScene {
    const scene = new UnderwaterScene(canvas, () => clock.now);
    scene.setView(view);
    return scene;
  }

  function stockCrabs(count: number): SeaTileView {
    const tile = sea.tiles().find((view) => view.status === 'empty')!.index;
    sea.buyJuveniles('mud_crab', 2);
    sea.stock(tile, 'mud_crab', count);
    return sea.tile(tile)!;
  }

  beforeEach(() => {
    clock = { now: T0 };
    TestBed.configureTestingModule({ providers: seaProviders(clock) });
    sea = TestBed.inject(SeaFarmStore);
    richPlayer();
    canvas = document.createElement('canvas');
  });

  it('draws at twice its art size, for finer decorations, and is scaled up by CSS', () => {
    sceneOf(null);
    expect(canvas.width).toBe(SCENE_W * DENSITY);
    expect(canvas.height).toBe(SCENE_H * DENSITY);
  });

  it('shows an empty seabed for an empty tile, with no animals', () => {
    const scene = sceneOf(sea.tiles()[7]);
    scene.draw();
    expect(scene.critters.length).toBe(0);
    const ctx = canvas.getContext('2d')!;
    // Sand at the bottom, water at the top.
    const sand = ctx.getImageData((SCENE_W / 2 + 3) * DENSITY, (SCENE_H - 4) * DENSITY, 1, 1).data;
    const water = ctx.getImageData(5 * DENSITY, 5 * DENSITY, 1, 1).data;
    expect(sand[0]).toBeGreaterThan(sand[2]);
    expect(water[2]).toBeGreaterThan(water[0]);
  });

  it('draws one animal per head up to a limit, and keeps them while it is the same batch', () => {
    const tile = sea.tile(stockShrimp(sea, 50))!;
    const scene = sceneOf(tile);
    expect(scene.critters.length).toBe(MAX_DRAWN);
    const first = scene.critters[0];
    scene.setView(sea.tile(tile.index));
    expect(scene.critters[0]).toBe(first);
    expect(sceneOf(stockCrabs(5)).critters.length).toBe(5);
  });

  it('draws grown animals at their set size in art pixels: shrimp and mud crabs 40% smaller than blue crabs', () => {
    const catalog = SeafoodFactory.default.catalog;
    const grown = { stage: { id: 'adult', name: { en: 'Adult', vi: 'Trưởng thành' }, at: 0.75, size: 1 } };
    const width = (id: string, stage = grown) => spriteSize(catalog.get(id)!).w * drawnScale(stage, catalog.get(id)!);
    // Blue crab and fish as before the sprites gained 30% more pixels; shrimp and mud crabs 0.6 of that.
    expect(width('blue_crab')).toBeCloseTo(46.5, 0);
    expect(width('mud_crab')).toBeCloseTo(46.5 * 0.6, 0);
    expect(width('whiteleg_shrimp')).toBeCloseTo(36.5 * 0.6, 0);
    expect(width('tiger_shrimp')).toBeCloseTo(36.5 * 0.6, 0);
    expect(width('pompano')).toBeCloseTo(49, 0);
    expect(width('reef_squid')).toBeCloseTo(26.4, 0);
    expect(width('mud_crab', { stage: { ...grown.stage, size: 0.5 } })).toBeCloseTo(46.5 * 0.6 * 0.5, 0);
  });

  it('keeps crabs on the seabed and lets shrimp swim in the water', () => {
    const shrimp = sceneOf(sea.tile(stockShrimp(sea))!);
    const crabs = sceneOf(stockCrabs(6));
    for (let i = 0; i < 60; i++) {
      clock.now += 50;
      shrimp.step(0.05);
      crabs.step(0.05);
    }
    expect(crabs.critters.every((critter) => critter.y > 140)).toBeTrue();
    expect(shrimp.critters.some((critter) => critter.y < 120)).toBeTrue();
  });

  it('keeps sessile shellfish still', () => {
    const tile = sea.tiles().find((view) => view.status === 'empty')!.index;
    sea.buyJuveniles('hard_clam');
    sea.stock(tile, 'hard_clam', 20);
    const scene = sceneOf(sea.tile(tile));
    const before = scene.critters.map((critter) => critter.x);
    clock.now += 1000;
    scene.step(1);
    expect(scene.critters.map((critter) => critter.x)).toEqual(before);
  });

  it('draws the batch without throwing, in every frame it plays', () => {
    const scene = sceneOf(sea.tile(stockShrimp(sea))!);
    for (let i = 0; i < 10; i++) {
      clock.now += 250;
      scene.step(0.25);
      expect(() => scene.draw()).not.toThrow();
    }
  });

  it('runs with animation frames and stops', () => {
    const scene = sceneOf(null);
    scene.start();
    expect(scene.running).toBeTrue();
    scene.stop();
    expect(scene.running).toBeFalse();
  });

  it('gives each animal a stable place of its own', () => {
    expect(seeded(3, 1)).toBe(seeded(3, 1));
    expect(seeded(3, 1)).not.toBe(seeded(4, 1));
    expect(seeded(3, 1)).toBeGreaterThanOrEqual(0);
    expect(seeded(3, 1)).toBeLessThan(1);
  });

  it('darkens and muddies the water in a storm, and dims it a little in light rain', () => {
    const lightAt = (weather: 'clear' | 'rain' | 'storm') => {
      const scene = new UnderwaterScene(canvas, () => clock.now, new SeaWeatherMix(weather));
      scene.setView(sea.tiles()[7]);
      scene.step(0);
      scene.draw();
      const [r, g, b] = Array.from(canvas.getContext('2d')!.getImageData(4 * DENSITY, 60 * DENSITY, 1, 1).data);
      return { light: r + g + b, look: scene.look };
    };
    const clear = lightAt('clear');
    const rain = lightAt('rain');
    const storm = lightAt('storm');
    expect(clear.light).toBeGreaterThan(rain.light);
    expect(rain.light).toBeGreaterThan(storm.light);
    expect(storm.look.uwCurrent).toBeGreaterThan(rain.look.uwCurrent);
  });

  it('follows the mix it is given, the same as the sea surface', () => {
    const mix = new SeaWeatherMix('clear');
    const scene = sceneOf(null);
    scene.setMix(mix);
    mix.snap('storm');
    scene.step(0);
    expect(scene.look.uwMurk).toBeGreaterThan(0.3);
  });

  it('draws fewer specks in the water in low quality', () => {
    const scene = sceneOf(sea.tile(stockShrimp(sea))!);
    const high = scene.moteCount;
    scene.setQuality('low');
    expect(scene.moteCount).toBeLessThan(high);
    expect(() => scene.draw()).not.toThrow();
  });
});
