import { ChangeDetectionStrategy, Component, computed, effect, HostListener, inject, InjectionToken, OnDestroy, OnInit, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { AquaStoreView, LocalText, SeaResult } from '@aquaculture/index';
import { isEditableTarget } from '@core/input/pan-controller.func';
import { I18nService, SettingsStore, TranslationKey } from '@settings/index';
import { AquacultureStore, FarmUiStore, GAME_MODE, GameSessionService, SeaCareTool, SeaFarmStore, SeaUiStore } from '@state/index';
import { formatCoins, localText } from '../aqua-shared/aqua-format';
import { gameUrl, WORLD_MAP_PATH } from '../world-routes';
import { SEA_DEV_KEY } from './sea-dev-panel/sea-dev-panel.component';
import { seaErrorText, seaEventText, speciesName } from './sea-format';
import { StockChoice } from './sea-stock-dialog/sea-stock-dialog.component';
import { SeaToolButtonId } from './sea-toolbar/sea-toolbar.component';
import { SeaWorld, seaWorld } from './camera/sea-world';
import { effectsQuality } from './weather/sea-fx-quality';
import { SeaWeatherMix } from './weather/sea-weather-look';

const NOTICE_MS = 2600;

/** The clock of the animation frames, which the weather fade is timed on. */
export const SEA_FRAME_CLOCK = new InjectionToken<() => number>('SEA_FRAME_CLOCK', { providedIn: 'root', factory: () => () => performance.now() });

/**
 * `/game/<mode>/sea-bay` (RXF-016): a grid of sea tiles farmed like the land. With no tool in hand a tile opens its
 * Underwater View; with a tool it takes the tool (stock, feed, harvest, care). The farm is `SeaFarmStore`, what the
 * screen holds `SeaUiStore`. Like the other water regions, it ends the loading screen, sends the player back to the map
 * while the region is locked, and tells how each action went in a short notice. The bay has weather of its own (clear,
 * light rain, storm), shown on the HUD and in the sea surface and the Underwater View, which cross-fade between them.
 * The sea fills the screen and its camera pans and zooms as the farm's does; the HUD stays put.
 */
@Component({
  selector: 'app-sea-bay',
  templateUrl: './sea-bay.component.html',
  styleUrls: ['./sea-bay.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [SeaUiStore],
  standalone: false,
})
export class SeaBayComponent implements OnInit, OnDestroy {
  public readonly regionId = 'sea-bay';

  public readonly world = inject(AquacultureStore);
  public readonly sea = inject(SeaFarmStore);
  public readonly ui = inject(SeaUiStore);
  public readonly i18n = inject(I18nService);
  private readonly _farmUi = inject(FarmUiStore);
  private readonly _session = inject(GameSessionService);
  private readonly _router = inject(Router);
  private readonly _mode = inject(GAME_MODE);
  private readonly _settings = inject(SettingsStore);
  private readonly _frameClock = inject(SEA_FRAME_CLOCK);
  private _seenSea = this.sea.events().id;
  private _seenWeather = this.sea.weather().now;

  /**
   * The weather as the scenes draw it, shared by the sea surface and the Underwater View so both always show the same
   * sky and the same fade. It opens on the weather of the save, with no fade.
   */
  public readonly weatherMix = new SeaWeatherMix(this.sea.weather().now);
  /** The sea the camera moves over: the cage grid in open sea, with the beach on its upper-left side. */
  public readonly seaWorld: SeaWorld = seaWorld(this.sea.config.grid.cols, this.sea.config.grid.rows);
  /** The effects quality of the settings (`auto`, `high` or `low`). */
  public readonly effectsQuality = computed(() => effectsQuality(this._settings.values().effectsQuality));

  private readonly _notice = signal<string | null>(null);
  private _noticeTimer: ReturnType<typeof setTimeout> | null = null;
  public readonly notice = this._notice.asReadonly();
  public readonly region = computed(() => this.world.region(this.regionId)());

  /** The tile waiting for the player to confirm it is built. */
  private readonly _pendingBuild = signal<number | null>(null);
  public readonly pendingBuild = this._pendingBuild.asReadonly();

  public readonly selectedTile = computed(() => {
    const index = this.ui.selected();
    return index === null ? null : (this.sea.tiles()[index] ?? null);
  });
  public readonly underwaterTile = computed(() => {
    const index = this.ui.underwater();
    return index === null ? null : (this.sea.tiles()[index] ?? null);
  });
  public readonly shortcutsEnabled = computed(() => this._farmUi.view().shortcutsEnabled && !this.ui.covered() && this._pendingBuild() === null);
  private readonly _storeView = signal<AquaStoreView>('juveniles');
  /** The tab the Aqua Store opens on. */
  public readonly storeView = this._storeView.asReadonly();
  public readonly hint = computed(() => this._hint());
  /** The dev panel can be opened: the demo farm only (a development build). */
  public readonly devTools = this._mode.devTools;
  public readonly devKey = SEA_DEV_KEY.label;

  constructor() {
    effect(() => {
      const batch = this.sea.events();
      if (batch.id === this._seenSea) return;
      this._seenSea = batch.id;
      const texts = batch.events.map((event) => seaEventText(event, this.sea.factory, this.i18n)).filter((text): text is string => !!text);
      if (texts.length > 0) untracked(() => this._flash(texts[texts.length - 1]));
    });
    // A change of weather fades in on the scenes and is told in a notice, as the farm tells of its storms.
    effect(() => {
      const weather = this.sea.weather().now;
      untracked(() => {
        this.weatherMix.set(weather, this._frameClock());
        if (weather === this._seenWeather) return;
        this._seenWeather = weather;
        this._flash(this.i18n.t(`seaWx.now.${weather}`));
      });
    });
    // A dialog over the sea takes Esc and the game keys, as the farm's dialogs do.
    effect(() => {
      const covered = this.ui.covered() || this._pendingBuild() !== null;
      untracked(() => {
        if (covered && this._farmUi.view().dialog === null) this._farmUi.openDialog('region');
        else if (!covered && this._farmUi.view().dialog === 'region') this._farmUi.closeDialog();
      });
    });
  }

  public ngOnInit(): void {
    // Opened straight from its address, the screen ends the loading screen, as the garden does.
    this._session.markLoaded();
    if (!this.world.isOpen(this.regionId)) this.back();
  }

  public ngOnDestroy(): void {
    if (this._noticeTimer !== null) clearTimeout(this._noticeTimer);
    if (this._farmUi.view().dialog === 'region') this._farmUi.closeDialog();
  }

  /** The backquote key shows or hides the dev panel, as on the demo farm; not while a dialog is open or a field is typed in. */
  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    if (!this.devTools || event.code !== SEA_DEV_KEY.code || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!this.shortcutsEnabled() || isEditableTarget(event.target)) return;
    event.preventDefault();
    this.ui.toggleDev();
  }

  /** A short notice, for what the dev panel did. */
  public showNotice(text: string): void {
    this._flash(text);
  }

  public name(text: LocalText): string {
    return localText(text, this.i18n);
  }

  public back(): void {
    void this._router.navigateByUrl(gameUrl(this._mode.id, WORLD_MAP_PATH));
  }

  // ------------------------------------------------------------ toolbar

  public onTool(id: SeaToolButtonId): void {
    switch (id) {
      case 'stock':
        if (this.ui.tool() === 'stock') this.ui.setTool(null);
        else this.ui.openDialog('stock');
        return;
      case 'feed':
      case 'harvest':
      case 'care':
        this.ui.toggleTool(id);
        return;
      case 'store':
        this._storeView.set('juveniles');
        if (this.ui.dialog() === id) this.ui.closeDialog();
        else this.ui.openDialog(id);
        return;
      case 'tank':
      case 'inventory':
        if (this.ui.dialog() === id) this.ui.closeDialog();
        else this.ui.openDialog(id);
        return;
      case 'cursor':
        this.ui.setTool(null);
        this.ui.closeDialog();
        return;
    }
  }

  public onCare(care: SeaCareTool): void {
    this.ui.setCare(care);
  }

  // ------------------------------------------------------------ tiles

  /** A tile picked on the grid: build it, look underwater, or apply the tool in hand. */
  public onPick(index: number): void {
    const tile = this.sea.tiles()[index];
    if (!tile) return;
    this.ui.select(index);
    if (!tile.built) {
      this._pendingBuild.set(index);
      return;
    }
    const tool = this.ui.tool();
    if (tool === null) {
      this.ui.openUnderwater(index);
      return;
    }
    if (tool === 'stock') this._stock(index);
    else if (tool === 'feed') this.feed(index);
    else if (tool === 'harvest') this.harvest(index);
    else this._care(index, this.ui.careTool());
  }

  public confirmBuild(): void {
    const index = this._pendingBuild();
    this._pendingBuild.set(null);
    if (index !== null) this._report(this.sea.build(index), 'seaOk.built');
  }

  public cancelBuild(): void {
    this._pendingBuild.set(null);
  }

  public feed(index: number): void {
    this._report(this.sea.feed(index), 'seaOk.fed');
  }

  public clean(index: number): void {
    this._report(this.sea.clean(index), 'seaOk.cleaned');
  }

  public treat(index: number): void {
    this._report(this.sea.treat(index), 'seaOk.treated');
  }

  public harvest(index: number): void {
    const result = this.sea.harvest(index);
    if (!result.ok) {
      this._flash(seaErrorText(result.error, this.i18n));
      return;
    }
    const lot = result.state.tank.lots[result.state.tank.lots.length - 1];
    this._flash(this.i18n.t('seaOk.harvested', { n: lot?.count ?? 0, name: lot ? speciesName(this.sea.factory, lot.speciesId, this.i18n) : '' }));
  }

  // ------------------------------------------------------------ dialogs

  public buyJuveniles(speciesId: string): void {
    const pack = this.sea.factory.species(speciesId)?.packSize ?? 0;
    this._report(this.sea.buyJuveniles(speciesId), 'seaOk.bought', { n: pack, name: speciesName(this.sea.factory, speciesId, this.i18n) });
  }

  /** Opens the Aqua Store on one of its tabs (the inventory opens it on the tab it shows). */
  public openStore(view: AquaStoreView): void {
    this._storeView.set(view);
    this.ui.openDialog('store');
  }

  /** Species and count chosen: stock the tile the dialog was opened from, or put the Seed Stock tool in hand. */
  public chooseStock(choice: StockChoice): void {
    const target = this.ui.stockTarget();
    this.ui.chooseStock(choice.speciesId, choice.count);
    this.ui.closeDialog();
    if (target === null) {
      this.ui.setTool('stock');
      return;
    }
    if (this._stock(target)) this.ui.openUnderwater(target);
  }

  /** From the Underwater View of an empty tile: choose what to stock there. */
  public stockFromUnderwater(index: number): void {
    this.ui.closeUnderwater();
    this.ui.openDialog('stock', index);
  }

  public sellLot(lotId: number): void {
    const result = this.sea.sellLot(lotId);
    this._report(result, 'seaOk.sold', { n: result.ok ? formatCoins(result.earned, this.i18n) : 0 });
  }

  public sellAll(): void {
    const result = this.sea.sellAll();
    this._report(result, 'seaOk.sold', { n: result.ok ? formatCoins(result.earned, this.i18n) : 0 });
  }

  public upgradeTank(): void {
    this._report(this.sea.upgradeTank(), 'seaOk.upgraded');
  }

  public buildText(): string {
    return this.i18n.t('sea.build.text', { cost: formatCoins(this.sea.buildCost(), this.i18n) });
  }

  // ------------------------------------------------------------ helpers

  private _stock(index: number): boolean {
    const speciesId = this.ui.stockSpecies();
    if (speciesId === null) {
      this.ui.openDialog('stock', index);
      return false;
    }
    const count = this.ui.stockCount();
    return this._report(this.sea.stock(index, speciesId, count), 'seaOk.stocked', { n: count, name: speciesName(this.sea.factory, speciesId, this.i18n) });
  }

  private _care(index: number, care: SeaCareTool): void {
    if (care === 'clean') this.clean(index);
    else if (care === 'treat') this.treat(index);
    else {
      const gear = this.sea.config.supplies.find((supply) => supply.effect === care);
      this._report(this.sea.install(index, care), 'seaOk.installed', { name: gear ? this.name(gear.name) : care });
    }
  }

  private _flash(text: string): void {
    this._notice.set(text);
    if (this._noticeTimer !== null) clearTimeout(this._noticeTimer);
    this._noticeTimer = setTimeout(() => this._notice.set(null), NOTICE_MS);
  }

  private _report(result: SeaResult, ok: TranslationKey, params?: Record<string, string | number>): boolean {
    this._flash(result.ok ? this.i18n.t(ok, params) : seaErrorText(result.error, this.i18n));
    return result.ok;
  }

  private _hint(): string {
    const tool = this.ui.tool();
    if (tool === 'stock') {
      const speciesId = this.ui.stockSpecies();
      return speciesId ? this.i18n.t('sea.hint.stock', { count: this.ui.stockCount(), name: speciesName(this.sea.factory, speciesId, this.i18n) }) : '';
    }
    if (tool === 'feed') return this.i18n.t('sea.hint.feed');
    if (tool === 'harvest') return this.i18n.t('sea.hint.harvest');
    if (tool === 'care') return this.i18n.t('sea.hint.care');
    return this.i18n.t('sea.hint.none');
  }
}
