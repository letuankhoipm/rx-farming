import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';
import { seedIcon } from '@core/functions/seed-icon.func';
import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { WarehouseComponent } from './warehouse.component';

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
    set({ open: true, items: [{ itemId: 'apple', label: 'Apple', count: 4, icon }] });
    const card = el().querySelector('.rxf--warehouse-item')!;
    expect(card.querySelector('img')!.getAttribute('src')).toBe('/assets/icons/crops/apple_tree.png');
    expect(card.textContent).toContain('Apple');
    expect(card.textContent).toContain('x4');

    set({ items: [{ itemId: 'apple', label: 'Apple', count: 9, icon }] });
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
});
