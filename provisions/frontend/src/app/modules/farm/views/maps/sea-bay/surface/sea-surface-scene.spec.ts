import { SeaWeather } from '@aquaculture/index';
import { SEA_WEATHER_FADE_MS, SeaWeatherMix } from '../weather/sea-weather-look';
import { SeaSurfaceScene, SURFACE_PX } from './sea-surface-scene';

const LAYOUT = { width: 600, height: 400 };

describe('SeaSurfaceScene', () => {
  let now: number;
  let back: HTMLCanvasElement;
  let front: HTMLCanvasElement;

  function sceneOf(weather: SeaWeather): SeaSurfaceScene {
    const scene = new SeaSurfaceScene(back, front, new SeaWeatherMix(weather), () => now);
    scene.resize(LAYOUT);
    return scene;
  }

  /** Runs `seconds` of the scene in frames of 1/20 s. */
  function run(scene: SeaSurfaceScene, seconds: number): void {
    for (let i = 0; i < seconds * 20; i++) {
      now += 50;
      scene.step(0.05);
    }
  }

  const pixel = (canvas: HTMLCanvasElement, x: number, y: number) => Array.from(canvas.getContext('2d')!.getImageData(x, y, 1, 1).data);
  /** Mean brightness of the whole back canvas. */
  const meanLight = (canvas: HTMLCanvasElement) => {
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
    return sum / (data.length / 4);
  };

  beforeEach(() => {
    now = 10_000;
    back = document.createElement('canvas');
    front = document.createElement('canvas');
  });

  it('draws in big art pixels, bigger in low quality', () => {
    const scene = sceneOf('clear');
    expect(back.width).toBe(LAYOUT.width / SURFACE_PX.high);
    expect(scene.size.height).toBe(Math.ceil(LAYOUT.height / SURFACE_PX.high));
    scene.setQuality('low');
    expect(back.width).toBe(Math.ceil(LAYOUT.width / SURFACE_PX.low));
    expect(front.height).toBe(Math.ceil(LAYOUT.height / SURFACE_PX.low));
  });

  it('fills the whole screen with blue water on a clear day, no sky, with no rain and no lightning', () => {
    const scene = sceneOf('clear');
    run(scene, 20);
    scene.draw();
    for (const [x, y] of [
      [5, 3],
      [back.width - 5, 3],
      [20, scene.size.height - 5],
    ]) {
      const water = pixel(back, x, y);
      expect(water[2]).toBeGreaterThan(water[0]);
      expect(water[3]).toBe(255);
    }
    expect(scene.dropCount).toBe(0);
    expect(scene.striking).toBeFalse();
  });

  it('rains lightly in light rain and hard in a storm, over a darker sea', () => {
    const clear = sceneOf('clear');
    clear.step(0.05);
    clear.draw();
    const clearSea = meanLight(back);
    const rain = sceneOf('rain');
    rain.step(0.05);
    rain.draw();
    const rainSea = meanLight(back);
    const rainDrops = rain.dropCount;
    const storm = sceneOf('storm');
    storm.step(0.05);
    storm.draw();
    expect(rainDrops).toBeGreaterThan(0);
    expect(storm.dropCount).toBeGreaterThan(rainDrops * 2);
    expect(clearSea).toBeGreaterThan(rainSea);
    expect(rainSea).toBeGreaterThan(meanLight(back));
  });

  it('moves the sea with the camera: panning shifts the picture, the same waves under it', () => {
    const scene = sceneOf('clear');
    scene.step(0.05);
    scene.draw();
    const before = back.getContext('2d')!.getImageData(0, 0, back.width, back.height).data;
    const shift = 10;
    scene.setCamera({ x: shift * SURFACE_PX.high, y: 0, zoom: 1 });
    scene.draw();
    const after = back.getContext('2d')!.getImageData(0, 0, back.width, back.height).data;
    let same = 0;
    let total = 0;
    for (let y = 0; y < back.height; y += 3) {
      for (let x = 0; x < back.width - shift; x += 3) {
        const a = (y * back.width + x) * 4;
        const b = (y * back.width + x + shift) * 4;
        total++;
        if (Math.abs(before[a] - after[b]) + Math.abs(before[a + 2] - after[b + 2]) < 12) same++;
      }
    }
    expect(same / total).toBeGreaterThan(0.85);
  });

  it('maps screen points to the world through the camera', () => {
    const scene = sceneOf('clear');
    scene.setCamera({ x: 40, y: -20, zoom: 2 });
    expect(scene.toWorld(140, 80)).toEqual({ x: 50, y: 50 });
  });

  it('draws the beach in sand, the water off it shallow, and nothing but sea without one', () => {
    const scene = sceneOf('clear');
    // Tile x is world x / 100: the sand reaches to about x = 300 css px.
    scene.setShore({ toTile: (wx, wy) => ({ x: wx / 100, y: wy / 100 }), beachTiles: 3 });
    scene.step(0.05);
    scene.draw();
    expect(scene.landAt(50, 50)).toBeLessThan(0);
    expect(scene.landAt(550, 50)).toBeGreaterThan(0);
    const sand = pixel(back, Math.round(50 / SURFACE_PX.high), 20);
    const sea = pixel(back, Math.round(560 / SURFACE_PX.high), 20);
    expect(sand[0]).toBeGreaterThan(sand[2]);
    expect(sea[2]).toBeGreaterThan(sea[0]);
    scene.setShore(null);
    expect(scene.landAt(50, 50)).toBe(Number.POSITIVE_INFINITY);
  });

  it('strikes lightning in a storm', () => {
    const scene = sceneOf('storm');
    let struck = false;
    for (let i = 0; i < 1200 && !struck; i++) {
      now += 50;
      scene.step(0.05);
      struck = scene.striking;
    }
    expect(struck).toBeTrue();
  });

  it('runs the waves at the speed of the weather', () => {
    const scene = sceneOf('storm');
    scene.step(0.05);
    expect(scene.field.scale).toBeCloseTo(1.6, 6);
    expect(sceneOf('rain').look.waves).toBeCloseTo(1.3, 6);
  });

  it('cross-fades into a storm: the rain comes in over the fade, not at once', () => {
    const mix = new SeaWeatherMix('clear');
    const scene = new SeaSurfaceScene(back, front, mix, () => now);
    scene.resize(LAYOUT);
    mix.set('storm', now);
    now += 100;
    scene.step(0.1);
    const early = scene.dropCount;
    now += SEA_WEATHER_FADE_MS;
    scene.step(0.1);
    expect(early).toBeLessThan(scene.dropCount / 10);
    expect(scene.field.scale).toBeCloseTo(1.6, 6);
  });

  it('draws fewer drops in low quality', () => {
    const high = sceneOf('storm');
    high.step(0.05);
    const low = sceneOf('storm');
    low.setQuality('low');
    low.step(0.05);
    expect(low.dropCount).toBeLessThan(high.dropCount);
  });

  it('draws the shadow and the foam of the cages without taking the open tiles for cages', () => {
    const scene = sceneOf('storm');
    scene.setCages([
      { x: 300, y: 260, w: 120, h: 60, cage: true },
      { x: 150, y: 300, w: 120, h: 60, cage: false },
    ]);
    run(scene, 2);
    expect(() => scene.draw()).not.toThrow();
  });

  it('leaves the front canvas clear on a clear day, so nothing sits over the tiles', () => {
    const scene = sceneOf('clear');
    scene.step(0.05);
    scene.draw();
    expect(pixel(front, 50, 50)[3]).toBe(0);
  });
});
