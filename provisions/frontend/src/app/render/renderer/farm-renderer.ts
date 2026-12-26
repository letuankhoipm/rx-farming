import { EventBus, PlantingEventName, PlantingEventOf, Season, SeasonBlend, Weather } from '@farming/index';
import { HouseRenderer } from '@render/structures/house.renderer';
import { HouseService } from '@render/structures/house.service';
import { PaintedSprite } from '@render/structures/house-painter';
import { Application, Container, Culler, Graphics, Matrix, Rectangle, Sprite, Text, Texture, Ticker } from 'pixi.js';
import { AtlasLoader, DEFAULT_MANIFEST_URL } from '../assets/atlas-loader';
import { PlaceholderTextureFactory } from '../assets/placeholder-texture-factory';
import { TextureProvider } from '../core/texture-provider';
import { createRenderConfig, RenderConfigValues } from '../config/render.config';
import { appFontFamily } from '../core/app-font.func';
import { createTextureGallery } from '../dev/texture-gallery';
import { PerfOverlay } from '../dev/perf-overlay';
import { AmbientRenderer } from '../layers/ambient-renderer';
import { CropMarkRenderer } from '../layers/crop-mark-renderer';
import { CropHint, CropRenderer } from '../layers/crop-renderer';
import { DepthLayer } from '../core/depth-layer';
import { EffectsRenderer } from '../layers/effects-renderer';
import { FloodRenderer } from '../layers/flood-renderer';
import { SoilSnowRenderer } from '../layers/soil-snow-renderer';
import { GroundRenderer } from '../layers/ground-renderer';
import { LandRenderer } from '../layers/land-renderer';
import { LightningRenderer } from '../layers/lightning-renderer';
import { PenRenderer } from '../livestock/pen-renderer';
import { PenPreview, PenSource } from '../livestock/pen-view';
import { RenderContext } from '../core/render-context';
import { SeasonLightRenderer } from '../layers/season-light-renderer';
import { SoilHint, SoilRenderer } from '../layers/soil-renderer';
import { WeatherRenderer } from '../layers/weather-renderer';
import { WindRenderer } from '../layers/wind-renderer';
import { isTouchDevice, soilSnowCover } from '../assets/season-look.func';
import { createProjection, Projection } from '../core/projection.func';
import { CameraController, Size } from '../core/camera-controller';
import { FarmViewEvents, ReadonlyFarmState, TileLabel, TileRect } from '../core/farm-state';
import { InputAdapter } from '../core/input-adapter';
import { prefersReducedMotion, TweenManager } from '../core/tween-manager';
import { Wind } from '../core/wind';

export interface FarmRendererOptions {
  bus: EventBus;
  config?: Partial<RenderConfigValues>;
  /** Atlas manifest URL; `null` skips atlas loading. */
  manifestUrl?: string | null;
  /** The player's house; absent means the map has no building. */
  house?: HouseService;
  /** The livestock pens (RXF-018); absent means the map has none. */
  pens?: PenSource;
  /** Dev flags (RXF-003 G3 / G10). */
  devFlags?: { gallery?: boolean; perfOverlay?: boolean };
}

const labelStyle = () =>
  ({ fontFamily: appFontFamily(), fontSize: 16, fontWeight: '400', fill: 0xffffff, stroke: { color: 0x141824, width: 4 } }) as const;

type ViewHandlers = { [K in keyof FarmViewEvents]: Set<(payload: FarmViewEvents[K]) => void> };

const EVENT_NAMES: PlantingEventName[] = [
  'TileTilled',
  'CropPlanted',
  'PlotWatered',
  'CropStageAdvanced',
  'CropWithered',
  'CropHarvested',
  'CropCleared',
  'CropMoved',
  'DayEnded',
];

/**
 * View over the planting domain: reads `ReadonlyFarmState`, listens to the `EventBus`, and emits render-level
 * input events. It never mutates game state and never calls game services.
 */
export class FarmRenderer {
  public readonly config: RenderConfigValues;

