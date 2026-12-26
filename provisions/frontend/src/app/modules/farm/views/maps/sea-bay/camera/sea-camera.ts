import { RenderConfig } from '@render/config/render.config';
import { CameraState, clamp, clampCamera, focusOnPoint, Point, screenToWorld, zoomAround } from '@render/core/coords.func';

/** Zoom limits and steps of the camera, and how much of the world always stays in view. */
export interface SeaCameraConfig {
  minZoom: number;
  maxZoom: number;
  defaultZoom: number;
  zoomStep: number;
  visibleFraction: number;
}

/** The farm's camera settings (`RenderConfig`), so the sea zooms and pans as the land does. */
export const SEA_CAMERA_CONFIG: SeaCameraConfig = {
  minZoom: RenderConfig.minZoom,
  maxZoom: RenderConfig.maxZoom,
  defaultZoom: RenderConfig.defaultZoom,
  zoomStep: RenderConfig.zoomStep,
  visibleFraction: RenderConfig.cameraVisibleFraction,
};

interface Size {
  width: number;
  height: number;
}

/**
 * Pan, zoom and clamp over the Sea bay world, with the farm camera's maths (`coords.func`): screen = world × zoom +
 * (x, y). Pure: it only tells `onChange` where it is, and the page moves the world and redraws the sea.
 */
export class SeaCamera {
  private _state: CameraState;
  private _view: Size = { width: 1, height: 1 };
  private _world: Size = { width: 1, height: 1 };

  constructor(
    private readonly _config: SeaCameraConfig = SEA_CAMERA_CONFIG,
    private readonly _onChange: (state: Readonly<CameraState>) => void = () => undefined,
  ) {
    this._state = { x: 0, y: 0, zoom: _config.defaultZoom };
  }

  public get state(): Readonly<CameraState> {
    return this._state;
  }

  public get view(): Readonly<Size> {
    return this._view;
  }

  /** Size of the world, in css px at zoom 1. */
  public setWorld(width: number, height: number): void {
    this._world = { width: Math.max(1, width), height: Math.max(1, height) };
    this._set(this._state);
  }

  /** A new size of the view: the world point at its centre stays at the centre. */
  public resize(width: number, height: number): void {
    const old = this._view;
    const next = { width: Math.max(1, width), height: Math.max(1, height) };
    const centre = screenToWorld(old.width / 2, old.height / 2, this._state);
    this._view = next;
    this._set({ zoom: this._state.zoom, x: next.width / 2 - centre.x * this._state.zoom, y: next.height / 2 - centre.y * this._state.zoom });
  }

  public panBy(dx: number, dy: number): void {
    this._set({ ...this._state, x: this._state.x + dx, y: this._state.y + dy });
  }

  /** Sets the zoom (clamped), keeping the world point under `(sx, sy)` fixed; the view centre by default. */
  public setZoom(zoom: number, sx = this._view.width / 2, sy = this._view.height / 2): void {
    this._set(zoomAround(this._state, clamp(zoom, this._config.minZoom, this._config.maxZoom), sx, sy));
  }

  /** One notch of the wheel: in (`1`) or out (`-1`) by the zoom step, round `(sx, sy)`. */
  public zoomNotch(direction: 1 | -1, sx?: number, sy?: number): void {
    this.setZoom(this._state.zoom * Math.pow(this._config.zoomStep, direction), sx, sy);
  }

  /** Puts the world point `point` in the middle of the view, at `zoom` (the default zoom unless given). */
  public focus(point: Point, zoom: number = this._config.defaultZoom): void {
    this._set(focusOnPoint(point.x, point.y, clamp(zoom, this._config.minZoom, this._config.maxZoom), this._view.width, this._view.height));
  }

  /** The world point under screen point `(sx, sy)`. */
  public toWorld(sx: number, sy: number): Point {
    return screenToWorld(sx, sy, this._state);
  }

  private _set(candidate: CameraState): void {
    const clamped = clampCamera(candidate, this._world.width, this._world.height, this._view.width, this._view.height, this._config.visibleFraction);
    this._state = { zoom: clamped.zoom, x: Math.round(clamped.x), y: Math.round(clamped.y) };
    this._onChange(this._state);
  }
}
