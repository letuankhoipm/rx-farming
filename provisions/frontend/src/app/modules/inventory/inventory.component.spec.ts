import { ComponentFixture, TestBed } from '@angular/core/testing';
import { buildSupplyGroups, SupplyItem } from '@state/shop/inventory-item.func';
import { InventoryComponent } from './inventory.component';

describe('InventoryComponent', () => {
  let fixture: ComponentFixture<InventoryComponent>;
  let component: InventoryComponent;
  const groups = buildSupplyGroups((itemId) => ({ fertilizer_npk: 3, fertilizer_compost: 1, pesticide_sulphur: 2 })[itemId] ?? 0);

  const el = (): HTMLElement => fixture.nativeElement;
  const tabs = (): HTMLButtonElement[] => Array.from(el().querySelectorAll('[role="tab"]'));
  const cards = (): HTMLButtonElement[] => Array.from(el().querySelectorAll('.rxf--inventory-item'));
  const show = (inputs: Partial<Pick<InventoryComponent, 'groups' | 'heldItemId'>> = {}) => {
    fixture.componentRef.setInput('groups', inputs.groups ?? groups);
    if (inputs.heldItemId !== undefined) fixture.componentRef.setInput('heldItemId', inputs.heldItemId);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [InventoryComponent] }).compileComponents();
    fixture = TestBed.createComponent(InventoryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows nothing while closed', () => {
    expect(el().querySelector('.rxf--inventory')).toBeNull();
  });

  it('opens as a dialog with the Fertilizer and Pesticide tabs, each with its units', () => {
    show();
    expect(el().querySelector('[role="dialog"]')!.getAttribute('aria-labelledby')).toBe('rxf-inventory-title');
    expect(tabs().map((tab) => tab.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Fertilizer 4', 'Pesticide 2']);
    expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false']);
    expect(tabs().map((tab) => tab.getAttribute('tabindex'))).toEqual(['0', '-1']);
  });

  it('shows each supply of the tab with its picture, name and units in stock', () => {
    show();
    expect(cards().map((card) => card.querySelector('.rxf--inventory-count')!.textContent!.trim())).toEqual(['x1', 'x3']);
    expect(cards().map((card) => card.querySelector('.rxf--inventory-label')!.textContent!.trim())).toEqual(['Compost', 'NPK blend']);
    const img = cards()[1].querySelector('img')!;
    expect(img.getAttribute('src')).toBe('/assets/icons/supplies/fertilizer_npk.png');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('aria-hidden')).toBe('true');
    expect(cards()[1].getAttribute('aria-label')).toBe('Take NPK blend in hand, 3 in stock');
  });

  it('switches tab on click and with the arrow keys', () => {
    show();
    tabs()[1].click();
    fixture.detectChanges();
    expect(cards().map((card) => card.querySelector('.rxf--inventory-label')!.textContent!.trim())).toEqual(['Sulphur dust']);
    tabs()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(component.activeTab).toBe('fertilizer');
    tabs()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    expect(component.activeTab).toBe('pesticide');
  });

  it('says a tab is empty when nothing of its kind was bought', () => {
    show({ groups: buildSupplyGroups(() => 0) });
    expect(cards().length).toBe(0);
    expect(el().querySelector('.rxf--inventory-empty')!.textContent).toContain('No fertilizer yet');
  });

  it('asks for the picked supply to be taken in hand', () => {
    show();
    const picked: SupplyItem[] = [];
    component.supplySelected.subscribe((item) => picked.push(item));
    cards()[1].click();
    expect(picked.map((item) => item.itemId)).toEqual(['fertilizer_npk']);
  });

  it('marks the supply in hand and opens on its tab', () => {
    show({ heldItemId: 'pesticide_sulphur' });
    expect(component.activeTab).toBe('pesticide');
    expect(cards()[0].classList).toContain('active');
    expect(cards()[0].getAttribute('aria-pressed')).toBe('true');
    expect(cards()[0].querySelector('.rxf--inventory-held')).not.toBeNull();
  });

  it('closes with the close button, a click on the backdrop and Escape', () => {
    show();
    let closed = 0;
    component.closed.subscribe(() => closed++);
    (el().querySelector('.btn-close') as HTMLButtonElement).click();
    (el().querySelector('.rxf--inventory') as HTMLElement).click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toBe(3);
  });

  it('ignores Escape while closed', () => {
    let closed = 0;
    component.closed.subscribe(() => closed++);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toBe(0);
  });
});