  private _state!: ReadonlyFarmState;
  private _app: Application | null = null;
  private _container: HTMLElement | null = null;
  private _destroyed = false;
  private _ready = false;
  private _selectMode = false;
  private _sweepMode = false;
  private _weather: Weather = 'sunny';
  private _rainWaters = false;
  private _season: SeasonBlend = { from: 'spring', to: 'summer', t: 0 };
  private readonly _light = { shadow: 1 };
  /** Seasons whose ground art is painted. */
  private readonly _painted = new Set<Season>(['spring']);
  private _elapsedMs = 0;
  /** When the soil goes under water: a storm floods it only once it has rained hard for a while. */
  private _floodAtMs: number | null = null;
  private _view: Size = { width: 0, height: 0 };

  private readonly _tweens: TweenManager;
  private readonly _wind: Wind;
  private readonly _handlers: ViewHandlers = { tileHover: new Set(), tileClick: new Set(), tileSelecting: new Set(), tileSelect: new Set(), panning: new Set(), lightning: new Set(), tileSweep: new Set(), sweeping: new Set() };
  private readonly _unsubscribers: (() => void)[] = [];
  private readonly _atlas: AtlasLoader;

  private _labels: readonly TileLabel[] = [];
  private _world!: Container;
  private _labelLayer!: Container;
  private _overlay!: Container;
  private _projection!: Projection;
  private _gallery: Container | null = null;
  private _hover: Sprite | null = null;
  private _selection: Graphics | null = null;
  private _textures!: TextureProvider<Texture>;
  private _factory!: PlaceholderTextureFactory;
  private _ground!: GroundRenderer;
  private _land!: LandRenderer;
  private _house: HouseRenderer | null = null;
  private _housePreview: Graphics | null = null;
  private _pens: PenRenderer | null = null;
  private _night = false;
  /** Static grass and decor: the only layers big enough to cull, re-culled whenever the camera moves. */
  private _cullLayers: Container[] = [];
  private _cullDirty = true;
  private _landPlane!: Container;
  private _gridVisible = false;
  private _perfVisible = false;
  private _soil!: SoilRenderer;
  private _soilSnow!: SoilSnowRenderer;
  private _flood!: FloodRenderer;
  private _crops!: CropRenderer;
  private _marks!: CropMarkRenderer;
  private _effects!: EffectsRenderer;
  private _sky!: WeatherRenderer;
  private _windSky!: WindRenderer;
  private _lightning!: LightningRenderer;
  private _ambient!: AmbientRenderer;
  private _seasonLight!: SeasonLightRenderer;
  private _camera!: CameraController;
  private _input!: InputAdapter;
  private _perf: PerfOverlay | null = null;
  private _dprQuery: MediaQueryList | null = null;
  private _paused = false;
  private _targetWidth: number | null = null;

  private readonly _tick = (ticker: Ticker) => {
    // Before the pause check: a paused view still pans and resizes.
    if (this._cullDirty) this._cull();
    // Paused: nothing moves (weather, wind, tweens), but Pixi still draws the last frame, so a resize does not leave it blank.
    if (this._paused) return;
    this._elapsedMs += ticker.deltaMS;
    this._tweens.update(ticker.deltaMS);
    if (this._floodAtMs !== null && this._elapsedMs >= this._floodAtMs) {
      this._floodAtMs = null;
      this._flood.setFlooded(true);
    }
    this._flood.update(this._elapsedMs);
    this._wind.update(ticker.deltaMS);
    const { gust } = this._wind;
    this._crops.updateIdle(this._wind.timeMs, gust);
    this._marks.update(this._elapsedMs);
    this._house?.update(this._elapsedMs);
    this._pens?.update(this._elapsedMs);
    this._ambient.update(ticker.deltaMS, this._view);
    this._seasonLight.update(ticker.deltaMS, this._view);
    this._sky.update(ticker.deltaMS, this._view);
    this._windSky.update(ticker.deltaMS, this._view, gust);
    this._lightning.update(ticker.deltaMS, this._view);
  };
  private readonly _onVisibility = () => {
    if (document.visibilityState === 'visible') this.syncAll();
  };
  private readonly _onDprChange = () => this._applyResolution();

