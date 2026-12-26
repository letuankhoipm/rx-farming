import { ChangeDetectionStrategy, Component, effect, Injector } from '@angular/core';
import { LivestockEvent } from '@livestock/index';
import { I18nService } from '@settings/index';
import { FarmUiStore, LivestockStore, LivestockUiStore } from '@state/index';
import { BarnSale, FeedOrder } from '../livestock-barn-dialog/livestock-barn-dialog.component';
import { LivestockController } from '../livestock-controller.service';
import { livestockText } from '../livestock-format';
import { LivestockToolButtonId } from '../livestock-toolbar/livestock-toolbar.component';

/**
 * The livestock side of the farm screen (RXF-018): the Crops | Livestock switch, the livestock toolbar in Livestock mode,
 * and the Build, Buy Animals, barn and pen dialogs. The farm toolbar stays the page's; clicks on the map go through
 * `LivestockController`.
 */
@Component({
  selector: 'app-livestock-panel',
  templateUrl: './livestock-panel.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LivestockPanelComponent {
  constructor(
    public readonly store: LivestockStore,
    public readonly ui: LivestockUiStore,
    public readonly farmUi: FarmUiStore,
    public readonly i18n: I18nService,
    private readonly _controller: LivestockController,
    injector: Injector,
  ) {
    // What happened while the player looked away: an animal lost, fallen sick or grown, a storage full.
    let seen = store.events().id;
    effect(
      () => {
        const batch = store.events();
        if (batch.id === seen) return;
        seen = batch.id;
        const text = this._eventText(batch.events);
        if (text) farmUi.showNotice(text);
      },
      { injector },
    );
  }

  /** The pen of the detail view and of the toolbar: the one picked last, while it stands. */
  public get pen() {
    const id = this.ui.selected();
    return id === null ? null : this.store.pen(id);
  }

  public onTool(id: LivestockToolButtonId): void {
    switch (id) {
      case 'build':
        this.ui.toggleDialog('build');
        return;
      case 'buy':
        // Opened from the toolbar, the species chosen goes in hand for any pen.
        this.ui.select(null);
        this.ui.toggleDialog('buy');
        return;
      case 'barn':
        this.ui.toggleDialog('barn');
        return;
      case 'cursor':
        this.ui.setTool(null);
        return;
      default:
        this.ui.toggleTool(id);
    }
  }

  /** The pen the Buy Animals dialog buys into: set when it was opened from a pen. */
  public get buyTarget() {
    return this.ui.dialog() === 'buy' ? this.pen : null;
  }

  public onBuyHere(speciesId: string): void {
    const pen = this.pen;
    if (!pen) return;
    const result = this._controller.report(this.store.run({ kind: 'buyAnimal', penId: pen.pen.id, speciesId }), 'livestock.done.buy', { name: this._speciesName(speciesId) });
    if (result.ok) this.ui.openDialog('pen', pen.pen.id);
  }

  public onPenAction(action: 'feed' | 'clean' | 'treat' | 'collect'): void {
    const pen = this.pen;
    if (pen) this._controller.usePenTool(action, pen.pen.id);
  }

  public onPenBuy(): void {
    const pen = this.pen;
    if (pen) this.ui.openDialog('buy', pen.pen.id);
  }

  public onUpgrade(): void {
    const pen = this.pen;
    if (pen) this._controller.report(this.store.run({ kind: 'upgrade', penId: pen.pen.id }), 'livestock.done.upgrade', { level: pen.level + 1 });
  }

  public onShelter(sheltered: boolean): void {
    const pen = this.pen;
    if (pen) this._controller.report(this.store.run({ kind: 'shelter', penId: pen.pen.id, sheltered }), sheltered ? 'livestock.done.shelter' : 'livestock.done.release');
  }

  public onSellAnimal(animalId: number): void {
    const pen = this.pen;
    if (pen) this._controller.report(this.store.run({ kind: 'sellAnimal', penId: pen.pen.id, animalId }), 'livestock.done.sell');
  }

  public onSell(sale: BarnSale): void {
    this._controller.report(this.store.run({ kind: 'sellProduct', itemId: sale.itemId, quantity: sale.quantity }), 'livestock.done.sell');
  }

  public onSellAll(): void {
    this._controller.report(this.store.run({ kind: 'sellAllProducts' }), 'livestock.done.sell');
  }

  public onBuySupply(supplyId: string): void {
    this._controller.report(this.store.run({ kind: 'buySupply', supplyId, packs: 1 }), 'livestock.done.supply');
  }

  public onMake(order: FeedOrder): void {
    this._controller.report(this.store.run({ kind: 'makeFeed', recipeId: order.recipeId, cropItemId: order.itemId, batches: 1 }), 'livestock.done.mill');
  }

  private _speciesName(speciesId: string): string {
    const species = this.store.species(speciesId);
    return species ? livestockText(species.name, this.i18n) : speciesId;
  }

  private _eventText(events: readonly LivestockEvent[]): string | null {
    const count = (type: LivestockEvent['type']) => events.filter((event) => event.type === type).length;
    const died = count('died');
    if (died > 0) return this.i18n.t('livestock.event.died', { n: died });
    const sick = count('fellSick');
    if (sick > 0) return this.i18n.t('livestock.event.sick', { n: sick });
    if (count('storageFull') > 0) return this.i18n.t('livestock.event.full');
    const grown = count('grown');
    if (grown > 0) return this.i18n.t('livestock.event.grown', { n: grown });
    return null;
  }
}
