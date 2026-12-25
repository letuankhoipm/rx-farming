import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PlayerStore, SeaFarmStore } from '@state/index';
import { richPlayer, seaProviders, T0 } from '../testing/sea-bay-test-kit';
import { SeaStockDialogComponent } from './sea-stock-dialog.component';

describe('SeaStockDialogComponent', () => {
  let fixture: ComponentFixture<SeaStockDialogComponent>;
  let dialog: SeaStockDialogComponent;
  let sea: SeaFarmStore;
  let player: PlayerStore;

  const el = (): HTMLElement => fixture.nativeElement;
  const card = (id: string): HTMLButtonElement => el().querySelector(`[data-species="${id}"]`)!;
  const tabs = (): HTMLButtonElement[] => Array.from(el().querySelectorAll('[role="tab"]'));
  const button = (text: string): HTMLButtonElement => Array.from(el().querySelectorAll<HTMLButtonElement>('.modal-footer button')).find((b) => b.textContent?.trim() === text)!;

  function open(inputs: { speciesId?: string; count?: number; target?: number } = {}): void {
    fixture.componentRef.setInput('open', false);
    fixture.componentRef.setInput('offers', sea.offers());
    fixture.componentRef.setInput('config', sea.config);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [SeaStockDialogComponent], providers: seaProviders({ now: T0 }) }).compileComponents();
    sea = TestBed.inject(SeaFarmStore);
    player = richPlayer();
    player.update({ level: 4 });
    fixture = TestBed.createComponent(SeaStockDialogComponent);
    dialog = fixture.componentInstance;
    open();
  });

  it('groups the species of the data by category, crustaceans first', () => {
    expect(tabs().map((tab) => tab.textContent?.trim())).toEqual(['Crustaceans', 'Fish', 'Cephalopods', 'Shellfish']);
    expect(Array.from(el().querySelectorAll('[data-species]')).map((node) => node.getAttribute('data-species'))).toEqual([
      'whiteleg_shrimp',
      'tiger_shrimp',
      'mud_crab',
      'blue_crab',
    ]);
    tabs()[3].click();
    fixture.detectChanges();
    expect(card('oyster')).not.toBeNull();
  });

  it('marks the species above the player level as locked, with the level they need', () => {
    expect(card('blue_crab').classList).toContain('rxf--sea-card-locked');
    expect(card('blue_crab').textContent).toContain('Level 6');
    card('blue_crab').click();
    fixture.detectChanges();
    expect(button('Buy a pack').disabled).toBeTrue();
    expect(button('Stock juveniles').disabled).toBeTrue();
  });

  it('shows what a species costs, eats, pays and likes, and the juveniles owned', () => {
    card('mud_crab').click();
    fixture.detectChanges();
    const facts = el().querySelector('.rxf--sea-stock-facts')!.textContent!;
    expect(facts).toContain('Pack of 6: 72 coins');
    expect(facts).toContain('Grows in 30 min');
    expect(facts).toContain('Sells for 45 coins');
    expect(facts).toContain('Eats Trash fish every 6 min');
    expect(facts).toContain('Juveniles: 0');
  });

  it('says a filter feeder needs no feed', () => {
    tabs()[3].click();
    fixture.detectChanges();
    card('hard_clam').click();
    fixture.detectChanges();
    expect(el().querySelector('.rxf--sea-stock-facts')!.textContent).toContain('Filters its food from the water');
  });

  it('keeps the count per tile between one and the most a tile holds', () => {
    card('whiteleg_shrimp').click();
    fixture.detectChanges();
    expect(dialog.perTile).toBe(50);
    dialog.setCount('500');
    expect(dialog.perTile).toBe(75);
    dialog.setCount('0');
    expect(dialog.perTile).toBe(1);
    dialog.step(-1);
    expect(dialog.perTile).toBe(1);
  });

  it('asks to buy a pack, and gives the species and count chosen', () => {
    spyOn(dialog.buy, 'emit');
    spyOn(dialog.choose, 'emit');
    card('mud_crab').click();
    fixture.detectChanges();
    button('Buy a pack').click();
    expect(dialog.buy.emit).toHaveBeenCalledWith('mud_crab');
    dialog.setCount('4');
    button('Stock juveniles').click();
    expect(dialog.choose.emit).toHaveBeenCalledWith({ speciesId: 'mud_crab', count: 4 });
  });

  it('opens on the species chosen last, and offers to stock the tile it was opened from', () => {
    open({ speciesId: 'tiger_shrimp', count: 20, target: 7 });
    expect(dialog.selectedId).toBe('tiger_shrimp');
    expect(dialog.perTile).toBe(20);
    expect(button('Stock this tile')).toBeDefined();
  });

  it('closes with the button and with Escape', () => {
    spyOn(dialog.closed, 'emit');
    el().querySelector<HTMLButtonElement>('.btn-close')!.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(dialog.closed.emit).toHaveBeenCalledTimes(2);
  });
});
