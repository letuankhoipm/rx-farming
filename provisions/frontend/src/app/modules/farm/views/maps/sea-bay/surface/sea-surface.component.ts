import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import { SeaWeather } from '@aquaculture/index';
import { EffectsQuality } from '@settings/index';
import { SeaFxBudget } from '../weather/sea-fx-quality';
import { SeaWeatherMix } from '../weather/sea-weather-look';
import { CageShape, SeaSurfaceScene } from './sea-surface-scene';

/** Elements of the content that ride the waves: `cage` and `water` tiles rise and tilt, `float` parts (icons, bars) only rise. */
export const BOB_ATTR = 'data-bob';

/** How often the places of the tiles are read again besides on resize and scroll (tiles built, grid changed). */
const REFRESH_MS = 1000;

interface BobTarget {
  el: HTMLElement;
  tilt: boolean;
  /** Centre at rest, in css px of the scene. */
  x: number;
  y: number;
}

/**
 * The sea of the Sea bay (RXF-016 weather): the canvases of `SeaSurfaceScene` behind and in front of the content (the
 * tiles), and the waves that lift and tilt every element of the content marked `data-bob`. The tiles move by a few px
 * only, so they stay easy to read and to tap. The animation runs outside the Angular zone, waits while `paused` (the
 * Underwater View covers the sea), and does not run at all for players who reduce motion: they get a still sea.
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
  /** The weather now, as a data attribute of the scene. */
  @Input() weather: SeaWeather = 'clear';
  @Input() quality: EffectsQuality = 'auto';
  @Input() paused = false;

  @ViewChild('back', { static: true }) private readonly _back!: ElementRef<HTMLCanvasElement>;
  @ViewChild('front', { static: true }) private readonly _front!: ElementRef<HTMLCanvasElement>;
  @ViewChild('sky', { static: true }) private readonly _sky!: ElementRef<HTMLElement>;

  private readonly _budget = new SeaFxBudget();
  private _scene: SeaSurfaceScene | null = null;
  private _frame: number | null = null;
  private _last = 0;
  private _refreshAt = 0;
  private _targets: BobTarget[] = [];
  private _resize: ResizeObserver | null = null;
  private readonly _onScroll = () => (this._refreshAt = 0);

  constructor(
    private readonly _zone: NgZone,
    private readonly _host: ElementRef<HTMLElement>,
  ) {}

  public get scene(): SeaSurfaceScene | null {
    return this._scene;
  }

  public get running(): boolean {
    return this._frame !== null;
  }

  public ngAfterViewInit(): void {
    this._budget.setSetting(this.quality);
    this._scene = new SeaSurfaceScene(this._back.nativeElement, this._front.nativeElement, this.mix);
    this._scene.setQuality(this._budget.quality);
    this._layout();
    this._zone.runOutsideAngular(() => {
      this._host.nativeElement.addEventListener('scroll', this._onScroll, { capture: true, passive: true });
      if (typeof ResizeObserver === 'function') {
        this._resize = new ResizeObserver(() => {
          this._layout();
          if (!this.running) this._still();
        });
        this._resize.observe(this._host.nativeElement);
      }
    });
    this._still();
    this._sync();
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (!this._scene) return;
    if (changes['mix']) this._scene.setMix(this.mix);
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
    this._host.nativeElement.removeEventListener('scroll', this._onScroll, { capture: true });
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
      const bob = scene.field.bob(target.x, scene.waveY(target.y));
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

  private _layout(): void {
    const host = this._host.nativeElement;
    this._scene?.resize({ width: host.clientWidth, height: host.clientHeight, horizon: this._sky.nativeElement.offsetHeight });
    this._refreshAt = 0;
  }

  /** Reads where the tiles are, taking off the lift they have now so their place at rest does not drift. */
  private _readTargets(): void {
    const host = this._host.nativeElement;
    const box = host.getBoundingClientRect();
    const cages: CageShape[] = [];
    this._targets = Array.from(host.querySelectorAll<HTMLElement>(`[${BOB_ATTR}]`)).map((el) => {
      const kind = el.getAttribute(BOB_ATTR);
      const rect = el.getBoundingClientRect();
      const lift = /translate3d\(0, (-?[\d.]+)px/.exec(el.style.transform);
      const x = rect.left + rect.width / 2 - box.left;
      const y = rect.top + rect.height / 2 - box.top - (lift ? Number(lift[1]) : 0);
      const tilt = kind === 'cage' || kind === 'water';
      if (tilt) cages.push({ x, y, w: rect.width, h: rect.height, cage: kind === 'cage' });
      return { el, tilt, x, y };
    });
    this._scene?.setCages(cages);
  }

  private _reducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
