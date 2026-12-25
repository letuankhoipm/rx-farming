import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AQUA_CLOCK, AQUA_SEED, AquacultureStore, AquaShopStore, PlayerStore, SeaFarmStore } from '@state/index';
import { clearHotkeys } from '../../sea-bay/testing/sea-bay-test-kit';
import { AquaStoreComponent } from './aqua-store.component';

const T0 = 1_700_000_000_000;

describe('AquaStoreComponent', () => {
  let fixture: ComponentFixture<AquaStoreComponent>;
  let store: AquaStoreComponent;
  let shop: AquaShopStore;
  let player: PlayerStore;
  let sea: SeaFarmStore;
  let aqua: AquacultureStore;

  const el = (): HTMLElement => fixture.nativeElement;
  const goods = (): string[] => Array.from(el().querySelectorAll('[data-good]')).map((node) => node.getAttribute('data-good')!);
  const card = (key: string): HTMLElement => el().querySelector(`[data-good="${key}"]`)!;
  const toast = (): string => el().querySelector('.rxf--shop-toast')?.textContent?.trim() ?? '';
  const click = (target: Element | null): void => {
    (target as HTMLElement).click();
    fixture.detectChanges();
  };
  const view = (id: string): void => click(el().querySelector(`[data-view="${id}"]`));
  const region = (id: string): void => click(el().querySelector(`[data-region="${id}"]`));

  function open(regionId: string | null = null, tab: string = 'juveniles'): void {
    fixture.componentRef.setInput('region', regionId);
    fixture.componentRef.setInput('view', tab);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    clearHotkeys();
    await TestBed.configureTestingModule({
      declarations: [AquaStoreComponent],
      providers: [PlayerStore, SeaFarmStore, AquacultureStore, AquaShopStore, { provide: AQUA_CLOCK, useValue: () => T0 }, { provide: AQUA_SEED, useValue: () => 1 }],
    }).compileComponents();
    shop = TestBed.inject(AquaShopStore);
    player = TestBed.inject(PlayerStore);
    sea = TestBed.inject(SeaFarmStore);
    aqua = TestBed.inject(AquacultureStore);
    player.update({ level: 3, xp: 0, xpToNext: 500, silver: 1000 });
    fixture = TestBed.createComponent(AquaStoreComponent);
    store = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    clearHotkeys();
  });

  it('is the farm Store dialog: title, wallet, tabs, cart and owned', () => {
    open();
    expect(el().querySelector('.rxf--shop.rxf--astore[role="dialog"]')).not.toBeNull();
    expect(el().querySelector('.modal-title')?.textContent).toContain('Aqua Store');
    expect(el().querySelector('.rxf--shop-wallet')?.textContent).toContain('1,000');
    const tabs = Array.from(el().querySelectorAll('[role="tab"]')).map((node) => node.textContent?.trim());
    expect(tabs).toEqual(['Juveniles', 'Feed', 'Medicine', 'Equipment', 'Upgrades', 'Sell']);
    expect(el().querySelector('.rxf--shop-side')?.textContent).toContain('Cart (0)');
  });

  it('opens on the goods of the region it is opened from, and shows every region on demand', () => {
    open('pond');
    expect(el().querySelector('[data-region="pond"]')?.classList).toContain('active');
    expect(goods()).toEqual(['seed:tilapia', 'seed:shrimp']);
    region('sea-bay');
    expect(goods()).toContain('sea:whiteleg_shrimp');
    expect(goods()).not.toContain('seed:tilapia');
    region('all');
    expect(goods()).toContain('sea:mud_crab');
    expect(goods()).toContain('seed:cobia');
  });

  it('opens on the tab it is asked for', () => {
    open('sea-bay', 'medicine');
    expect(el().querySelector('[data-view="medicine"]')?.getAttribute('aria-selected')).toBe('true');
    expect(goods()).toEqual(['supply:med:probiotic']);
  });

  it('says what each good is for, where it is used and how many are owned', () => {
    open(null);
    expect(card('sea:whiteleg_shrimp').textContent).toContain('Pack of 50');
    expect(card('sea:whiteleg_shrimp').textContent).toContain('For: Sea bay');
    expect(card('seed:tilapia').textContent).toContain('Stocks one plot');
    view('feed');
    expect(card('supply:feed:shrimp_pellet').textContent).toContain('for Whiteleg shrimp, Tiger shrimp');
    expect(card('supply:feed:shrimp_pellet').textContent).toContain('Owned: 20');
    view('upgrades');
    expect(card('tank').textContent).toContain('Room 40 → 90');
  });

  it('shows locked goods with why, and keeps them out of the cart', () => {
    open(null);
    expect(card('seed:cobia').classList).toContain('rxf--shop-locked');
    expect(card('seed:cobia').textContent).toContain('Open Offshore first');
    expect(card('sea:reef_squid').textContent).toContain('Unlocks at level 7');
    expect(card('seed:cobia').querySelector<HTMLButtonElement>('.rxf--shop-add')!.disabled).toBeTrue();
  });

  it('puts goods in the cart with their quantity, and buys the whole cart at once', () => {
    open('pond');
    click(card('seed:tilapia').querySelectorAll('.rxf--shop-stepper button')[1]);
    click(card('seed:tilapia').querySelector('.rxf--shop-add'));
    expect(toast()).toBe('Tilapia is in the cart.');
    view('feed');
    region('sea-bay');
    click(card('supply:feed:fish_pellet').querySelector('.rxf--shop-add'));
    expect(el().querySelector('.rxf--shop-side')?.textContent).toContain('Cart (3)');
    expect(el().querySelector('.rxf--shop-sum')?.textContent).toContain('90');
    click(el().querySelector('.rxf--astore-checkout'));
    expect(toast()).toBe('Bought 3 for 90 coins.');
    expect(player.state().silver).toBe(910);
    expect(aqua.state().juveniles['tilapia']).toBe(2);
    expect(sea.state().inventory['feed:fish_pellet']).toBe(20);
  });

  it('says what is missing when the coins do not cover the cart, and buys nothing', () => {
    player.update({ level: 3, xp: 0, xpToNext: 500, silver: 30 });
    open('pond');
    click(card('seed:tilapia').querySelector('.rxf--shop-add'));
    click(el().querySelector('.rxf--astore-checkout'));
    expect(toast()).toBe('Not enough coins: 10 more.');
    expect(aqua.state().juveniles['tilapia']).toBeUndefined();
  });

  it('lists what can be sold and sells goods not used back at half their price', () => {
    open('sea-bay', 'sell');
    expect(el().textContent).toContain('No seafood to sell');
    expect(el().textContent).toContain('Bought back at 50% of the price');
    const trash = el().querySelector('[data-sell="item:feed:trash_fish"]')!;
    expect(trash.textContent).toContain('x10');
    expect(trash.querySelector('.rxf--astore-sell-one')?.textContent?.trim()).toBe('Sell for 7');
    click(trash.querySelector('.rxf--shop-stepper button'));
    expect(trash.querySelector('.rxf--astore-sell-one')?.textContent?.trim()).toBe('Sell for 6');
    click(trash.querySelector('.rxf--astore-sell-one'));
    expect(toast()).toBe('Sold 9 Trash fish for 6 coins.');
    expect(player.state().silver).toBe(1006);
    expect(sea.state().inventory['feed:trash_fish']).toBe(1);
  });

  it('shows what is owned beside the cart', () => {
    open(null);
    click(el().querySelectorAll('.rxf--shop-sidetabs .rxf--shop-chip')[1]);
    expect(el().querySelector('.rxf--shop-side')?.textContent).toContain('Shrimp pellets');
    expect(el().querySelector('.rxf--shop-side')?.textContent).toContain('x20');
  });

  it('closes with Escape and with the Store key', () => {
    open(null);
    spyOn(store.closed, 'emit');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit4' }));
    expect(store.closed.emit).toHaveBeenCalledTimes(2);
  });

  it('moves between tabs with the arrow keys', () => {
    open(null);
    el().querySelector('.modal-dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(store.tab()).toBe('sell');
    el().querySelector('.modal-dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(store.tab()).toBe('juveniles');
  });

  it('keeps the cart when it is opened again from another region', () => {
    open('pond');
    click(card('seed:shrimp').querySelector('.rxf--shop-add'));
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    open('sea-bay');
    expect(shop.qtyInCart('seed:shrimp')).toBe(1);
    expect(el().querySelector('[data-line="seed:shrimp"]')).not.toBeNull();
  });
});
