import { Container, FederatedPointerEvent, Rectangle } from 'pixi.js';
import { RenderConfigValues } from '../config/render.config';
import { isInBounds, Point, worldToTile } from '../util/coords.func';
import { Projection } from '../util/projection.func';
import { CameraController } from './camera-controller';
import { FarmViewEvents } from './farm-state';

type Emit = <K extends keyof FarmViewEvents>(name: K, payload: FarmViewEvents[K]) => void;

interface Drag {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  button: number;
  moved: boolean;
}

/**
 * Pointer → tile events. One full-screen hit area on the stage receives pointer events; gestures drive the
 * camera, and render-level `tileHover` / `tileClick` are emitted. It never triggers game actions.
 */
export class InputAdapter {
  private readonly _pointers = new Map<number, Point>();
  private _drag: Drag | null = null;
  private _pinchDistance = 0;
  private _hover: Point | null = null;

  private readonly _onDown = (e: FederatedPointerEvent) => this._down(e);
  private readonly _onMove = (e: FederatedPointerEvent) => this._move(e);
  private readonly _onUp = (e: FederatedPointerEvent) => this._up(e);
  private readonly _onCancel = (e: FederatedPointerEvent) => this._end(e.pointerId);
  private readonly _onLeave = () => this._setHover(null);
  private readonly _onWheel = (e: WheelEvent) => this._wheel(e);
  private readonly _onContextMenu = (e: Event) => e.preventDefault();

  constructor(
    private readonly _stage: Container,
    private readonly _canvas: HTMLCanvasElement,
    private readonly _camera: CameraController,
    private readonly _config: RenderConfigValues,
    private readonly _grid: () => { width: number; height: number },
    private readonly _projection: () => Projection,
    private readonly _emit: Emit,
  ) {}

  public attach(screen: Rectangle): void {
    this._stage.eventMode = 'static';
    this._stage.hitArea = screen;
    this._stage.on('pointerdown', this._onDown);
    this._stage.on('pointermove', this._onMove);
    this._stage.on('pointerup', this._onUp);
    this._stage.on('pointerupoutside', this._onUp);
    this._stage.on('pointercancel', this._onCancel);
    this._stage.on('pointerleave', this._onLeave);
    this._canvas.addEventListener('wheel', this._onWheel, { passive: false });
    this._canvas.addEventListener('contextmenu', this._onContextMenu);
  }

  public detach(): void {
    this._stage.off('pointerdown', this._onDown);
    this._stage.off('pointermove', this._onMove);
    this._stage.off('pointerup', this._onUp);
    this._stage.off('pointerupoutside', this._onUp);
    this._stage.off('pointercancel', this._onCancel);
    this._stage.off('pointerleave', this._onLeave);
    this._canvas.removeEventListener('wheel', this._onWheel);
    this._canvas.removeEventListener('contextmenu', this._onContextMenu);
    this._pointers.clear();
    this._drag = null;
  }

  private _down(e: FederatedPointerEvent): void {
    this._pointers.set(e.pointerId, { x: e.global.x, y: e.global.y });
    if (this._pointers.size === 1) {
      this._drag = { startX: e.global.x, startY: e.global.y, lastX: e.global.x, lastY: e.global.y, button: e.button, moved: false };
    } else if (this._drag) {
      this._drag.moved = true;
      this._pinchDistance = this._distance();
    }
  }

  private _move(e: FederatedPointerEvent): void {
    const previous = this._pointers.get(e.pointerId);
    if (!previous) {
      this._setHover(this._tileAt(e.global.x, e.global.y));
      return;
    }
    const current = { x: e.global.x, y: e.global.y };
    if (this._pointers.size >= 2) {
      this._pinch(e.pointerId, previous, current);
    } else if (this._drag) {
      const drag = this._drag;
      if (!drag.moved && Math.hypot(current.x - drag.startX, current.y - drag.startY) > this._config.dragThresholdPx) {
        drag.moved = true;
      }
      if (drag.moved) this._camera.panBy(current.x - drag.lastX, current.y - drag.lastY);
      drag.lastX = current.x;
      drag.lastY = current.y;
    }
    this._pointers.set(e.pointerId, current);
    if (this._drag && !this._drag.moved) this._setHover(this._tileAt(current.x, current.y));
  }

  private _pinch(id: number, previous: Point, current: Point): void {
    const other = [...this._pointers.entries()].find(([key]) => key !== id)?.[1];
    if (!other) return;
    this._pointers.set(id, current);
    const distance = this._distance();
    const midX = (current.x + other.x) / 2;
    const midY = (current.y + other.y) / 2;
    this._camera.panBy((current.x - previous.x) / 2, (current.y - previous.y) / 2);
    if (this._pinchDistance > 0) this._camera.setZoom(this._camera.state.zoom * (distance / this._pinchDistance), midX, midY);
    this._pinchDistance = distance;
  }

  private _up(e: FederatedPointerEvent): void {
    const drag = this._drag;
    const wasSingle = this._pointers.size === 1;
    if (drag && wasSingle && !drag.moved) {
      const tile = this._tileAt(e.global.x, e.global.y);
      if (tile) this._emit('tileClick', { x: tile.x, y: tile.y, button: drag.button });
    }
    this._end(e.pointerId);
  }

  private _end(pointerId: number): void {
    this._pointers.delete(pointerId);
    if (this._pointers.size === 0) this._drag = null;
    this._pinchDistance = this._pointers.size >= 2 ? this._distance() : 0;
  }

  private _wheel(e: WheelEvent): void {
    e.preventDefault();
    const rect = this._canvas.getBoundingClientRect();
    const factor = e.deltaY < 0 ? this._config.zoomStep : 1 / this._config.zoomStep;
    this._camera.setZoom(this._camera.state.zoom * factor, e.clientX - rect.left, e.clientY - rect.top);
  }

  private _distance(): number {
    const points = [...this._pointers.values()];
    return points.length < 2 ? 0 : Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  }

  private _tileAt(sx: number, sy: number): Point | null {
    const projected = this._camera.screenToWorld(sx, sy);
    const world = this._projection().toWorld(projected.x, projected.y);
    const tile = worldToTile(world.x, world.y, this._config.tileSize);
    const grid = this._grid();
    return isInBounds(tile.x, tile.y, grid.width, grid.height) ? tile : null;
  }

  private _setHover(tile: Point | null): void {
    if (tile?.x === this._hover?.x && tile?.y === this._hover?.y) return;
    this._hover = tile;
    this._emit('tileHover', tile);
  }
}