  constructor(private readonly _options: FarmRendererOptions) {
    this.config = createRenderConfig(_options.config);
    this._tweens = new TweenManager(this.config.animationsEnabled && !prefersReducedMotion());
    this._wind = new Wind(this.config);
    this._atlas = new AtlasLoader(this.config.pixelArt);
  }

  public readonly camera = {
    focusTile: (x: number, y: number) => this._camera.focusTile(x, y),
    setZoom: (zoom: number) => this._camera.setZoom(zoom),
    /** Moves the content by this many screen pixels, within the camera limits. */
    panBy: (dx: number, dy: number) => this._camera.panBy(dx, dy),
    reset: () => this._camera.reset(),
  };

  public async init(container: HTMLElement, state: ReadonlyFarmState): Promise<void> {
    this._state = state;
    this._container = container;
    const app = new Application();
    await app.init({
      resizeTo: container,
      resolution: this._resolution(),
      autoDensity: true,
      antialias: !this.config.pixelArt,
      roundPixels: this.config.pixelArt,
      backgroundAlpha: 0,
    });
    if (this._destroyed) {
      app.destroy({ removeView: true }, { children: true });
      return;
    }
    this._app = app;
    container.appendChild(app.canvas);
    this._view = { width: app.screen.width, height: app.screen.height };

    const factory = (this._factory = new PlaceholderTextureFactory(app.renderer, this.config));
    this._textures = new TextureProvider<Texture>(() => factory.createFallback());
    factory.createAll(state.getCropDefinitions()).forEach((texture, key) => this._textures.registerPlaceholder(key, texture));
    const manifestUrl = this._options.manifestUrl === undefined ? DEFAULT_MANIFEST_URL : this._options.manifestUrl;
    if (manifestUrl !== null) await this._atlas.load(manifestUrl, (key, texture) => this._textures.registerAtlas(key, texture));
    if (this._destroyed) return;

    this._projection = this._createProjection();
    const self = this;
    const ctx: RenderContext = {
      config: this.config,
      textures: this._textures,
      tweens: this._tweens,
      light: this._light,
      get state() {
        return self._state;
      },
      get projection() {
        return self._projection;
      },
    };
    this._buildScene(app, ctx);
    this._wire(app);
    this._ready = true;

    this._crops.setSeason(state.getSeason?.() ?? this._season.from);
    this.syncAll();
    this._camera.reset();
    if (this._options.devFlags?.gallery) this.showGallery(true);
    if (this._options.devFlags?.perfOverlay) this._perfVisible = true;
    this._applyPerf();
  }

  /** Full re-sync from state (load / visibility change). Final visuals are correct even if tweens were skipped. */
  public syncAll(): void {
    if (!this._app) return;
    this._tweens.completeAll();
    for (let y = 0; y < this._state.height; y++) {
      for (let x = 0; x < this._state.width; x++) this._ground.reconcile(x, y);
    }
    this._soil.syncAll();
    this._soilSnow.syncAll();
    this._flood.syncAll();
    this._crops.syncAll();
    this._marks.syncAll();
  }

  /** Swaps in a state with a different grid size; old display objects are destroyed and layers rebuilt. */
  public setState(state: ReadonlyFarmState): void {
    this._state = state;
    if (!this._app) return;
    this._tweens.completeAll();
    this._projection = this._createProjection();
    this._applyPlaneMatrix();
    this._crops.clear();
    this._marks.clear();
    this._soil.clear();
    this._soilSnow.clear();
    this._flood.clear();
    this._effects.clear();
    this._ground.build();
    this._land.build();
    this._house?.build();
    this._pens?.rebuild();
    this._cullDirty = true;
    this._buildLabels();
    this.syncAll();
    this._camera.reset();
  }

  /** A click on land that cannot be used: a small shake or flash instead of an action. */
  public nudgeTile(x: number, y: number): void {
    this._land?.nudge(x, y);
  }

  /** Dev tools: lines around every tile. May be set before `init` finishes. */
  public setGridVisible(visible: boolean): void {
    this._gridVisible = visible;
    this._land?.setGridVisible(visible);
  }

  /** Dev tools: FPS and display-object count in the corner. May be set before `init` finishes. */
  public setPerfVisible(visible: boolean): void {
    this._perfVisible = visible;
    if (this._ready) this._applyPerf();
  }

