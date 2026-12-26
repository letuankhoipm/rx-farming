import { RenderConfig } from '@render/config/render.config';
import { Point } from '@render/util/coords.func';
import { SeaCamera } from './sea-camera';

interface Drag {
  lastX: number;
  lastY: number;
  startX: number;
  startY: number;
  moved: boolean;
}

/**
 * The gestures that move the Sea bay camera, as on the farm (`InputAdapter`): drag to pan (past a few px, so a tap still
 * picks a tile), pinch to zoom, wheel to zoom round the pointer. A drag that panned does not also pick the tile it began
 * on. Attach it outside the Angular zone: it never runs change detection.
 */
export class SeaCameraInput {
  private readonly _pointers = new Map<number, Point>();
  private _drag: Drag | null = null;
  private _pinch = 0;
  private _swallowClick = false;

  private readonly _onDown = (e: PointerEvent) => this._down(e);
  private readonly _onMove = (e: PointerEvent) => this._move(e);
  private readonly _onUp = (e: PointerEvent) => this._up(e);
  private readonly _onWheel = (e: WheelEvent) => this._wheel(e);
  private readonly _onClick = (e: MouseEvent) => this._click(e);
  private readonly _onBlur = () => this._reset();

  constructor(
    private readonly _el: HTMLElement,
    private readonly _camera: SeaCamera,
    private readonly _onPanning: (panning: boolean) => void = () => undefined,
    private readonly _dragThreshold: number = RenderConfig.dragThresholdPx,
  ) {}

  public attach(): void {
    this._el.addEventListener('pointerdown', this._onDown);
    this._el.addEventListener('pointermove', this._onMove);
    this._el.addEventListener('pointerup', this._onUp);
    this._el.addEventListener('pointercancel', this._onUp);
    this._el.addEventListener('wheel', this._onWheel, { passive: false });
    this._el.addEventListener('click', this._onClick, { capture: true });
    window.addEventListener('blur', this._onBlur);
  }

  public detach(): void {
    this._el.removeEventListener('pointerdown', this._onDown);
    this._el.removeEventListener('pointermove', this._onMove);
    this._el.removeEventListener('pointerup', this._onUp);
    this._el.removeEventListener('pointercancel', this._onUp);
    this._el.removeEventListener('wheel', this._onWheel);
    this._el.removeEventListener('click', this._onClick, { capture: true });
    window.removeEventListener('blur', this._onBlur);
    this._reset();
  }

  private _at(e: { clientX: number; clientY: number }): Point {
    const box = this._el.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  private _down(e: PointerEvent): void {
    const point = this._at(e);
    this._pointers.set(e.pointerId, point);
    this._swallowClick = false;
    if (this._pointers.size === 1) {
      this._drag = { lastX: point.x, lastY: point.y, startX: point.x, startY: point.y, moved: false };
    } else {
      if (this._drag) this._drag.moved = true;
      this._pinch = this._distance();
    }
  }

  private _move(e: PointerEvent): void {
    const previous = this._pointers.get(e.pointerId);
    if (!previous) return;
    const current = this._at(e);
    this._pointers.set(e.pointerId, current);
    if (this._pointers.size >= 2) {
      const other = [...this._pointers.entries()].find(([id]) => id !== e.pointerId)?.[1];
      if (!other) return;
      const distance = this._distance();
      this._camera.panBy((current.x - previous.x) / 2, (current.y - previous.y) / 2);
      if (this._pinch > 0) this._camera.setZoom(this._camera.state.zoom * (distance / this._pinch), (current.x + other.x) / 2, (current.y + other.y) / 2);
      this._pinch = distance;
      return;
    }
    const drag = this._drag;
    if (!drag) return;
    if (!drag.moved && Math.hypot(current.x - drag.startX, current.y - drag.startY) > this._dragThreshold) {
      drag.moved = true;
      this._capture(e.pointerId);
      this._onPanning(true);
    }
    if (drag.moved) this._camera.panBy(current.x - drag.lastX, current.y - drag.lastY);
    drag.lastX = current.x;
    drag.lastY = current.y;
  }

  private _up(e: PointerEvent): void {
    if (!this._pointers.delete(e.pointerId)) return;
    if (this._drag?.moved) this._swallowClick = true;
    if (this._pointers.size === 0) {
      if (this._drag?.moved) this._onPanning(false);
      this._drag = null;
    }
    this._pinch = this._pointers.size >= 2 ? this._distance() : 0;
  }

  private _wheel(e: WheelEvent): void {
    e.preventDefault();
    if (e.deltaY === 0) return;
    const point = this._at(e);
    this._camera.zoomNotch(e.deltaY < 0 ? 1 : -1, point.x, point.y);
  }

  /** The click that ends a pan reaches no tile. */
  private _click(e: MouseEvent): void {
    if (!this._swallowClick) return;
    this._swallowClick = false;
    e.preventDefault();
    e.stopPropagation();
  }

  private _capture(id: number): void {
    try {
      this._el.setPointerCapture(id);
    } catch {
      // A synthetic pointer (tests) cannot be captured; the drag works without it.
    }
  }

  private _reset(): void {
    const panning = !!this._drag?.moved;
    this._pointers.clear();
    this._drag = null;
    this._pinch = 0;
    if (panning) this._onPanning(false);
  }

  private _distance(): number {
    const points = [...this._pointers.values()];
    return points.length < 2 ? 0 : Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  }
}
