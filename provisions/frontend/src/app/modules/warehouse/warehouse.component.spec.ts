import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';
import { seedIcon } from '@core/functions/seed-icon.func';
import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { SellRequest, WarehouseComponent } from './warehouse.component';

describe('WarehouseComponent', () => {
  let fixture: ComponentFixture<WarehouseComponent>;
  const icon = seedIcon(new CropRegistry([...DEFAULT_CROPS]).get('apple_tree')!);
  const el = (): HTMLElement => fixture.nativeElement;
  const set = (inputs: Partial<WarehouseComponent>): void => {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [WarehouseComponent], imports: [SeedIconModule] }).compileComponents();
    fixture = TestBed.createComponent(WarehouseComponent);
  });

  it('shows no dialog while closed', () => {
    set({});
    expect(el().querySelector('.modal')).toBeNull();
  });

  it('shows the picture, name and count of each item, and follows new counts', () => {
    set({ open: true, items: [{ itemId: 'apple', label: 'Apple', count: 4, icon, price: 1 }] });
    const card = el().querySelector('.rxf--warehouse-item')!;
    expect(card.querySelector('img')!.getAttribute('src')).toBe('/assets/icons/crops/apple_tree.png');
    expect(card.textContent).toContain('Apple');
    expect(card.textContent).toContain('x4');

    set({ items: [{ itemId: 'apple', label: 'Apple', count: 9, icon, price: 1 }] });
    expect(el().querySelector('.rxf--warehouse-count')!.textContent).toBe('x9');
  });

  it('says so when it is empty', () => {
    set({ open: true });
    expect(el().querySelector('.rxf--warehouse-empty')).not.toBeNull();
  });

  it('shows what a harvest added, and a fresh note for the next one', () => {
    set({ gain: { id: 1, entries: [{ itemId: 'apple', label: 'Apple', quantity: 3, icon }, { itemId: 'pear', label: 'Pear', quantity: 8, icon }] } });
    const first = el().querySelector('.rxf--warehouse-gain')!;
    expect(first.textContent).toContain('+3 Apple');
    expect(first.textContent).toContain('+8 Pear');
    set({ gain: { id: 2, entries: [] } });
    expect(el().querySelectorAll('.rxf--warehouse-gain').length).toBe(1);
    expect(el().querySelector('.rxf--warehouse-gain')).not.toBe(first);
    expect(el().querySelector('.rxf--warehouse-gain')!.textContent).toContain('No ripe crops');
  });

  it('lays a harvest note out in columns of at most six, filled top to bottom', () => {
    const entries = (n: number) => Array.from({ length: n }, (_, i) => ({ itemId: `i${i}`, label: `Item ${i}`, quantity: 1, icon }));
    const rows = () => (el().querySelector('.rxf--warehouse-gain') as HTMLElement).style.gridTemplateRows;
    set({ gain: { id: 1, entries: entries(3) } });
    expect(rows()).toBe('repeat(3, auto)');
    set({ gain: { id: 2, entries: entries(25) } });
    expect(rows()).toBe('repeat(6, auto)');
    set({ gain: { id: 3, entries: [] } });
    expect(rows()).toBe('repeat(1, auto)');
  });

  it('closes on the close button, the backdrop and Escape, but not on its content', () => {
    let closes = 0;
    fixture.componentInstance.closed.subscribe(() => closes++);
    set({ open: true });
    (el().querySelector('.modal-content') as HTMLElement).click();
    expect(closes).toBe(0);
    (el().querySelector('.btn-close') as HTMLElement).click();
    (el().querySelector('.modal') as HTMLElement).click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closes).toBe(3);
  });

  describe('selling', () => {
    const apple = { itemId: 'apple', label: 'Apple', count: 5, icon, price: 1 };
    let requests: SellRequest[];
    const click = (selector: string): void => {
      (el().querySelector(selector) as HTMLElement).click();
      fixture.detectChanges();
    };
    const stepper = (): HTMLButtonElement[] => Array.from(el().querySelectorAll<HTMLButtonElement>('.rxf--warehouse-stepper .btn'));

    beforeEach(() => {
      requests = [];
      fixture.componentInstance.sell.subscribe((request) => requests.push(request));
      set({ open: true, items: [apple], silver: 1250 });
    });

    it('shows the purse and the price of each unit', () => {
      expect(el().querySelector('.rxf--warehouse-purse')!.textContent).toBe('1,250');
      expect(el().querySelector('.rxf--warehouse-price')!.textContent).toContain('1');
    });

    it('asks to pick produce before anything can be sold', () => {
      expect(el().querySelector('.rxf--warehouse-hint')).not.toBeNull();
      expect(el().querySelector('.rxf--warehouse-sell-btn')).toBeNull();
    });

    it('sells one of the picked produce by default', () => {
      click('.rxf--warehouse-item');
      expect(el().querySelector('.rxf--warehouse-item')!.getAttribute('aria-pressed')).toBe('true');
      expect(el().querySelector('.rxf--warehouse-total')!.textContent).toContain('1 denarius');
      click('.rxf--warehouse-sell-btn');
      expect(requests).toEqual([{ itemId: 'apple', quantity: 1 }]);
    });

    it('counts up to the stock and no further, and back down to 1', () => {
      click('.rxf--warehouse-item');
      expect(stepper()[0].disabled).toBeTrue();
      for (let i = 0; i < 10; i++) if (!stepper()[1].disabled) click('.rxf--warehouse-stepper .btn:nth-of-type(2)');
      expect(el().querySelector('.rxf--warehouse-qty')!.textContent).toBe('5');
      expect(stepper()[1].disabled).toBeTrue();
      click('.rxf--warehouse-stepper .btn:nth-of-type(1)');
      expect(el().querySelector('.rxf--warehouse-qty')!.textContent).toBe('4');
    });

    it('sells the whole stock with All', () => {
      click('.rxf--warehouse-item');
      click('.rxf--warehouse-all');
      expect(el().querySelector('.rxf--warehouse-total')!.textContent).toContain('5 denarius');
      click('.rxf--warehouse-sell-btn');
      expect(requests).toEqual([{ itemId: 'apple', quantity: 5 }]);
    });

    it('never asks for more than what is left after the stock shrinks', () => {
      click('.rxf--warehouse-item');
      click('.rxf--warehouse-all');
      set({ items: [{ ...apple, count: 2 }] });
      expect(el().querySelector('.rxf--warehouse-qty')!.textContent).toBe('2');
    });

    it('says what a sale brought, and forgets it once closed', () => {
      set({ sale: { id: 1, itemId: 'apple', label: 'Apple', quantity: 3, earned: 3 }, items: [{ ...apple, count: 2 }] });
      expect(el().querySelector('.rxf--warehouse-sold')!.textContent).toContain('Sold 3 Apple for 3 denarius.');
      set({ open: false });
      set({ open: true });
      expect(el().querySelector('.rxf--warehouse-sold')!.textContent!.trim()).toBe('');
    });

    it('drops the pick when the produce runs out', () => {
      click('.rxf--warehouse-item');
      set({ items: [] });
      expect(fixture.componentInstance.selected).toBeNull();
      expect(el().querySelector('.rxf--warehouse-sell-btn')).toBeNull();
    });
  });
});
