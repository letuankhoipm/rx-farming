import { ChangeDetectionStrategy, Component, computed, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output, signal, SimpleChanges, ViewChild } from '@angular/core';
import { AQUA_CONFIG, AQUA_STORE_CONFIG, AquaGood, AquaSellRow, AquaStoreTab, AquaStoreView, AquaTradeError, AquaTradeResult, LocalText } from '@aquaculture/index';
import { isEditableTarget } from '@core/input/pan-controller.func';
import { HotkeyStore, I18nService, TranslationKey } from '@settings/index';
import { AquaShopStore, PlayerStore, SeaFarmStore } from '@state/index';
import { seafoodIcon } from '../../sea-bay/art/seafood-painter';
import { formatCoins, localText } from '../aqua-format';

const CLOSE_MS = 160;
const TOAST_MS = 3500;
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';
const SEA_ICONS = '/assets/icons/sea';

type Toast = { id: number; text: string; error: boolean };
type OwnedRow = { key: string; label: string; count: number };

const VIEW_LABELS: Record<AquaStoreView, TranslationKey> = {
  juveniles: 'astore.tab.juveniles',
  feed: 'astore.tab.feed',
  medicine: 'astore.tab.medicine',
  equipment: 'astore.tab.equipment',
  upgrades: 'astore.tab.upgrades',
  sell: 'astore.tab.sell',
};

const OWNED_TITLES: Record<AquaStoreTab, TranslationKey> = {
  juveniles: 'astore.owned.juveniles',
  feed: 'astore.owned.feed',
  medicine: 'astore.owned.medicine',
  equipment: 'astore.owned.equipment',
  upgrades: 'astore.owned.upgrades',
};

const SUPPLY_ICONS: Record<string, string> = {
  feed: `${SEA_ICONS}/tool-feed.svg`,
  medicine: `${SEA_ICONS}/care-treat.svg`,
  shelter: `${SEA_ICONS}/care-shelter.svg`,
  aerator: `${SEA_ICONS}/care-aerator.svg`,
  tank: `${SEA_ICONS}/tool-tank.svg`,
};

/**
 * The Aqua Store: the store of every region of the water, in the look of the farm's Store. Tabs of goods (juveniles and
 * seed stock, feed, medicine, equipment, the holding tank) go into one cart paid at once; the Sell tab sells seafood and
 * goods not used. A row of chips narrows the goods to one region, the one it was opened from at first. It owns only what
 * is on screen; goods, cart and coins live in `AquaShopStore`.
 */