  public setHoverTile(x: number, y: number, tint?: number): void {
    if (!this._hover) return;
    this._hover.position.set(x * this.config.tileSize, y * this.config.tileSize);
    this._hover.tint = tint ?? this.config.hoverColor;
    this._hover.visible = true;
  }

  public clearHover(): void {
    if (this._hover) this._hover.visible = false;
  }

  /** Windows of the house glow at night. May be set before `init` finishes. */
  public setNight(night: boolean): void {
    this._night = night;
    this._house?.setNight(night);
  }

  /** Where the actors stand (tiles): the roof of the house fades while one is hidden by it. */
  public setHouseActors(tiles: readonly { x: number; y: number }[]): void {
    this._house?.setActors(tiles);
  }

  /** Dev: the footprint of the house at `origin`, green when it may stand there and red when not; `null` clears it. */
  public setHousePreview(origin: { x: number; y: number } | null, valid = true): void {
    const g = this._housePreview;
    const house = this._options.house?.house;
    if (!g || !house) return;
    g.clear();
    g.visible = origin !== null;
    if (!origin) return;
    const size = this.config.tileSize;
    const color = valid ? 0x4cd964 : 0xd4262c;
    g.rect(origin.x * size, origin.y * size, house.footprint.cols * size, house.footprint.rows * size).fill({ color, alpha: 0.38 }).stroke({ width: 4, color, alpha: 0.95 });
  }

  /** The footprint of a pen being placed, green where it may stand and red where not; `null` clears it. */
  public setPenPreview(preview: PenPreview | null): void {
    this._pens?.setPreview(preview);
  }

  /** While on, a left-button drag selects tiles (`tileSelect`) instead of panning the camera. May be set before `init` finishes. */
  public setSelectMode(enabled: boolean): void {
    this._selectMode = enabled;
    this._input?.setSelectMode(enabled);
  }

  /** While on, holding the left button and dragging cuts every tile the sickle passes over (`tileSweep`) instead of panning. May be set before `init` finishes. */
  public setSweepMode(enabled: boolean): void {
    this._sweepMode = enabled;
    this._input?.setSweepMode(enabled);
  }

  /** Shows the weather: what falls from the sky, wind, lightning and flooded soil. While `rainWaters`, the rain stands in for the drops of a watering round. May be set before `init` finishes. */
  public setWeather(weather: Weather, rainWaters = false): void {
    this._weather = weather;
    this._rainWaters = rainWaters;
    this._wind.setWeather(weather);
    if (this._ready) this._applyWeather();
  }

  /**
   * Shows the season: ground, trees, light, what drifts through the air and how its weather looks. A change fades in over
   * `season.fadeMs`; `t` mixes in the next season during a transition. May be set before `init` finishes.
   */
  public setSeason(season: SeasonBlend): void {
    this._season = season;
    if (!this._ready) return;
    this._applySeason();
    this._crops.setSeason(season.from);
  }

  /** Writes names on the ground, each ending at its tile. May be set before `init` finishes. */
  public setLabels(labels: readonly TileLabel[]): void {
    this._labels = labels;
    if (this._ready) this._buildLabels();
  }

  /** Highlights a rectangle of tiles (the drag in progress); `null` clears it. */
  public setSelection(rect: TileRect | null): void {
    const g = this._selection;
    if (!g) return;
    g.clear();
    g.visible = rect !== null;
    if (!rect) return;
    const size = this.config.tileSize;
    g.rect(rect.x0 * size, rect.y0 * size, (rect.x1 - rect.x0 + 1) * size, (rect.y1 - rect.y0 + 1) * size).fill({
      color: this.config.hoverColor,
      alpha: this.config.hoverAlpha * 1.6,
    });
  }

  public showGallery(visible: boolean): void {
    if (!this._app) return;
    this._gallery?.destroy({ children: true });
    this._gallery = null;
    this._world.visible = !visible;
    if (visible) {
      this._gallery = createTextureGallery(this._textures, this._view.width, this.config.tileSize);
      this._app.stage.addChild(this._gallery);
    }
  }

