import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { CatalogueComponent } from './catalogue.component';
import { CatalogueModule } from './catalogue.module';

describe('CatalogueComponent', () => {
  let fixture: ComponentFixture<CatalogueComponent>;
  let component: CatalogueComponent;
  let closed: number;
  const crops = new CropRegistry([...DEFAULT_CROPS]).all();

  const el = (): HTMLElement => fixture.nativeElement;
  const ribbons = (): HTMLButtonElement[] => Array.from(el().querySelectorAll('.rxf--catalogue-ribbon'));
  const groupTabs = (): HTMLButtonElement[] => Array.from(el().querySelectorAll('.rxf--catalogue-group'));
  const cards = (): HTMLButtonElement[] => Array.from(el().querySelectorAll('.rxf--catalogue-card'));
  const label = (node: Element): string => node.textContent!.replace(/\s+/g, ' ').trim();
  const detailTitle = (): HTMLElement | null => el().querySelector('#rxf-catalogue-detail-title');
  const render = () => fixture.detectChanges();
  const setOpen = (open: boolean) => {
    fixture.componentRef.setInput('open', open);
    render();
  };
  const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [CatalogueModule] }).compileComponents();
    fixture = TestBed.createComponent(CatalogueComponent);
    component = fixture.componentInstance;
    closed = 0;
    component.closed.subscribe(() => closed++);
    fixture.componentRef.setInput('crops', crops);
    render();
  });

  it('shows nothing while closed', () => {
    expect(el().querySelector('.rxf--catalogue')).toBeNull();
  });

  it('opens as a dialog with the four bookmarks, Plants first', () => {
    setOpen(true);
    expect(el().querySelector('[role="dialog"]')!.getAttribute('aria-labelledby')).toBe('rxf-catalogue-title');
    expect(ribbons().map(label)).toEqual(['Plants', 'Items', 'Weather', 'Animals']);
    expect(ribbons().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false']);
    expect(ribbons().map((tab) => tab.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1']);
    expect(el().querySelector('[role="tabpanel"]')!.getAttribute('aria-labelledby')).toBe('rxf-catalogue-tab-plants');
  });

  it('shows the plant groups as sub-tabs with their counts, and the cards of the first group', () => {
    setOpen(true);
    expect(groupTabs().map((tab) => label(tab).replace(/ \d+$/, ''))).toEqual(['Tree', 'Vine', 'Plant', 'Decor']);
    const total = groupTabs().reduce((sum, tab) => sum + Number(tab.querySelector('.rxf--catalogue-badge')!.textContent), 0);
    expect(total).toBe(crops.length);
    expect(cards().length).toBe(Number(groupTabs()[0].querySelector('.rxf--catalogue-badge')!.textContent));
    expect(cards()[0].getAttribute('aria-label')).toMatch(/^Read about /);
  });

  it('switches bookmark on click and with the arrow keys', () => {
    setOpen(true);
    ribbons()[2].click();
    render();
    expect(component.activeTab).toBe('weather');
    expect(groupTabs().map((tab) => label(tab).replace(/ \d+$/, ''))).toEqual(['Seasons', 'Weather']);
    ribbons()[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(component.activeTab).toBe('animals');
    render();
    ribbons()[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(component.activeTab).toBe('plants');
    render();
    ribbons()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    expect(component.activeTab).toBe('animals');
  });

  it('switches group on click and with the arrow keys', () => {
    setOpen(true);
    groupTabs()[3].click();
    render();
    expect(component.activeGroup!.id).toBe('decor');
    groupTabs()[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(component.activeGroup!.id).toBe('plant');
    render();
    groupTabs()[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    expect(component.activeGroup!.id).toBe('tree');
  });

  it('introduces the tab on the right page while no entry is chosen', () => {
    setOpen(true);
    expect(label(el().querySelector('.rxf--catalogue-intro')!)).toContain('Pick an entry to read about it.');
    expect(detailTitle()).toBeNull();
  });

  it('opens the detail page of a card and moves the focus to its heading', fakeAsync(() => {
    setOpen(true);
    const apple = cards().find((card) => label(card) === 'Apple Tree')!;
    apple.click();
    render();
    tick();
    expect(detailTitle()!.textContent!.trim()).toBe('Apple Tree');
    expect(document.activeElement).toBe(detailTitle());
    expect(el().querySelector('.rxf--catalogue-latin')!.textContent!.trim()).toBe('Malus domestica');
    expect(el().querySelector('.rxf--catalogue-illustration')!.getAttribute('aria-label')).toBe('Apple Tree');
    expect(Array.from(el().querySelectorAll('.rxf--catalogue-section-title')).map(label)).toEqual(['Growth', 'Seasons', 'Harvest', 'Market', 'Risks']);
    expect(apple.classList).toContain('active');
    expect(apple.getAttribute('aria-current')).toBe('true');
    expect(el().querySelector('.rxf--catalogue-book')!.classList).toContain('rxf--catalogue-reading');
  }));

  it('puts the entry away when another group is chosen', () => {
    setOpen(true);
    cards()[0].click();
    render();
    groupTabs()[1].click();
    render();
    expect(component.selected).toBeNull();
    expect(detailTitle()).toBeNull();
  });

  it('shows livestock as coming soon', () => {
    setOpen(true);
    ribbons()[3].click();
    render();
    groupTabs()[1].click();
    render();
    expect(label(el().querySelector('.rxf--catalogue-soon')!)).toContain('Coming soon');
    expect(groupTabs()[1].querySelector('.rxf--catalogue-badge')).toBeNull();
    expect(cards().length).toBe(0);
  });

  it('closes with the close button and the backdrop, but not with a click inside the book', () => {
    setOpen(true);
    (el().querySelector('.rxf--catalogue-book') as HTMLElement).click();
    expect(closed).toBe(0);
    (el().querySelector('.btn-close') as HTMLButtonElement).click();
    (el().querySelector('.rxf--catalogue') as HTMLElement).click();
    expect(closed).toBe(2);
  });

  it('closes with Escape on two pages even while an entry is open', () => {
    spyOn(component, 'isOnePage').and.returnValue(false);
    setOpen(true);
    cards()[0].click();
    render();
    escape();
    expect(closed).toBe(1);
  });

  it('on one page, Escape and Back go back to the list first, and the focus returns to the card', fakeAsync(() => {
    spyOn(component, 'isOnePage').and.returnValue(true);
    setOpen(true);
    const second = cards()[1];
    second.click();
    render();
    tick();
    escape();
    render();
    tick();
    expect(closed).toBe(0);
    expect(component.selected).toBeNull();
    expect(document.activeElement).toBe(cards()[1]);
    cards()[1].click();
    render();
    (el().querySelector('.rxf--catalogue-back') as HTMLButtonElement).click();
    render();
    tick();
    expect(component.selected).toBeNull();
    escape();
    expect(closed).toBe(1);
  }));

  it('ignores Escape while closed', () => {
    escape();
    expect(closed).toBe(0);
  });

  it('opens again on the tab, group and entry read last', () => {
    setOpen(true);
    ribbons()[1].click();
    render();
    groupTabs()[1].click();
    render();
    cards()[0].click();
    render();
    const key = component.selected!.key;
    setOpen(false);
    setOpen(true);
    expect(component.activeTab).toBe('items');
    expect(component.activeGroup!.id).toBe('pesticide');
    expect(component.selected!.key).toBe(key);
    expect(detailTitle()!.textContent!.trim()).toBe('Sulphur dust');
  });

  it('draws an item picture and a pest picture as plain images', () => {
    setOpen(true);
    ribbons()[3].click();
    render();
    const img = cards()[0].querySelector('img')!;
    expect(img.getAttribute('src')).toBe('/assets/icons/catalogue/pest.svg');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('aria-hidden')).toBe('true');
  });
});
