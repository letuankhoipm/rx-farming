import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  NgZone,
  OnDestroy,
  Output,
  ViewChild,
} from '@angular/core';
import { CropRegistry, EventBus, PlotGrid } from '@farming/index';
import { createFarmState, FarmRenderer, FarmViewEvents, RenderConfig } from '@render/index';

/** Hosts the PixiJS farm view. The renderer runs outside the Angular zone; view events re-enter it. */
@Component({
  selector: 'app-farm-canvas',
  templateUrl: './farm-canvas.component.html',
  styleUrls: ['./farm-canvas.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class FarmCanvasComponent implements AfterViewInit, OnDestroy {
  @Input() grid?: PlotGrid;
  @Input() registry?: CropRegistry;
  @Input() bus?: EventBus;
  /** Zoom the view opens with. */
  @Input() defaultZoom = RenderConfig.defaultZoom;
  /** Dev flags; `?gallery` / `?perf` in the URL enable them too. */
  @Input() showGallery = hasQueryFlag('gallery');
  @Input() showPerf = hasQueryFlag('perf');

  @Output() tileHover = new EventEmitter<FarmViewEvents['tileHover']>();
  @Output() tileClick = new EventEmitter<FarmViewEvents['tileClick']>();
  @Output() tileSelect = new EventEmitter<FarmViewEvents['tileSelect']>();

  @ViewChild('host', { static: true }) private readonly _host!: ElementRef<HTMLElement>;

  private _renderer: FarmRenderer | null = null;
  private _destroyed = false;

  constructor(private readonly _zone: NgZone) {}

  /** The live renderer (hover tint, camera); `null` until initialised. */
  public get renderer(): FarmRenderer | null {
    return this._renderer;
  }

  public ngAfterViewInit(): void {
    const { grid, registry, bus } = this;
    if (!grid || !registry || !bus) return;
    const renderer = new FarmRenderer({ bus, config: { defaultZoom: this.defaultZoom, minZoom: Math.min(RenderConfig.minZoom, this.defaultZoom) }, devFlags: { gallery: this.showGallery, perfOverlay: this.showPerf } });
    this._renderer = renderer;
    renderer.on('tileHover', (tile) => this._zone.run(() => this.tileHover.emit(tile)));
    renderer.on('tileClick', (click) => this._zone.run(() => this.tileClick.emit(click)));
    renderer.on('tileSelect', (rect) => this._zone.run(() => this.tileSelect.emit(rect)));
    this._zone
      .runOutsideAngular(() => renderer.init(this._host.nativeElement, createFarmState(grid, registry)))
      .catch((error: unknown) => console.error('[farm-canvas] renderer init failed', error));
  }

  public ngOnDestroy(): void {
    this._destroyed = true;
    this._renderer?.destroy();
    this._renderer = null;
  }

  public get destroyed(): boolean {
    return this._destroyed;
  }
}

function hasQueryFlag(name: string): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has(name);
}
