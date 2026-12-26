import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import { SeaWeather } from '@aquaculture/index';
import { CameraState } from '@render/util/coords.func';
import { EffectsQuality } from '@settings/index';
import { SeaCamera } from '../camera/sea-camera';
import { SeaCameraInput } from '../camera/sea-camera-input';
import { SeaWorld } from '../camera/sea-world';
import { SeaFxBudget } from '../weather/sea-fx-quality';
import { SeaWeatherMix } from '../weather/sea-weather-look';
import { CageShape, SeaSurfaceScene } from './sea-surface-scene';

/** Elements of the content that ride the waves: `cage` and `water` tiles rise and tilt, `float` parts (icons, bars) only rise. */
export const BOB_ATTR = 'data-bob';

/** How often the places of the tiles are read again besides on resize (tiles built, grid changed). */
const REFRESH_MS = 1000;

interface BobTarget {
  el: HTMLElement;
  tilt: boolean;
  /** Centre at rest, in css px of the world (zoom 1). */
  x: number;
  y: number;
}

/**
 * The Sea bay on the whole screen (RXF-016): the canvases of `SeaSurfaceScene` behind and in front of the world, and the
 * world itself (the content: the tiles), moved by a camera that pans and zooms as the farm's does (drag, pinch, wheel,
 * and the pan keys). Only the world moves: whatever sits outside this component (the HUD) keeps its size and place.
 * Elements of the content marked `data-bob` ride the waves by a few px, so they stay easy to read and to tap. The
 * animation runs outside the Angular zone, waits while `paused` (the Underwater View covers the sea), and does not run
 * at all for players who reduce motion: they get a still sea, drawn again when the camera moves.
 */