  public on<K extends keyof FarmViewEvents>(name: K, handler: (payload: FarmViewEvents[K]) => void): () => void {
    this._handlers[name].add(handler);
    return () => {
      this._handlers[name].delete(handler);
    };
  }

  public setAnimationsEnabled(enabled: boolean): void {
    this._tweens.enabled = enabled;
  }

  /** Freezes (or resumes) everything that animates; the last frame stays on screen. */
  public setPaused(paused: boolean): void {
    this._paused = paused;
  }

  /** Draws about `width` pixels across (a lower one is cheaper and softer); `null` is the full resolution of the screen. */
  public setTargetWidth(width: number | null): void {
    this._targetWidth = width !== null && Number.isFinite(width) && width > 0 ? width : null;
    this._applyResolution();
  }

  /** Releases textures, tickers, listeners and the Pixi application. Safe to call before `init` finishes. */
  public destroy(): void {
    if (this._destroyed) return;
    this._destroyed = true;
    const app = this._app;
    if (!app) return;
    if (!this._ready) {
      // init is still awaiting assets: nothing is built beyond the application itself.
      app.destroy({ removeView: true }, { children: true });
      this._app = null;
      return;
    }
    this._unsubscribers.splice(0).forEach((off) => off());
    document.removeEventListener('visibilitychange', this._onVisibility);
    this._dprQuery?.removeEventListener('change', this._onDprChange);
    this._input.detach();
    app.ticker.remove(this._tick);
    this._perf?.destroy();
    this._gallery?.destroy({ children: true });
    this._tweens.destroy();
    this._crops.destroy();
    this._marks.destroy();
    this._ambient.destroy();
    this._seasonLight.destroy();
    this._soil.destroy();
    this._soilSnow.destroy();
    this._flood.destroy();
    this._effects.destroy();
    this._land.destroy();
    this._house?.destroy();
    this._pens?.destroy();
    this._pens = null;
    this._sky.destroy();
    this._windSky.destroy();
    this._lightning.destroy();
    this._ground.clear();
    this._hover?.destroy();
    this._textures.destroy((texture) => texture.destroy(true));
    void this._atlas.unload();
    this._handlers.tileHover.clear();
    this._handlers.tileClick.clear();
    this._handlers.tileSelecting.clear();
    this._handlers.tileSelect.clear();
    this._handlers.panning.clear();
    this._handlers.lightning.clear();
    this._handlers.tileSweep.clear();
    this._handlers.sweeping.clear();
    app.destroy({ removeView: true }, { children: true });
    this._app = null;
  }

