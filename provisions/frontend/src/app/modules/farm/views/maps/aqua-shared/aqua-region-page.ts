import { computed, Directive, effect, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AquaEvent, AquaResult, LocalText, speciesOf } from '@aquaculture/index';
import { isEditableTarget } from '@core/input/pan-controller.func';
import { HotkeyStore, I18nService, TranslationKey } from '@settings/index';
import { AquacultureStore, FarmUiStore, GAME_MODE, GameSessionService, PlotView } from '@state/index';
import { gameUrl, WORLD_MAP_PATH } from '../world-routes';
import { errorText, formatCoins, localText } from './aqua-format';

/** A short-lived "+N" or food drop over one plot; `id` restarts its animation. */
export interface PlotPulse {
  id: number;
  plotId: string;
  text: string;
}

const NOTICE_MS = 2600;

/**
 * What the water regions' screens share: the region and its plots from `AquacultureStore`, the plot picked, the actions
 * and the notices they give, the catch dialog and the way back to the map. Each region module's component extends it and
 * draws its own scene. A region that is still locked sends the player back to the map.
 */
@Directive()
export abstract class AquaRegionPage implements OnInit, OnDestroy {
  /** The region of this screen, as `aquaculture.config.ts` names it. */
  protected abstract readonly regionId: string;

  public readonly store = inject(AquacultureStore);
  public readonly i18n = inject(I18nService);
  private readonly _ui = inject(FarmUiStore);
  private readonly _session = inject(GameSessionService);
  private readonly _router = inject(Router);
  private readonly _mode = inject(GAME_MODE);
  private readonly _hotkeys = inject(HotkeyStore);

  private readonly _selectedId = signal<string | null>(null);
  private readonly _notice = signal<string | null>(null);
  private readonly _catchOpen = signal(false);
  private readonly _storeOpen = signal(false);
  private readonly _gain = signal<PlotPulse | null>(null);
  private readonly _feed = signal<PlotPulse[]>([]);
  private _noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private _pulses = 0;
  private _seenEvents = this.store.events().id;

  public readonly region = computed(() => this.store.region(this.regionId)());
  public readonly plots = computed(() => this.store.plots(this.regionId)());
  public readonly selected = computed(() => this.plots().find((plot) => plot.id === this._selectedId()) ?? null);
  public readonly notice = this._notice.asReadonly();
  public readonly catchOpen = this._catchOpen.asReadonly();
  public readonly storeOpen = this._storeOpen.asReadonly();
  public readonly gain = this._gain.asReadonly();
  public readonly feedPulses = this._feed.asReadonly();
  public readonly catchCount = computed(() => (this.region()?.catch ?? []).reduce((sum, entry) => sum + entry.count, 0));

  constructor() {
    effect(() => {
      const batch = this.store.events();
      if (batch.id === this._seenEvents) return;
      this._seenEvents = batch.id;
      const mine = batch.events.filter((event) => event.regionId === this.regionId);
      if (mine.length > 0) this.flash(this._eventText(mine[mine.length - 1]));
    });
  }

  public ngOnInit(): void {
    // A region screen opened straight from its address ends the loading screen, as the garden does.
    this._session.markLoaded();
    if (!this.store.isOpen(this.regionId)) this.back();
  }

  public ngOnDestroy(): void {
    if (this._noticeTimer !== null) clearTimeout(this._noticeTimer);
    if (this._ui.view().dialog === 'region') this._ui.closeDialog();
  }

  public name(text: LocalText): string {
    return localText(text, this.i18n);
  }

  public back(): void {
    void this._router.navigateByUrl(gameUrl(this._mode.id, WORLD_MAP_PATH));
  }

  public select(plotId: string | null): void {
    this._selectedId.set(this._selectedId() === plotId ? null : plotId);
  }

  public openCatch(): void {
    this._catchOpen.set(true);
    this._ui.openDialog('region');
  }

  public closeCatch(): void {
    this._catchOpen.set(false);
    this._ui.closeDialog();
  }

  /** The region the Aqua Store narrows its goods to when opened here. */
  public get storeRegion(): string {
    return this.regionId;
  }

