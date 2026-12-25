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
  signal,
  ViewChild,
} from '@angular/core';
import { CropRegistry, EventBus, PlotGrid, TilePoint } from '@farming/index';
import { HouseService } from '@game-core/structures';
import { createFarmState, FarmRenderer, FarmViewEvents, LandSource, PenSource, RenderConfig } from '@render/index';

/**
 * Hosts the PixiJS farm view. The renderer runs outside the Angular zone; clicks and selections re-enter it.
 * Hover has no output, because it fires while the mouse moves: subscribe with `renderer.on('tileHover')`.
 */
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
  /** Who may use which tile; without it every tile is available and nothing is drawn locked. */
  @Input() land?: LandSource;
  /** The player's house, drawn with its forecourt; without it the map has no building. */
  @Input() house?: HouseService;
  /** The livestock pens (RXF-018), drawn on the grass; their tiles are lots like the house's. */
  @Input() pens?: PenSource;
  /** Zoom the view opens with. */
  @Input() defaultZoom = RenderConfig.defaultZoom;
  /** Dev flags; `?gallery` / `?perf` in the URL enable them too. */
  @Input() showGallery = hasQueryFlag('gallery');
  @Input() showPerf = hasQueryFlag('perf');
  /** Cursor mode: the view shows an open hand, and a closed one while a drag pans it. */
  @Input() grab = false;
  /** Sweep mode: the pointer is this tool, tilted while a drag works. */
  @Input() sweepCursor: 'sickle' | 'shovel' | 'seed' | null = null;
  /** Picture of the fertilizer or pesticide in hand: it becomes the pointer over the field. */
  @Input() supplyCursor: string | null = null;

  /** The pointer of the supply in hand, centred on the picture, with the native pointer as fallback. */
  public get supplyCursorStyle(): string | null {
    return this.supplyCursor ? `url('${this.supplyCursor}') 16 16, pointer` : null;
  }

  @Output() tileClick = new EventEmitter<FarmViewEvents['tileClick']>();
  @Output() tileSelect = new EventEmitter<FarmViewEvents['tileSelect']>();
  /** Tiles the sickle reached; only while the renderer is in sweep mode. */
  @Output() tileSweep = new EventEmitter<FarmViewEvents['tileSweep']>();
  /** The sweep drag ended, by release, cancel or leaving sweep mode. */
  @Output() sweepEnd = new EventEmitter<void>();
  /** The renderer loaded its textures and drew the field. */
  @Output() ready = new EventEmitter<void>();
  /** The renderer could not start. */
  @Output() failed = new EventEmitter<void>();

  @ViewChild('host', { static: true }) private readonly _host!: ElementRef<HTMLElement>;

  /** A drag is panning the view. Changes twice per drag, so a signal is cheap here. */
  public readonly isPanning = signal(false);
  /** A sweep drag is cutting. */
  public readonly isSweeping = signal(false);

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
    const renderer = new FarmRenderer({ bus, house: this.house, pens: this.pens, config: { defaultZoom: this.defaultZoom, minZoom: Math.min(RenderConfig.minZoom, this.defaultZoom) }, devFlags: { gallery: this.showGallery, perfOverlay: this.showPerf } });
    this._renderer = renderer;
    renderer.on('panning', (panning) => this.isPanning.set(panning));
    renderer.on('tileClick', (click) => this._zone.run(() => this.tileClick.emit(click)));
    renderer.on('tileSweep', (sweep) => this._zone.run(() => this.tileSweep.emit(sweep)));
    renderer.on('sweeping', (sweeping) => {
      this.isSweeping.set(sweeping);
      if (!sweeping) this._zone.run(() => this.sweepEnd.emit());
    });
    renderer.on('tileSelect', (rect) => this._zone.run(() => this.tileSelect.emit(rect)));
    this._zone
      .runOutsideAngular(() => renderer.init(this._host.nativeElement, createFarmState(grid, registry, undefined, this.land, this._lotTile(), this.house && this.land ? () => this._openingFocus() : undefined)))
      .then(() => {
        if (!this._destroyed) this._zone.run(() => this.ready.emit());
      })
      .catch((error: unknown) => {
        console.error('[farm-canvas] renderer init failed', error);
        if (!this._destroyed) this._zone.run(() => this.failed.emit());
      });
  }

  public ngOnDestroy(): void {
    this._destroyed = true;
    this.isPanning.set(false);
    this.isSweeping.set(false);
    this._renderer?.destroy();
    this._renderer = null;
  }

  /** Tiles of the house's lot and of the pens: the veil of locked land is not drawn over them. */
  private _lotTile(): ((x: number, y: number) => boolean) | undefined {
    const house = this.house;
    const pens = this.pens;
    if (!house && !pens) return undefined;
    return (x, y) => (house?.isLotTile(x, y) ?? false) || (pens?.isPenTile(x, y) ?? false);
  }

  /** The camera opens on the middle of the house and the blocks that are open, so both are in view. */
  private _openingFocus(): TilePoint {
    const rects = (this.land?.blocks ?? []).filter((b) => b.status === 'unlocked').map((b) => ({ x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height }));
    const house = this.house?.house;
    // The roof stands about two tiles above the footprint.
    if (house) rects.push({ x0: house.origin.x, y0: house.origin.y - 2, x1: house.origin.x + house.footprint.cols, y1: house.origin.y + house.footprint.rows });
    if (rects.length === 0) return this.land!.playableCenter;
    const x0 = Math.min(...rects.map((r) => r.x0));
    const y0 = Math.min(...rects.map((r) => r.y0));
    const x1 = Math.max(...rects.map((r) => r.x1));
    const y1 = Math.max(...rects.map((r) => r.y1));
    return { x: Math.floor((x0 + x1) / 2), y: Math.floor((y0 + y1) / 2) };
  }

  public get destroyed(): boolean {
    return this._destroyed;
  }
}

function hasQueryFlag(name: string): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has(name);
}