  private _buildScene(app: Application, ctx: RenderContext): void {
    const layer = () => new Container();
    this._world = layer();
    const ground = layer();
    const groundDecor = layer();
    this._cullLayers = [ground, groundDecor];
    // Locked land: flat veils and frames over the grass (skewed like the overlay), locks standing up above the marks.
    const landPlane = (this._landPlane = layer());
    landPlane.eventMode = 'none';
    const landIcons = layer();
    const soil = layer();
    const soilSnow = layer();
    const flood = layer();
    // Upright things share one layer so they sort together: crops, trees, the house and its walls (and actors later).
    const crop = new DepthLayer();
    const marks = layer();
    // Signs of the pens: above the upright things, so a tree or the house never hides the count.
    const penSigns = layer();
    penSigns.eventMode = 'none';
    const labels = (this._labelLayer = layer());
    labels.eventMode = 'none';
    const effects = layer();
    const overlay = (this._overlay = layer());
    overlay.eventMode = 'none';
    this._world.addChild(ground, groundDecor, landPlane, soil, soilSnow, flood, crop, marks, penSigns, landIcons, labels, effects, overlay);
    const sky = layer();
    sky.eventMode = 'none';
    const windSky = layer();
    const lightning = layer();
    const light = layer();
    const ambient = layer();
    [windSky, lightning, light, ambient].forEach((over) => (over.eventMode = 'none'));
    app.stage.addChild(this._world, light, ambient, sky, windSky, lightning);
    // Only the hover / selection overlay is skewed by the projection: ground art is already drawn for the view mode.
    this._applyPlaneMatrix();

    this._hover = new Sprite(this._textures.get('ui_hover_tile'));
    this._hover.alpha = this.config.hoverAlpha;
    this._hover.visible = false;
    this._hover.eventMode = 'none';
    overlay.addChild(this._hover);
    this._selection = new Graphics();
    this._selection.visible = false;
    this._selection.eventMode = 'none';
    overlay.addChild(this._selection);
    this._housePreview = new Graphics();
    this._housePreview.visible = false;
    this._housePreview.eventMode = 'none';
    overlay.addChild(this._housePreview);

    const touch = isTouchDevice();
    const { particles, haze } = this.config.season.touch;
    const share = touch ? particles : 1;
    const houseService = this._options.house;
    // The forecourt of the house is paved with the same stone as the paths between blocks.
    const paved = houseService ? (x: number, y: number) => houseService.config.decor.pavedForecourt && houseService.isForecourt(x, y) : undefined;
    this._ground = new GroundRenderer(ground, groundDecor, ctx, paved);
    this._land = new LandRenderer(landPlane, landIcons, ctx);
    if (houseService) {
      this._house = new HouseRenderer({
        ctx,
        service: houseService,
        layer: crop,
        plane: landPlane,
        bake: (sprite) => this._bakePainted(app, sprite),
        register: (key, texture) => this._textures.registerPlaceholder(key, texture),
        appFont: appFontFamily,
      });
      this._house.setNight(this._night);
      this._unsubscribers.push(houseService.on('houseMoved', () => this._onHouseMoved()));
    }
    const penSource = this._options.pens;
    if (penSource) {
      this._pens = new PenRenderer({
        ctx,
        source: penSource,
        layer: crop,
        plane: landPlane,
        signs: penSigns,
        overlay,
        bake: (sprite) => this._bakePainted(app, sprite),
        register: (key, texture) => this._textures.registerPlaceholder(key, texture),
        appFont: appFontFamily,
      });
      this._unsubscribers.push(penSource.onChange(() => this._onPensChanged()));
    }
    this._soil = new SoilRenderer(soil, ctx);
    this._soilSnow = new SoilSnowRenderer(soilSnow, ctx);
    this._flood = new FloodRenderer(flood, ctx);
    this._crops = new CropRenderer(crop, ctx);
    this._marks = new CropMarkRenderer(marks, ctx);
    this._effects = new EffectsRenderer(effects, ctx);
    this._ambient = new AmbientRenderer(ambient, ctx, share);
    this._seasonLight = new SeasonLightRenderer(this._world, light, ctx, (shadow) => this._applyShadow(shadow), !touch || haze);
    this._sky = new WeatherRenderer(sky, ctx, share);
    this._windSky = new WindRenderer(windSky, ctx);
    this._lightning = new LightningRenderer(lightning, ctx, (strike) => this._emitView('lightning', strike));
    this._applySeason();
    this._ground.build();
    this._land.build();
    this._land.setGridVisible(this._gridVisible);
    this._house?.build();
    this._house?.setSeason(this._season.from);
    this._pens?.sync();
    this._applyWeather(true);
    this._buildLabels();

    this._camera = new CameraController(
      this._world,
      this.config,
      () => this._projection,
      () => this._view,
      () => this._state.getFocusTile?.() ?? null,
      () => (this._cullDirty = true),
    );
    this._input = new InputAdapter(
      app.stage,
      app.canvas,
      this._camera,
      this.config,
      () => this._state,
      () => this._projection,
      (name, payload) => {
        if (name === 'tileSelecting') this.setSelection(payload as FarmViewEvents['tileSelecting']);
        this._emitView(name, payload);
      },
    );
    this._input.setSelectMode(this._selectMode);
    this._input.setSweepMode(this._sweepMode);
    this._input.attach(app.screen);
  }

  private _applySeason(): void {
    const { from, to, t } = this._season;
    this._paintSeason(from);
    if (t > 0) this._paintSeason(to);
    this._ground.setSeason(this._season);
    this._house?.setSeason(from);
    // A season change lays a second lawn over the first, whose sprites are not culled yet.
    this._cullDirty = true;
    this._soil.setSeason(from);
    this._ambient.setSeason(this._season);
    this._seasonLight.setSeason(this._season);
    this._sky.setSeason(from);
    this._wind.setBreeze(this.config.season.looks[from].breeze);
    this._applySoilSnow();
  }

