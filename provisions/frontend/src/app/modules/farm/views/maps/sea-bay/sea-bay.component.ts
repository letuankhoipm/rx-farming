import { ChangeDetectionStrategy, Component, computed, effect, inject, OnDestroy, OnInit, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { AquaStoreView, LocalText, SeaResult } from '@aquaculture/index';
import { I18nService, TranslationKey } from '@settings/index';
import { AquacultureStore, FarmUiStore, GAME_MODE, GameSessionService, SeaCareTool, SeaFarmStore, SeaUiStore } from '@state/index';
import { formatCoins, localText } from '../aqua-shared/aqua-format';
import { gameUrl, WORLD_MAP_PATH } from '../world-routes';
import { seaErrorText, seaEventText, speciesName } from './sea-format';
import { StockChoice } from './sea-stock-dialog/sea-stock-dialog.component';
import { SeaToolButtonId } from './sea-toolbar/sea-toolbar.component';

const NOTICE_MS = 2600;

/**
 * `/game/<mode>/sea-bay` (RXF-016): a grid of sea tiles farmed like the land. With no tool in hand a tile opens its
 * Underwater View; with a tool it takes the tool (stock, feed, harvest, care). The farm is `SeaFarmStore`, what the
 * screen holds `SeaUiStore`. Like the other water regions, it ends the loading screen, sends the player back to the map
 * while the region is locked, and tells how each action went in a short notice.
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
  private _seenSea = this.sea.events().id;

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
  public readonly shortcutsEnabled = computed(() => this._farmUi.shortcutsEnabled() && !this.ui.covered() && this._pendingBuild() === null);
  private readonly _storeView = signal<AquaStoreView>('juveniles');
  /** The tab the Aqua Store opens on. */
  public readonly storeView = this._storeView.asReadonly();
  public readonly hint = computed(() => this._hint());

  constructor() {
    effect(() => {
      const batch = this.sea.events();
      if (batch.id === this._seenSea) return;
      this._seenSea = batch.id;
      const texts = batch.events.map((event) => seaEventText(event, this.sea.factory, this.i18n)).filter((text): text is string => !!text);
      if (texts.length > 0) untracked(() => this._flash(texts[texts.length - 1]));
    });
    // A dialog over the sea takes Esc and the game keys, as the farm's dialogs do.
    effect(() => {
      const covered = this.ui.covered() || this._pendingBuild() !== null;
      untracked(() => {
        if (covered && this._farmUi.dialog() === null) this._farmUi.openDialog('region');
        else if (!covered && this._farmUi.dialog() === 'region') this._farmUi.closeDialog();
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
    if (this._farmUi.dialog() === 'region') this._farmUi.closeDialog();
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
    const pack = this.sea.factory.catalog.get(speciesId)?.packSize ?? 0;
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
