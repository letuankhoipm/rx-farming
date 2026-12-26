import { RenderConfig } from '@render/config/render.config';
import { SEA_CAMERA_CONFIG, SeaCamera } from './sea-camera';

describe('SeaCamera', () => {
  function camera(): SeaCamera {
    const cam = new SeaCamera();
    cam.resize(800, 600);
    cam.setWorld(2000, 1000);
    return cam;
  }

  it('uses the farm camera settings, so the sea zooms like the land', () => {
    expect(SEA_CAMERA_CONFIG.minZoom).toBe(RenderConfig.minZoom);
    expect(SEA_CAMERA_CONFIG.maxZoom).toBe(RenderConfig.maxZoom);
    expect(SEA_CAMERA_CONFIG.zoomStep).toBe(RenderConfig.zoomStep);
    expect(SEA_CAMERA_CONFIG.visibleFraction).toBe(RenderConfig.cameraVisibleFraction);
  });

  it('opens on a point of the world, in the middle of the view, at the default zoom', () => {
    const cam = camera();
    cam.focus({ x: 1000, y: 500 });
    expect(cam.state).toEqual({ x: -600, y: -200, zoom: RenderConfig.defaultZoom });
    expect(cam.toWorld(400, 300)).toEqual({ x: 1000, y: 500 });
  });

  it('zooms round a point of the screen, keeping the world point under it', () => {
    const cam = camera();
    cam.focus({ x: 1000, y: 500 });
    const under = cam.toWorld(200, 150);
    cam.zoomNotch(1, 200, 150);
    expect(cam.state.zoom).toBeCloseTo(RenderConfig.zoomStep, 9);
    const after = cam.toWorld(200, 150);
    expect(after.x).toBeCloseTo(under.x, 0);
    expect(after.y).toBeCloseTo(under.y, 0);
  });

  it('keeps the zoom within the farm limits', () => {
    const cam = camera();
    cam.setZoom(99);
    expect(cam.state.zoom).toBe(RenderConfig.maxZoom);
    cam.setZoom(0.01);
    expect(cam.state.zoom).toBe(RenderConfig.minZoom);
  });

  it('pans, but never so far that the world leaves the view', () => {
    const cam = camera();
    cam.focus({ x: 1000, y: 500 });
    cam.panBy(-30, 12);
    expect(cam.state).toEqual({ x: -630, y: -188, zoom: 1 });
    cam.panBy(-1e6, -1e6);
    // A quarter of the view stays covered by the world.
    expect(cam.state.x).toBe(800 * RenderConfig.cameraVisibleFraction - 2000);
    expect(cam.state.y).toBe(600 * RenderConfig.cameraVisibleFraction - 1000);
  });

  it('keeps the point at the middle of the view when the view changes size', () => {
    const cam = camera();
    cam.focus({ x: 1000, y: 500 });
    cam.resize(1000, 400);
    expect(cam.toWorld(500, 200)).toEqual({ x: 1000, y: 500 });
  });

  it('tells where it is after every move', () => {
    const seen: number[] = [];
    const cam = new SeaCamera(undefined, (state) => seen.push(state.zoom));
    cam.resize(800, 600);
    cam.setZoom(2);
    expect(seen[seen.length - 1]).toBe(2);
  });
});