  /** Snow on the beds, of the season that has the larger share of the day; it settles and melts slowly once the farm is open. */
  private _applySoilSnow(): void {
    const { from, to, t } = this._season;
    const season = t >= 0.5 ? to : from;
    this._soilSnow.setCover(season, soilSnowCover(this.config.season.looks[season], this._weather), !this._ready);
  }

  /** Ground art is painted when its season first comes up, not all at the start. */
  private _paintSeason(season: Season): void {
    if (this._painted.has(season)) return;
    this._painted.add(season);
    this._factory.createSeason(season).forEach((texture, key) => this._textures.registerPlaceholder(key, texture));
  }

  private _applyShadow(shadow: number): void {
    this._light.shadow = shadow;
    this._crops.refreshTreeShadows();
  }

  /** A storm that is already raging when the farm opens has flooded it; one that starts now floods it later. */
  private _applyWeather(raging = false): void {
    this._ambient.setWeather(this._weather);
    this._seasonLight.setWeather(this._weather);
    this._sky.setWeather(this._weather);
    this._lightning.setWeather(this._weather);
    this._applySoilSnow();
    if (!this.config.weather.floods.includes(this._weather)) {
      this._floodAtMs = null;
      this._flood.setFlooded(false);
    } else if (raging || !this._tweens.enabled) {
      this._flood.setFlooded(true);
    } else {
      this._floodAtMs ??= this._elapsedMs + this.config.weather.floodDelayMs;
    }
  }

  private _buildLabels(): void {
    this._labelLayer.removeChildren().forEach((label) => label.destroy());
    for (const { x, y, text } of this._labels) {
      const label = new Text({ text, style: labelStyle(), anchor: { x: 1, y: 0.5 } });
      const point = this._projection.standPoint(x, y);
      label.position.set(point.x + this.config.tileSize / 2, point.y);
      this._labelLayer.addChild(label);
    }
  }

  private _wire(app: Application): void {
    app.ticker.add(this._tick);
    app.renderer.on('resize', (width, height) => {
      const previous = this._view;
      this._view = { width, height };
      this._camera.onResize(previous, this._view);
      this._cullDirty = true;
    });

    this._bind('TileTilled', (e) => this._reconcile(e.x, e.y, { soil: 'till' }));
    this._bind('CropPlanted', (e) => this._reconcile(e.x, e.y, { crop: 'plant' }));
    this._bind('PlotWatered', (e) => {
      this._reconcile(e.x, e.y, { soil: 'water' });
      if (!this._rainWaters) this._effects.waterDrops(e.x, e.y);
    });
    this._bind('CropStageAdvanced', (e) => this._reconcile(e.x, e.y, { crop: 'stage' }));
    this._bind('CropWithered', (e) => this._reconcile(e.x, e.y, { crop: 'wither' }));
    this._bind('CropHarvested', (e) => {
      this._reconcile(e.x, e.y, { crop: 'harvest' });
      this._effects.sparkles(e.x, e.y);
    });
    this._bind('CropCleared', (e) => this._reconcile(e.x, e.y, { crop: 'clear' }));
    // A moved ornamental leaves at once and pops up on its new tile; each tile gets its own ground back.
    this._bind('CropMoved', (e) => {
      this._reconcile(e.fromX, e.fromY, {});
      this._reconcile(e.x, e.y, { crop: 'plant' });
    });
    // A block that opens becomes a field of soil, one that closes goes back to grass: the land and every plot are redrawn.
    this._bind('PlotBlockUnlocked', () => this._onLandChanged());
    this._bind('PlotBlockLocked', () => this._onLandChanged());
    for (const name of ['PestsAppeared', 'PestsRemoved', 'CropCovered', 'CropUncovered'] as const) this._bind(name, (e) => this._marks.reconcile(e.x, e.y));
    this._bind('DayEnded', (e) => {
      this._soil.fadeOutWet();
      this._crops.setSeason(e.season);
    });

    document.addEventListener('visibilitychange', this._onVisibility);
    this._watchDpr();
  }

