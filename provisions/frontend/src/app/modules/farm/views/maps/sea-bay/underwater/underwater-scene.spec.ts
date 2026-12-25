import { TestBed } from '@angular/core/testing';
import { SeaFarmStore, SeaTileView } from '@state/index';
import { richPlayer, seaProviders, stockShrimp, T0, TestClock } from '../testing/sea-bay-test-kit';
import { MAX_DRAWN, SCENE_H, SCENE_W, seeded, UnderwaterScene } from './underwater-scene';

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

  it('draws at its art size, scaled up by CSS', () => {
    sceneOf(null);
    expect(canvas.width).toBe(SCENE_W);
    expect(canvas.height).toBe(SCENE_H);
  });

  it('shows an empty seabed for an empty tile, with no animals', () => {
    const scene = sceneOf(sea.tiles()[7]);
    scene.draw();
    expect(scene.critters.length).toBe(0);
    const ctx = canvas.getContext('2d')!;
    // Sand at the bottom, water at the top.
    const sand = ctx.getImageData(SCENE_W / 2 + 3, SCENE_H - 4, 1, 1).data;
    const water = ctx.getImageData(5, 5, 1, 1).data;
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
});
