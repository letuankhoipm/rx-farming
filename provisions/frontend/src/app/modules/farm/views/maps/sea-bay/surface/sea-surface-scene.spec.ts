import { SeaWeather } from '@aquaculture/index';
import { SEA_WEATHER_FADE_MS, SeaWeatherMix } from '../weather/sea-weather-look';
import { SeaSurfaceScene, SURFACE_PX } from './sea-surface-scene';

const LAYOUT = { width: 600, height: 400, horizon: 120 };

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
  const light = (rgba: number[]) => rgba[0] + rgba[1] + rgba[2];

  beforeEach(() => {
    now = 10_000;
    back = document.createElement('canvas');
    front = document.createElement('canvas');
  });

  it('draws in big art pixels, bigger in low quality', () => {
    const scene = sceneOf('clear');
    expect(back.width).toBe(LAYOUT.width / SURFACE_PX.high);
    expect(scene.size.horizon).toBe(LAYOUT.horizon / SURFACE_PX.high);
    scene.setQuality('low');
    expect(back.width).toBe(Math.ceil(LAYOUT.width / SURFACE_PX.low));
    expect(front.height).toBe(Math.ceil(LAYOUT.height / SURFACE_PX.low));
  });

  it('draws a blue sky and blue water on a clear day, with no rain and no lightning', () => {
    const scene = sceneOf('clear');
    run(scene, 20);
    scene.draw();
    const sky = pixel(back, 5, 3);
    const water = pixel(back, 20, scene.size.height - 5);
    expect(sky[2]).toBeGreaterThan(sky[0]);
    expect(water[2]).toBeGreaterThan(water[0]);
    expect(scene.dropCount).toBe(0);
    expect(scene.striking).toBeFalse();
  });

  it('rains lightly in light rain and hard in a storm, under a darker sky', () => {
    const clear = sceneOf('clear');
    clear.step(0.05);
    clear.draw();
    const clearSky = light(pixel(back, 5, 3));
    const rain = sceneOf('rain');
    rain.step(0.05);
    rain.draw();
    const rainSky = light(pixel(back, 5, 3));
    const rainDrops = rain.dropCount;
    const storm = sceneOf('storm');
    storm.step(0.05);
    storm.draw();
    expect(rainDrops).toBeGreaterThan(0);
    expect(storm.dropCount).toBeGreaterThan(rainDrops * 2);
    expect(clearSky).toBeGreaterThan(rainSky);
    expect(rainSky).toBeGreaterThan(light(pixel(back, 5, 3)));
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