  private _bind<K extends PlantingEventName>(name: K, handler: (event: PlantingEventOf<K>) => void): void {
    this._unsubscribers.push(this._options.bus.on(name, handler));
  }

  /** Reads the tile from state and brings every layer in line, then plays the event's animation. */
  private _reconcile(x: number, y: number, hints: { soil?: SoilHint; crop?: CropHint }): void {
    this._soil.reconcileWithNeighbours(x, y, hints.soil);
    this._soilSnow.reconcileWithNeighbours(x, y);
    this._flood.reconcile(x, y);
    this._ground.reconcile(x, y);
    this._crops.reconcile(x, y, hints.crop);
    this._marks.reconcile(x, y);
  }

  private _emitView<K extends keyof FarmViewEvents>(name: K, payload: FarmViewEvents[K]): void {
    this._handlers[name].forEach((handler) => handler(payload));
  }

  private _createProjection(): Projection {
    const { viewMode, tileSize, isoSquash } = this.config;
    return createProjection(viewMode, this._state.width, this._state.height, tileSize, isoSquash);
  }

  private _applyPlaneMatrix(): void {
    const [a, b, c, d, tx, ty] = this._projection.matrix;
    this._overlay.setFromMatrix(new Matrix(a, b, c, d, tx, ty));
    this._landPlane.setFromMatrix(new Matrix(a, b, c, d, tx, ty));
  }

  /** The house stands somewhere else: its sprites, its paved forecourt and the veil of locked land around it are redrawn. */
  private _onHouseMoved(): void {
    this._ground.build();
    this._house?.build();
    this._land.build();
    this._cullDirty = true;
  }

  /** Pens were built, moved, removed or changed: they are reconciled, and the veil of locked land follows their tiles. */
  private _onPensChanged(): void {
    if (!this._pens) return;
    const before = this._pens.footprintKey;
    this._pens.sync();
    if (this._pens.footprintKey !== before) {
      this._land.build();
      this._cullDirty = true;
    }
  }

  /** A painted grid (`PixelCanvas`) as a nearest-neighbour texture, one texel per pixel. */
  private _bakePainted(app: Application, sprite: PaintedSprite): Texture {
    const g = new Graphics();
    sprite.canvas.paint(g, 1);
    const { width, height } = sprite.canvas;
    const texture = app.renderer.generateTexture({ target: g, frame: new Rectangle(0, 0, width, height), resolution: 1 });
    texture.source.scaleMode = 'nearest';
    g.destroy();
    return texture;
  }

  private _onLandChanged(): void {
    this._land.build();
    this.syncAll();
  }

  /**
   * Hides the grass and decor sprites outside the view, so a large world costs only what is on screen. Transforms are
   * updated first: the camera has just moved.
   */
  private _cull(): void {
    const app = this._app;
    if (!app) return;
    this._cullDirty = false;
    for (const layer of this._cullLayers) Culler.shared.cull(layer, app.renderer.screen, false);
    this._house?.cull(app.renderer.screen);
    this._pens?.cull(app.renderer.screen);
  }

  private _applyPerf(): void {
    const app = this._app;
    if (!app) return;
    if (this._perfVisible && !this._perf) this._perf = new PerfOverlay(app.stage, this._world, app.ticker);
    if (!this._perfVisible && this._perf) {
      this._perf.destroy();
      this._perf = null;
    }
  }

  private _resolution(): number {
    const device = Math.min(window.devicePixelRatio || 1, this.config.maxResolution);
    const width = this._container?.clientWidth ?? 0;
    if (this._targetWidth === null || width <= 0) return device;
    // Never below half a pixel per CSS pixel: lower looks broken, not cheaper.
    return Math.min(device, Math.max(0.5, this._targetWidth / width));
  }

  private _watchDpr(): void {
    this._dprQuery?.removeEventListener('change', this._onDprChange);
    this._dprQuery = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    this._dprQuery.addEventListener('change', this._onDprChange, { once: true });
  }

  private _applyResolution(): void {
    const app = this._app;
    if (!app || !this._container) return;
    app.renderer.resolution = this._resolution();
    app.renderer.resize(this._container.clientWidth, this._container.clientHeight, this._resolution());
    this._watchDpr();
  }
}
