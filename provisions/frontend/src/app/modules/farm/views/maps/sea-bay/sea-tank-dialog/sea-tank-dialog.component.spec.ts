import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TankView } from '@state/index';
import { SEA_FARM_CONFIG, SeafoodFactory } from '@aquaculture/index';
import { SeaTankDialogComponent } from './sea-tank-dialog.component';

const MUD_CRAB = SeafoodFactory.default.catalog.get('mud_crab')!;

const TANK: TankView = {
  level: 0,
  capacity: 40,
  used: 26,
  freshnessLoss: 0.5,
  next: { capacity: 90, cost: 400 },
  value: 20 * 6 + 6 * 52,
  lots: [
    { lot: { id: 1, speciesId: 'whiteleg_shrimp', count: 20, grade: 'M', harvestedAt: 0, freshness: 100 }, species: SeafoodFactory.default.catalog.get('whiteleg_shrimp')!, unitPrice: 6, value: 120 },
    { lot: { id: 2, speciesId: 'mud_crab', count: 6, grade: 'premium', harvestedAt: 0, freshness: 57.2 }, species: MUD_CRAB, unitPrice: 52, value: 312 },
  ],
};

describe('SeaTankDialogComponent', () => {
  let fixture: ComponentFixture<SeaTankDialogComponent>;
  let dialog: SeaTankDialogComponent;
  const el = (): HTMLElement => fixture.nativeElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [SeaTankDialogComponent] }).compileComponents();
    fixture = TestBed.createComponent(SeaTankDialogComponent);
    dialog = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tank', TANK);
    fixture.componentRef.setInput('config', SEA_FARM_CONFIG);
    fixture.detectChanges();
  });

  it('shows the room used and how fast the seafood loses freshness', () => {
    expect(el().querySelector('.rxf--sea-tank-room')?.textContent).toContain('Room 26/40');
    expect(el().querySelector('.rxf--sea-tank-room')?.textContent).toContain('Loses 0.5% freshness a minute');
    expect(el().querySelector('.rxf--sea-tank-fill')?.getAttribute('aria-valuenow')).toBe('26');
  });

  it('lists each lot with its grade, freshness and price', () => {
    const crab = el().querySelector('[data-lot="2"]')!;
    expect(crab.textContent).toContain('6 × Mud crab');
    expect(crab.textContent).toContain('Grade: Full of meat');
    expect(crab.textContent).toContain('52 coins each');
    expect(crab.textContent).toContain('Freshness 58%');
    expect(crab.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('58');
  });

  it('sells one lot or all of them, and upgrades the tank', () => {
    spyOn(dialog.sell, 'emit');
    spyOn(dialog.sellAll, 'emit');
    spyOn(dialog.upgrade, 'emit');
    el().querySelector<HTMLButtonElement>('[data-lot="2"] button')!.click();
    expect(dialog.sell.emit).toHaveBeenCalledWith(2);
    const sellAll = el().querySelector<HTMLButtonElement>('.rxf--sea-tank-sell-all')!;
    expect(sellAll.textContent).toContain('Sell all for 432 coins');
    sellAll.click();
    expect(dialog.sellAll.emit).toHaveBeenCalled();
    const upgrade = el().querySelector<HTMLButtonElement>('.rxf--sea-tank-upgrade')!;
    expect(upgrade.textContent).toContain('Upgrade to 90 (400 coins)');
    upgrade.click();
    expect(dialog.upgrade.emit).toHaveBeenCalled();
  });

  it('says when the tank is empty, and at its largest', () => {
    fixture.componentRef.setInput('tank', { ...TANK, lots: [], used: 0, value: 0, next: null });
    fixture.detectChanges();
    expect(el().textContent).toContain('The tank is empty');
    expect(el().textContent).toContain('Largest tank');
    expect(el().querySelector<HTMLButtonElement>('.rxf--sea-tank-sell-all')!.disabled).toBeTrue();
  });

  it('closes with Escape only while it is open', () => {
    spyOn(dialog.closed, 'emit');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.componentRef.setInput('open', false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(dialog.closed.emit).toHaveBeenCalledTimes(1);
  });
});