  /** The farm's Store key opens the Aqua Store while nothing else is open (the store closes itself with it). */
  @HostListener('document:keydown', ['$event'])
  public onStoreKey(event: KeyboardEvent): void {
    if (event.defaultPrevented || this._storeOpen() || this._ui.view().dialog !== null || !this._ui.view().shortcutsEnabled) return;
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || isEditableTarget(event.target)) return;
    if (this._hotkeys.actionFor(event.code) !== 'tool.store') return;
    event.preventDefault();
    this.openStore();
  }

  public openStore(): void {
    this._storeOpen.set(true);
    this._ui.openDialog('region');
  }

  public closeStore(): void {
    this._storeOpen.set(false);
    this._ui.closeDialog();
  }

  public gainFor(plotId: string): PlotPulse | null {
    const gain = this._gain();
    return gain?.plotId === plotId ? gain : null;
  }

  public feedFor(plotId: string): PlotPulse | null {
    return this._feed().find((pulse) => pulse.plotId === plotId) ?? null;
  }

  // ------------------------------------------------------------ actions

  public build(plot: PlotView): void {
    this._report(this.store.build(plot.id), 'aquaOk.built');
  }

  public stock(plot: PlotView, speciesId: string): void {
    const species = speciesOf(this.store.config, speciesId);
    this._report(this.store.stock(plot.id, speciesId), 'aquaOk.stocked', { name: species ? this.name(species.name) : '' });
  }

  public feed(plot: PlotView): void {
    if (this._report(this.store.feed(plot.id), 'aquaOk.fed')) this._pulseFeed([plot.id]);
  }

  public feedAll(): void {
    const hungry = this.plots().filter((plot) => plot.canFeed).map((plot) => plot.id);
    if (this._report(this.store.feedAll(this.regionId), 'aquaOk.fed')) this._pulseFeed(hungry);
  }

  /** Aerates the pond (`plot` is ignored) or cleans one sea plot. */
  public maintain(plot: PlotView | null): void {
    const pond = this.region()?.maintenance === 'aerate';
    this._report(this.store.maintain(this.regionId, pond ? null : (plot?.id ?? null)), pond ? 'aquaOk.aerated' : 'aquaOk.cleaned');
  }

  public maintainAll(): void {
    this._report(this.store.maintainAll(this.regionId), this.region()?.maintenance === 'aerate' ? 'aquaOk.aerated' : 'aquaOk.cleaned');
  }

  public harvest(plot: PlotView): void {
    this._harvested(plot.id, this.store.harvest(plot.id));
  }

  public harvestAll(): void {
    const ready = this.plots().find((plot) => plot.status === 'ready');
    this._harvested(ready?.id ?? null, this.store.harvestAll(this.regionId));
  }

  public reinforce(plot: PlotView): void {
    this._report(this.store.reinforce(plot.id), 'aquaOk.reinforced');
  }

  public sell(speciesId: string, quantity: number): void {
    const result = this.store.sell(speciesId, quantity);
    this._report(result, 'aquaOk.sold', { n: result.ok ? formatCoins(result.earned, this.i18n) : 0 });
  }

  public sellAll(): void {
    const result = this.store.sellAll(this.regionId);
    this._report(result, 'aquaOk.sold', { n: result.ok ? formatCoins(result.earned, this.i18n) : 0 });
    if (result.ok) this.closeCatch();
  }

  protected flash(text: string): void {
    this._notice.set(text);
    if (this._noticeTimer !== null) clearTimeout(this._noticeTimer);
    this._noticeTimer = setTimeout(() => this._notice.set(null), NOTICE_MS);
  }

  /** Tells the player how the action went; returns whether it went through. */
  private _report(result: AquaResult, ok: TranslationKey, params?: Record<string, string | number>): boolean {
    this.flash(result.ok ? this.i18n.t(ok, params) : errorText(result.error, this.i18n));
    return result.ok;
  }

  private _harvested(plotId: string | null, result: AquaResult): void {
    if (!result.ok) {
      this.flash(errorText(result.error, this.i18n));
      return;
    }
    const text = Object.entries(result.gained)
      .map(([id, n]) => {
        const species = speciesOf(this.store.config, id);
        return this.i18n.t('aquaOk.harvested', { n, name: species ? this.name(species.name) : id });
      })
      .join(' · ');
    this.flash(text);
    if (plotId) this._gain.set({ id: ++this._pulses, plotId, text });
  }

  private _pulseFeed(plotIds: string[]): void {
    this._feed.set(plotIds.map((plotId) => ({ id: ++this._pulses, plotId, text: '' })));
  }

  private _eventText(event: AquaEvent): string {
    if (event.type === 'stormStarted') return this.i18n.t('aquaEv.stormStarted');
    if (event.type === 'stormEnded') return this.i18n.t('aquaEv.stormEnded');
    const species = speciesOf(this.store.config, event.speciesId);
    const name = species ? this.name(species.name) : event.speciesId;
    if (event.type === 'ready') return this.i18n.t('aquaEv.ready', { name });
    return this.i18n.t(event.type === 'fellSick' ? 'aquaEv.sick' : 'aquaEv.lost', { name });
  }
}
