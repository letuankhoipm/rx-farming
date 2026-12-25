import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';
import { FARM, InventoryStore, LandStore, PlayerStore, ShopStore, createFarm } from '@state/index';
import { ShopComponent } from './shop.component';

describe('ShopComponent', () => {
  let fixture: ComponentFixture<ShopComponent>;
  let component: ShopComponent;
  let player: PlayerStore;
  const el = (): HTMLElement => fixture.nativeElement;
  const q = (selector: string) => el().querySelector<HTMLElement>(selector);
  const all = (selector: string) => Array.from(el().querySelectorAll<HTMLElement>(selector));
  const press = (key: string, code = key, target: EventTarget = document.body) => target.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true }));
  const open = () => {
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ShopComponent],
      imports: [SeedIconModule],
      providers: [InventoryStore, { provide: FARM, useFactory: createFarm }, LandStore, PlayerStore, ShopStore],
    }).compileComponents();
    fixture = TestBed.createComponent(ShopComponent);
    component = fixture.componentInstance;
    player = TestBed.inject(PlayerStore);
    fixture.detectChanges();
  });

  it('renders nothing while closed', () => {
    expect(q('.rxf--shop')).toBeNull();
  });

  it('opens as a modal dialog with four tabs, the first selected', () => {
    open();
    expect(q('[role="dialog"]')!.getAttribute('aria-modal')).toBe('true');
    const tabs = all('[role="tab"]');
    expect(tabs.length).toBe(4);
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false']);
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1']);
  });

  it('shows the denarius and aureus of the player and follows a change', () => {
    open();
    expect(q('.rxf--shop-wallet')!.textContent).toContain('1,250');
    player.update({ silver: 77 });
    fixture.detectChanges();
    expect(q('.rxf--shop-wallet')!.textContent).toContain('77');
  });

  it('asks to close with Escape, with the Store key and with a click on the backdrop area', () => {
    open();
    const closed = jasmine.createSpy('closed');
    component.closed.subscribe(closed);
    press('Escape');
    press('4', 'Digit4');
    q('.rxf--shop')!.click();
    expect(closed).toHaveBeenCalledTimes(3);
  });

  it('does not close on the Store key typed in the search field', () => {
    open();
    const closed = jasmine.createSpy('closed');
    component.closed.subscribe(closed);
    press('4', 'Digit4', q('.rxf--shop-search')!);
    expect(closed).not.toHaveBeenCalled();
  });

  it('does not react to keys while closed', () => {
    const closed = jasmine.createSpy('closed');
    component.closed.subscribe(closed);
    press('Escape');
    expect(closed).not.toHaveBeenCalled();
  });

  it('changes tab with the arrow keys and keeps the cart', () => {
    open();
    component.shop.add(component.shop.items().find((i) => !i.locked)!, 2);
    q('[role="tab"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(all('[role="tab"]')[1].getAttribute('aria-selected')).toBe('true');
    q('[role="tab"][aria-selected="true"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    q('[role="tab"][aria-selected="true"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(all('[role="tab"]')[3].getAttribute('aria-selected')).toBe('true');
    expect(component.shop.count()).toBe(2);
  });

  it('dims a locked seed and states its unlock condition', () => {
    open();
    const locked = all('.rxf--shop-locked');
    expect(locked.length).toBeGreaterThan(0);
    expect(locked[0].textContent).toContain('Locked: reach level');
    expect((locked[0].querySelector('.rxf--shop-add') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('filters seeds by search text and by group', () => {
    open();
    const total = all('.rxf--shop-card').length;
    component.query.set('olea');
    fixture.detectChanges();
    expect(all('.rxf--shop-card').length).toBe(1);
    component.query.set('zzzz');
    fixture.detectChanges();
    expect(all('.rxf--shop-card').length).toBe(0);
    expect(q('.rxf--shop-grid')!.textContent).toContain('Nothing matches');
    component.query.set('');
    component.category.set('flower');
    fixture.detectChanges();
    const flowers = all('.rxf--shop-card').length;
    expect(flowers).toBeGreaterThan(0);
    expect(flowers).toBeLessThan(total);
  });

  it('adds with the stepper, pays, and says what was bought', () => {
    open();
    const card = all('.rxf--shop-card').find((c) => !c.classList.contains('rxf--shop-locked'))!;
    (card.querySelectorAll('.rxf--shop-stepper button')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    (card.querySelector('.rxf--shop-add') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.shop.count()).toBe(2);
    expect(q('.rxf--shop-toast')!.textContent).toContain('Added');
    (all('.rxf--shop-checkout .btn-primary')[0]).click();
    fixture.detectChanges();
    expect(q('.rxf--shop-toast')!.textContent).toContain('Bought 2 items');
    expect(component.shop.count()).toBe(0);
  });

  it('tells exactly how much is missing', () => {
    open();
    const s = component.shop.items().find((i) => !i.locked)!;
    player.update({ silver: s.price - 15 });
    component.shop.add(s, 1);
    component.checkout();
    fixture.detectChanges();
    expect(q('.rxf--shop-toast')!.textContent).toContain('Missing 15 denarius');
    expect(q('.rxf--shop-toast-error')).not.toBeNull();
  });

  it('removes one line from the cart', () => {
    open();
    const [a, b] = component.shop.items().filter((i) => !i.locked);
    component.shop.add(a);
    component.shop.add(b);
    fixture.detectChanges();
    (q('.rxf--shop-remove') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.shop.lines().map((l) => l.item.key)).toEqual([b.key]);
  });

  it('lists land, fertilizer and pest control with their facts', () => {
    open();
    component.selectTab('land');
    fixture.detectChanges();
    expect(all('.rxf--shop-card').length).toBe(1);
    expect(q('.rxf--shop-grid')!.textContent).toContain('10,000 denarius');
    expect(q('.rxf--shop-grid')!.textContent).toContain('A field of 8 × 8 tiles');
    expect(q('.rxf--shop-grid')!.textContent).toContain('Opens next to your land');
    expect(q('.rxf--shop-note')!.textContent).toContain('5 blocks of land still for sale');
    component.selectTab('pesticide');
    fixture.detectChanges();
    expect(all('.rxf--shop-card').length).toBe(1);
  });

  it('buys a block of land from the land tab, opens it next to the starter block and counts it in the inventory', () => {
    open();
    player.update({ silver: 10000 });
    component.selectTab('land');
    fixture.detectChanges();
    q('.rxf--shop-card .rxf--shop-add')!.click();
    fixture.detectChanges();
    all('.rxf--shop-checkout .btn-primary')[0].click();
    fixture.detectChanges();
    expect(q('.rxf--shop-toast')!.textContent).toContain('Bought 1 items for 10,000 denarius');
    expect(TestBed.inject(LandStore).blocks().find((b) => b.id === 'block-1-0')?.status).toBe('unlocked');
    expect(q('.rxf--shop-note')!.textContent).toContain('4 blocks of land still for sale');
    component.side.set('owned');
    fixture.detectChanges();
    const land = all('.rxf--shop-owned li').find((row) => row.textContent!.includes('Land blocks'));
    expect(land?.textContent).toContain('x2');
  });

  it('keeps focus inside: Tab from the last control goes to the first', () => {
    open();
    const focusable = all('button:not([disabled]), input:not([disabled])').filter((e) => e.offsetParent !== null);
    focusable[focusable.length - 1].focus();
    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    focusable[focusable.length - 1].dispatchEvent(event);
    expect(event.defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(focusable[0]);
  });
});
