import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { PenAlert } from '@livestock/index';
import { I18nService, TranslationKey } from '@settings/index';
import { AnimalView, PenDetailView } from '@state/index';
import { animalIcon, livestockCoins, livestockText, penIcon } from '../livestock-format';

const ALERT_KEYS: Record<PenAlert, TranslationKey> = {
  sick: 'livestock.alert.sick',
  hungry: 'livestock.alert.hungry',
  dirty: 'livestock.alert.dirty',
  ready: 'livestock.alert.ready',
};

/**
 * The detail view of a pen, opened by clicking it with no tool in hand: its animals with their health, hunger and
 * happiness, what waits in its storage, and every action of the toolbar, plus upgrading, sheltering and selling.
 */
@Component({
  selector: 'app-livestock-pen-dialog',
  templateUrl: './livestock-pen-dialog.component.html',
  styleUrls: ['./livestock-pen-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LivestockPenDialogComponent {
  @Input() open = false;
  @Input() pen: PenDetailView | null = null;
  @Input() cleanCost = 0;

  @Output() readonly feed = new EventEmitter<void>();
  @Output() readonly clean = new EventEmitter<void>();
  @Output() readonly treat = new EventEmitter<void>();
  @Output() readonly collect = new EventEmitter<void>();
  @Output() readonly upgrade = new EventEmitter<void>();
  @Output() readonly buy = new EventEmitter<void>();
  @Output() readonly shelter = new EventEmitter<boolean>();
  @Output() readonly sell = new EventEmitter<number>();
  @Output() readonly closed = new EventEmitter<void>();

  constructor(public readonly i18n: I18nService) {}

  public title(pen: PenDetailView): string {
    return this.i18n.t('livestock.pen.title', { name: livestockText(pen.type.name, this.i18n), level: pen.level });
  }

  public penPicture(pen: PenDetailView): string {
    return penIcon(pen.type, pen.pen.level);
  }

  public icon(view: AnimalView): string {
    return animalIcon(view.species, view.fleece ?? 1);
  }

  public name(view: AnimalView): string {
    return livestockText(view.species.name, this.i18n);
  }

  public stage(view: AnimalView): string {
    return livestockText(view.stage.name, this.i18n);
  }

  public alert(alert: PenAlert): string {
    return this.i18n.t(ALERT_KEYS[alert]);
  }

  public coins(n: number): string {
    return livestockCoins(n, this.i18n);
  }

  public percent(n: number): number {
    return Math.round(Math.max(0, Math.min(100, n)));
  }

  /** How far the next product is, for a species that makes one. */
  public progress(view: AnimalView): number | null {
    return view.species.product ? this.percent(view.animal.product * 100) : null;
  }

  public storageText(pen: PenDetailView): string {
    if (pen.storageLimit === 0) return this.i18n.t('livestock.pen.noStorage');
    const items = pen.storage.map((line) => `${livestockText(line.name, this.i18n)} ×${line.count}`).join(', ');
    return this.i18n.t('livestock.pen.storage', { n: pen.storageUsed, max: pen.storageLimit, items: items || '—' });
  }

  public feedText(pen: PenDetailView): string {
    if (pen.feed.length === 0) return this.i18n.t('livestock.pen.notHungry');
    return pen.feed.map((need) => this.i18n.t('livestock.pen.feedNeed', { n: need.units, name: livestockText(need.supply.name, this.i18n), owned: need.owned })).join(' · ');
  }

  public close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.close();
  }
}
