import { Container } from 'pixi.js';
import { RenderConfigValues } from '../config/render.config';
import { CameraState, clamp, clampCamera, focusOnPoint, Point, screenToWorld, zoomAround } from '../util/coords.func';
import { Projection } from '../util/projection.func';

export interface Size {
  width: number;
  height: number;
}

/** Pan / zoom / clamp for the `world` container. All maths lives in `coords.func.ts`. */
export class CameraController {
  private _state: CameraState;

  constructor(
    private readonly _world: Container,
    private readonly _config: RenderConfigValues,
    private readonly _projection: () => Projection,
    private readonly _viewSize: () => Size,
    /** Tile the camera opens on; `null` centres the farm. */
    private readonly _focus: () => Point | null = () => null,
    /** Called after every move or zoom (the renderer culls what left the view). */
    private readonly _onChange: () => void = () => undefined,
  ) {
    this._state = { x: 0, y: 0, zoom: _config.defaultZoom };
  }

  public get state(): Readonly<CameraState> {
    return this._state;
  }

  public screenToWorld(sx: number, sy: number): Point {
    return screenToWorld(sx, sy, this._state);
  }

  public panBy(dx: number, dy: number): void {
    this._set({ ...this._state, x: this._state.x + dx, y: this._state.y + dy });
  }

  /** Sets the zoom (clamped), keeping the world point under `(sx, sy)` fixed; defaults to the view centre. */
  public setZoom(zoom: number, sx?: number, sy?: number): void {
    const view = this._viewSize();
    const next = clamp(zoom, this._config.minZoom, this._config.maxZoom);
    this._set(zoomAround(this._state, next, sx ?? view.width / 2, sy ?? view.height / 2));
  }

  public focusTile(x: number, y: number): void {
    const view = this._viewSize();
    const size = this._config.tileSize;
    const point = this._projection().toScreen((x + 0.5) * size, (y + 0.5) * size);
    this._set(focusOnPoint(point.x, point.y, this._state.zoom, view.width, view.height));
  }

  /** Default zoom, on the focus tile (the playable land) or else the middle of the farm. */
  public reset(): void {
    const projection = this._projection();
    const view = this._viewSize();
    const focus = this._focus();
    const size = this._config.tileSize;
    const point = focus ? projection.toScreen((focus.x + 0.5) * size, (focus.y + 0.5) * size) : { x: projection.bounds.width / 2, y: projection.bounds.height / 2 };
    this._set(focusOnPoint(point.x, point.y, this._config.defaultZoom, view.width, view.height));
  }

  /** Keeps the world point at the view centre fixed across a viewport size change. */
  public onResize(oldView: Size, newView: Size): void {
    const centre = screenToWorld(oldView.width / 2, oldView.height / 2, this._state);
    this._set({
      zoom: this._state.zoom,
      x: newView.width / 2 - centre.x * this._state.zoom,
      y: newView.height / 2 - centre.y * this._state.zoom,
    });
  }

  private _set(candidate: CameraState): void {
    const world = this._projection().bounds;
    const view = this._viewSize();
    const clamped = clampCamera(candidate, world.width, world.height, view.width, view.height, this._config.cameraVisibleFraction);
    this._state = this._config.pixelArt ? { ...clamped, x: Math.round(clamped.x), y: Math.round(clamped.y) } : clamped;
    this._world.position.set(this._state.x, this._state.y);
    this._world.scale.set(this._state.zoom);
    this._onChange();
  }
}
