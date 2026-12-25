import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeaFarmStore } from '@state/index';
import { richPlayer, seaProviders, T0 } from '../testing/sea-bay-test-kit';
import { SeaInventoryDialogComponent } from './sea-inventory-dialog.component';

describe('SeaInventoryDialogComponent', () => {
  let fixture: ComponentFixture<SeaInventoryDialogComponent>;
  let dialog: SeaInventoryDialogComponent;
  let sea: SeaFarmStore;

  const el = (): HTMLElement => fixture.nativeElement;
  const tab = (label: string): HTMLButtonElement => Array.from(el().querySelectorAll<HTMLButtonElement>('[role="tab"]')).find((b) => b.textContent?.includes(label))!;
  const items = (): string[] => Array.from(el().querySelectorAll('[data-item]')).map((node) => node.getAttribute('data-item')!);

  function render(): void {
    fixture.componentRef.setInput('offers', sea.offers());
    fixture.componentRef.setInput('supplies', sea.supplies());
    fixture.componentRef.setInput('tank', sea.tank());
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [SeaInventoryDialogComponent], providers: seaProviders({ now: T0 }) }).compileComponents();
    sea = TestBed.inject(SeaFarmStore);
    richPlayer();
    fixture = TestBed.createComponent(SeaInventoryDialogComponent);
    dialog = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    render();
  });

  it('has a tab each for juveniles, feed, medicine, equipment and products, with how many of each', () => {
    const tabs = Array.from(el().querySelectorAll('[role="tab"]')).map((node) => node.textContent?.replace(/\s+/g, ' ').trim());
    expect(tabs).toEqual(['Juveniles 0', 'Feed 30', 'Medicine 0', 'Equipment 0', 'Products 0']);
  });

  it('lists the juveniles of the species unlocked, and buys a pack of one', () => {
    // Level 3 unlocks the mud crab; the reef squid waits for level 7.
    richPlayer().update({ level: 3, xp: 0, xpToNext: 500, silver: 5000 });
    sea.buyJuveniles('mud_crab');
    render();
    expect(items()).toContain('juvenile:mud_crab');
    expect(items()).not.toContain('juvenile:reef_squid');
    expect(el().querySelector('[data-item="juvenile:mud_crab"] .rxf--sea-card-count')?.textContent).toBe('x6');
    spyOn(dialog.buyJuveniles, 'emit');
    el().querySelector<HTMLButtonElement>('[data-item="juvenile:mud_crab"] button')!.click();
    expect(dialog.buyJuveniles.emit).toHaveBeenCalledWith('mud_crab');
  });

  it('lists the feeds with what they feed and what they cost, and buys one', () => {
    tab('Feed').click();
    fixture.detectChanges();
    expect(items()).toEqual(['feed:shrimp_pellet', 'feed:fish_pellet', 'feed:trash_fish']);
    const pellets = el().querySelector('[data-item="feed:shrimp_pellet"]')!;
    expect(pellets.textContent).toContain('x20');
    expect(pellets.textContent).toContain('Feed for Whiteleg shrimp, Tiger shrimp');
    expect(pellets.querySelector('button')?.textContent?.trim()).toBe('Buy 20 for 10');
    spyOn(dialog.buySupply, 'emit');
    pellets.querySelector('button')!.click();
    expect(dialog.buySupply.emit).toHaveBeenCalledWith('feed:shrimp_pellet');
  });

  it('lists medicine and equipment with what they do', () => {
    tab('Medicine').click();
    fixture.detectChanges();
    expect(el().querySelector('[data-item="med:probiotic"]')?.textContent).toContain('Cures a sick batch (+20 health)');
    tab('Equipment').click();
    fixture.detectChanges();
    expect(items()).toEqual(['gear:shelter', 'gear:aerator']);
    expect(el().textContent).toContain('Protects soft shells and calms crabs');
  });

  it('shows the products in the holding tank and opens the tank', () => {
    tab('Products').click();
    fixture.detectChanges();
    expect(el().textContent).toContain('The tank is empty');
    spyOn(dialog.openTank, 'emit');
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes('Open the holding tank'))!.click();
    expect(dialog.openTank.emit).toHaveBeenCalled();
  });

  it('moves between tabs with the arrow keys', () => {
    tab('Juveniles').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(dialog.active).toBe('feed');
    tab('Feed').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    tab('Juveniles').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(dialog.active).toBe('products');
  });
});