@Component({
  selector: 'app-aqua-store',
  templateUrl: './aqua-store.component.html',
  styleUrls: ['../../../../../shop/shop.component.scss', './aqua-store.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AquaStoreComponent implements OnChanges, OnDestroy {
  @Input() open = false;
  /** The region it is opened from: the goods are narrowed to it at first. */
  @Input() region: string | null = null;
  /** The tab it opens on. */
  @Input() view: AquaStoreView = 'juveniles';
  @Output() readonly closed = new EventEmitter<void>();

  @ViewChild('dialog') private readonly _dialog?: ElementRef<HTMLElement>;

  public readonly views = AQUA_STORE_CONFIG.views;
  /** The regions of the water, for the chips. */
  public readonly regions = AQUA_CONFIG.regions.filter((region) => region.kind !== 'land');

  public readonly tab = signal<AquaStoreView>('juveniles');
  public readonly regionFilter = signal<string | 'all'>('all');
  public readonly side = signal<'cart' | 'owned'>('cart');
  public readonly toast = signal<Toast | null>(null);
  public readonly shown = signal(false);
  public readonly closing = signal(false);
  private readonly _draft = signal<Readonly<Record<string, number>>>({});
  /** Units picked to sell, by row; a row not picked sells all it has. */
  private readonly _sellDraft = signal<Readonly<Record<string, number>>>({});

  public readonly visibleGoods = computed(() => {
    const tab = this.tab();
    const region = this.regionFilter();
    return this.shop.goods().filter((good) => good.tab === tab && (region === 'all' || good.regions.includes(region)));
  });

  public readonly produce = computed(() => this._filterRegion(this.shop.sellRows().filter((row) => row.produce)));
  public readonly surplus = computed(() => this._filterRegion(this.shop.sellRows().filter((row) => !row.produce)));

  public readonly owned = computed<{ title: TranslationKey; rows: OwnedRow[] }[]>(() => {
    const goods = this.shop.goods().filter((good) => good.owned > 0);
    return (['juveniles', 'feed', 'medicine', 'equipment'] as const)
      .map((tab) => ({ title: OWNED_TITLES[tab], rows: goods.filter((good) => good.tab === tab).map((good) => ({ key: good.key, label: this.nameOf(good.name), count: good.owned })) }))
      .filter((section) => section.rows.length > 0);
  });

  private _timers: ReturnType<typeof setTimeout>[] = [];
  private _returnFocus: HTMLElement | null = null;
  private _toastId = 0;

  constructor(
    public readonly shop: AquaShopStore,
    public readonly player: PlayerStore,
    public readonly i18n: I18nService,
    private readonly _hotkeys: HotkeyStore,
    private readonly _sea: SeaFarmStore,
  ) {}

  public ngOnChanges(changes: SimpleChanges): void {
    if (!changes['open']) return;
    if (this.open) this._show();
    else this._hide();
  }

  public ngOnDestroy(): void {
    this._timers.forEach(clearTimeout);
  }

  /** Esc closes; so does the Store key (not while typing in a field), as the farm's Store. */
  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    if (!this.open || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    } else if (!event.repeat && !event.shiftKey && !isEditableTarget(event.target) && this._hotkeys.actionFor(event.code) === 'tool.store') {
      event.preventDefault();
      this.close();
    }
  }

  /** Keeps Tab inside the dialog; Left/Right change tab whenever the keys are not moving a text cursor. */
  public onDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Tab') return this._trapTab(event);
    if ((event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') || isEditableTarget(event.target) || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    this.stepTab(event.key === 'ArrowRight' ? 1 : -1, true);
  }

  public stepTab(step: number, focus = false): void {
    const next = this.views[(this.views.indexOf(this.tab()) + step + this.views.length) % this.views.length];
    this.tab.set(next);
    if (focus) this._focusSoon(`#rxf-astore-tab-${next}`);
  }

  public close(): void {
    this.closed.emit();
  }

  public tabLabel(view: AquaStoreView): string {
    return this.i18n.t(VIEW_LABELS[view]);
  }

  public nameOf(text: LocalText): string {
    return localText(text, this.i18n);
  }

  public regionName(regionId: string): string {
    const region = this.regions.find((entry) => entry.id === regionId);
    return region ? this.nameOf(region.name) : regionId;
  }

  public regionsText(regionIds: readonly string[]): string {
    return regionIds.map((id) => this.regionName(id)).join(', ');
  }

  public coins(amount: number): string {
    return formatCoins(amount, this.i18n);
  }

  /** The drawing of a good: the animal of a Sea bay species, the icon of a supply or the tank; null for a letter. */
  public pictureOf(good: AquaGood): string | null {
    if (good.speciesId) {
      const species = this._sea.factory.catalog.get(good.speciesId);
      return species ? seafoodIcon(species) : null;
    }
    if (good.kind === 'tank') return SUPPLY_ICONS['tank'];
    if (good.detail.kind === 'equipment') return SUPPLY_ICONS[good.detail.effect] ?? null;
    return good.supplyKind ? (SUPPLY_ICONS[good.supplyKind] ?? null) : null;
  }

  public rowPicture(row: AquaSellRow): string | null {
    if (row.speciesId) {
      const species = this._sea.factory.catalog.get(row.speciesId);
      return species ? seafoodIcon(species) : null;
    }
    const supply = this._sea.config.supplies.find((entry) => entry.id === row.refId);
    if (!supply) return null;
    return supply.effect ? (SUPPLY_ICONS[supply.effect] ?? null) : (SUPPLY_ICONS[supply.kind] ?? null);
  }

  public lockText(good: AquaGood): string {
    switch (good.locked?.reason) {
      case 'level':
        return this.i18n.t('astore.lock.level', { level: good.locked.level });
      case 'region':
        return this.i18n.t('astore.lock.region', { regions: this.regionsText(good.locked.regions) });
      case 'max':
        return this.i18n.t('astore.lock.max');
      default:
        return '';
    }
  }

  /** The line under the price of a card. */
  public detailText(good: AquaGood): string {
    const detail = good.detail;
    switch (detail.kind) {
      case 'juvenile':
        return this.i18n.t('astore.detail.juvenile', { pack: detail.pack, minutes: detail.growthMinutes });
      case 'seedStock':
        return this.i18n.t('astore.detail.seedStock', { minutes: detail.growthMinutes });
      case 'feed':
        return this.i18n.t('astore.detail.feed', { pack: detail.pack, names: detail.eatenBy.map((name) => this.nameOf(name)).join(', ') });
      case 'medicine':
        return this.i18n.t('astore.detail.medicine', { pack: detail.pack, heal: detail.heal });
      case 'equipment':
        return this.i18n.t(detail.effect === 'shelter' ? 'astore.detail.shelter' : 'astore.detail.aerator');
      case 'tank':
        return this.i18n.t('astore.detail.tank', { from: detail.from, to: detail.to, loss: detail.freshnessLoss });
    }
  }

  // ------------------------------------------------------------ cart

  public draftQty(good: AquaGood): number {
    return Math.min(this._draft()[good.key] ?? 1, Math.max(1, good.maxQty - this.shop.qtyInCart(good.key)));
  }

  public stepDraft(good: AquaGood, step: number): void {
    const room = Math.max(1, good.maxQty - this.shop.qtyInCart(good.key));
    this._draft.update((draft) => ({ ...draft, [good.key]: Math.max(1, Math.min(room, this.draftQty(good) + step)) }));
  }

  public canAdd(good: AquaGood): boolean {
    return good.locked === null && good.maxQty - this.shop.qtyInCart(good.key) > 0;
  }

  public add(good: AquaGood): void {
    const name = this.nameOf(good.name);
    const added = this.shop.add(good, this.draftQty(good));
    this._draft.update((draft) => ({ ...draft, [good.key]: 1 }));
    this._notify(this.i18n.t(added > 0 ? 'astore.msg.added' : 'astore.msg.limit', { name }), added === 0);
  }

  public stepLine(good: AquaGood, step: number): void {
    this.shop.setQty(good, this.shop.qtyInCart(good.key) + step);
  }

  public checkout(): void {
    const result = this.shop.checkout();
    this._report(result, (ok) => this.i18n.t('astore.msg.bought', { count: ok.count, total: this.coins(ok.coins) }));
  }

  // ------------------------------------------------------------ selling

  public sellQty(row: AquaSellRow): number {
    if (row.whole) return row.count;
    return Math.min(row.count, Math.max(1, this._sellDraft()[row.key] ?? row.count));
  }

  public stepSell(row: AquaSellRow, step: number): void {
    this._sellDraft.update((draft) => ({ ...draft, [row.key]: Math.max(1, Math.min(row.count, this.sellQty(row) + step)) }));
  }

  /** Freshness of a lot in whole percents, rounded up as the holding tank shows it. */
  public freshness(row: AquaSellRow): number {
    return Math.ceil(row.freshness ?? 0);
  }

  public sellValue(row: AquaSellRow): number {
    return this.shop.sellValue(row, this.sellQty(row));
  }

  public sell(row: AquaSellRow): void {
    const name = this.nameOf(row.name);
    const result = this.shop.sell(row, this.sellQty(row));
    this._sellDraft.update((draft) => {
      const next = { ...draft };
      delete next[row.key];
      return next;
    });
    this._report(result, (ok) => this.i18n.t('astore.msg.sold', { count: ok.count, name, total: this.coins(ok.coins) }));
  }

  public sellAllProduce(): void {
    this._report(this.shop.sellAllProduce(), (ok) => this.i18n.t('astore.msg.soldAll', { count: ok.count, total: this.coins(ok.coins) }));
  }

  // ------------------------------------------------------------ private

  private _filterRegion(rows: AquaSellRow[]): AquaSellRow[] {
    const region = this.regionFilter();
    return region === 'all' ? rows : rows.filter((row) => row.regionId === region);
  }

  private _report(result: AquaTradeResult, ok: (done: { count: number; coins: number }) => string): void {
    if (result.ok) this._notify(ok(result), false);
    else this._notify(this._errorText(result.error), true);
  }

  private _errorText(error: AquaTradeError): string {
    switch (error.code) {
      case 'empty':
        return this.i18n.t('astore.err.empty');
      case 'locked':
        return this.i18n.t('astore.err.locked', { names: error.names.map((name) => this.nameOf(name)).join(', ') });
      case 'coins':
        return this.i18n.t('astore.err.coins', { need: this.coins(error.need) });
      case 'quantity':
        return this.i18n.t('astore.err.quantity');
      case 'nothing':
        return this.i18n.t('astore.err.nothing');
      case 'failed':
        return this.i18n.t('astore.err.failed');
    }
  }

  private _notify(text: string, error: boolean): void {
    this.toast.set({ id: ++this._toastId, text, error });
    const id = this._toastId;
    this._timers.push(setTimeout(() => this.toast()?.id === id && this.toast.set(null), TOAST_MS));
  }

  private _show(): void {
    this._returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.tab.set(this.view);
    this.regionFilter.set(this.region !== null && this.regions.some((region) => region.id === this.region) ? this.region : 'all');
    this.closing.set(false);
    this.shown.set(true);
    this._focusSoon('[role="tab"][aria-selected="true"]');
  }

  private _hide(): void {
    if (!this.shown()) return;
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finish = (): void => {
      this.shown.set(false);
      this.closing.set(false);
      this.toast.set(null);
      this._returnFocus?.focus?.();
      this._returnFocus = null;
    };
    if (reduced) return finish();
    this.closing.set(true);
    this._timers.push(setTimeout(finish, CLOSE_MS));
  }

  private _focusSoon(selector: string): void {
    this._timers.push(setTimeout(() => this._dialog?.nativeElement.querySelector<HTMLElement>(selector)?.focus(), 0));
  }

  private _trapTab(event: KeyboardEvent): void {
    const root = this._dialog?.nativeElement;
    if (!root) return;
    const focusable = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !root.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !root.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }
}