@Component({
  selector: 'app-sea-surface',
  templateUrl: './sea-surface.component.html',
  styleUrls: ['./sea-surface.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeaSurfaceComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) mix!: SeaWeatherMix;
  /** The world the camera moves over: its size, the cage grid and the beach. */
  @Input({ required: true }) world!: SeaWorld;
  /** The weather now, as a data attribute of the scene. */
  @Input() weather: SeaWeather = 'clear';
  @Input() quality: EffectsQuality = 'auto';
  @Input() paused = false;
  /** The pan keys move the camera; off while a dialog is open. */
  @Input() panEnabled = true;

  @ViewChild('back', { static: true }) private readonly _back!: ElementRef<HTMLCanvasElement>;
  @ViewChild('front', { static: true }) private readonly _front!: ElementRef<HTMLCanvasElement>;
  @ViewChild('view', { static: true }) private readonly _view!: ElementRef<HTMLElement>;
  @ViewChild('stage', { static: true }) private readonly _stage!: ElementRef<HTMLElement>;

  /** The pan keys (`appKeyboardPan`) move the camera, as on the farm. */
  public readonly panView = (dx: number, dy: number): void => this._camera.panBy(dx, dy);

  private readonly _budget = new SeaFxBudget();
  private readonly _camera = new SeaCamera(undefined, (state) => this._onCamera(state));
  private _input: SeaCameraInput | null = null;
  private _scene: SeaSurfaceScene | null = null;
  private _frame: number | null = null;
  private _last = 0;
  private _refreshAt = 0;
  private _targets: BobTarget[] = [];
  private _resize: ResizeObserver | null = null;
  private _focused = false;

  constructor(private readonly _zone: NgZone) {}

  public get scene(): SeaSurfaceScene | null {
    return this._scene;
  }

  public get camera(): SeaCamera {
    return this._camera;
  }

  public get running(): boolean {
    return this._frame !== null;
  }

  public ngAfterViewInit(): void {
    this._budget.setSetting(this.quality);
    this._scene = new SeaSurfaceScene(this._back.nativeElement, this._front.nativeElement, this.mix);
    this._scene.setQuality(this._budget.quality);
    this._scene.setShore(this.world);
    this._camera.setWorld(this.world.width, this.world.height);
    this._layout();
    const view = this._view.nativeElement;
    this._zone.runOutsideAngular(() => {
      this._input = new SeaCameraInput(view, this._camera, (panning) => view.classList.toggle('rxf--surface-panning', panning));
      this._input.attach();
      if (typeof ResizeObserver === 'function') {
        this._resize = new ResizeObserver(() => {
          this._layout();
          if (!this.running) this._still();
        });
        this._resize.observe(view);
      }
    });
    this._still();
    this._sync();
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (!this._scene) return;
    if (changes['mix']) this._scene.setMix(this.mix);
    if (changes['world']) {
      this._scene.setShore(this.world);
      this._camera.setWorld(this.world.width, this.world.height);
      this._camera.focus(this.world.focus);
      this._refreshAt = 0;
    }
    if (changes['quality']) {
      this._budget.setSetting(this.quality);
      this._scene.setQuality(this._budget.quality);
      this._layout();
    }
    if (changes['paused'] || changes['weather']) this._sync();
  }

  public ngOnDestroy(): void {
    this._stop();
    this._resize?.disconnect();
    this._input?.detach();
  }

  /** Runs or stops the animation as `paused` and the motion setting say; a still sea is drawn once. */
  private _sync(): void {
    if (this.paused || this._reducedMotion()) {
      this._stop();
      if (!this.paused) this._still();
      return;
    }
    if (this._frame !== null) return;
    this._zone.runOutsideAngular(() => {
      this._last = performance.now();
      const loop = (time: number) => {
        const dtMs = time - this._last;
        this._last = time;
        this._tick(time, dtMs);
        this._frame = requestAnimationFrame(loop);
      };
      this._frame = requestAnimationFrame(loop);
    });
  }

  private _stop(): void {
    if (this._frame !== null) cancelAnimationFrame(this._frame);
    this._frame = null;
  }

  private _tick(time: number, dtMs: number): void {
    const scene = this._scene;
    if (!scene) return;
    if (this._budget.frame(dtMs)) {
      scene.setQuality(this._budget.quality);
      this._layout();
    }
    if (time >= this._refreshAt) {
      this._refreshAt = time + REFRESH_MS;
      this._readTargets();
    }
    scene.step(dtMs / 1000);
    scene.draw();
    for (const target of this._targets) {
      const bob = scene.field.bob(target.x, target.y);
      const lift = Math.round(bob.y * 2) / 2;
      target.el.style.transform = target.tilt ? `translate3d(0, ${lift}px, 0) rotate(${bob.tilt.toFixed(2)}deg)` : `translate3d(0, ${lift}px, 0)`;
    }
  }

  /** One frame, still: reduced motion, or before the loop starts. */
  private _still(): void {
    if (!this._scene) return;
    this._readTargets();
    this._scene.step(0);
    this._scene.draw();
  }

  /** The camera moved: the world follows it, and the sea under it too. */
  private _onCamera(state: Readonly<CameraState>): void {
    if (this._stage) this._stage.nativeElement.style.transform = `translate3d(${state.x}px, ${state.y}px, 0) scale(${state.zoom})`;
    if (!this._scene) return;
    this._scene.setCamera(state);
    if (!this.running) this._scene.draw();
  }

  private _layout(): void {
    const view = this._view.nativeElement;
    this._scene?.resize({ width: view.clientWidth, height: view.clientHeight });
    this._camera.resize(view.clientWidth, view.clientHeight);
    // The first time the view has a size, the camera opens on the cage grid.
    if (!this._focused && view.clientWidth > 0) {
      this._focused = true;
      this._camera.focus(this.world.focus);
    }
    this._refreshAt = 0;
  }

  /**
   * Reads where the tiles are in the world, taking off the lift they have now so their place at rest does not drift.
   * Their sizes are their layout sizes, which are in world px already.
   */
  private _readTargets(): void {
    const view = this._view.nativeElement;
    const box = view.getBoundingClientRect();
    const cages: CageShape[] = [];
    this._targets = Array.from(view.querySelectorAll<HTMLElement>(`[${BOB_ATTR}]`)).map((el) => {
      const kind = el.getAttribute(BOB_ATTR);
      const rect = el.getBoundingClientRect();
      const lift = /translate3d\(0px?, (-?[\d.]+)px/.exec(el.style.transform);
      const centre = this._camera.toWorld(rect.left + rect.width / 2 - box.left, rect.top + rect.height / 2 - box.top);
      const x = centre.x;
      const y = centre.y - (lift ? Number(lift[1]) : 0);
      const tilt = kind === 'cage' || kind === 'water';
      if (tilt) cages.push({ x, y, w: el.offsetWidth, h: el.offsetHeight, cage: kind === 'cage' });
      return { el, tilt, x, y };
    });
    this._scene?.setCages(cages);
  }

  private _reducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
