import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeaFarmStore } from '@state/index';
import { MINUTE, richPlayer, seaProviders, stockShrimp, T0, TestClock } from '../testing/sea-bay-test-kit';
import { SeaUnderwaterComponent } from './sea-underwater.component';

describe('SeaUnderwaterComponent', () => {
  let clock: TestClock;
  let fixture: ComponentFixture<SeaUnderwaterComponent>;
  let view: SeaUnderwaterComponent;
  let sea: SeaFarmStore;

  const el = (): HTMLElement => fixture.nativeElement;
  const action = (name: string): HTMLButtonElement | null => el().querySelector(`[data-action="${name}"]`);

  function show(index: number): void {
    fixture = TestBed.createComponent(SeaUnderwaterComponent);
    view = fixture.componentInstance;
    fixture.componentRef.setInput('view', sea.tile(index)!);
    fixture.componentRef.setInput('config', sea.config);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    clock = { now: T0 };
    await TestBed.configureTestingModule({ declarations: [SeaUnderwaterComponent], providers: seaProviders(clock) }).compileComponents();
    sea = TestBed.inject(SeaFarmStore);
    richPlayer();
  });

  afterEach(() => fixture?.destroy());

  it('shows an empty seabed for an empty tile and offers to stock it', () => {
    show(7);
    expect(el().querySelector('h2')?.textContent).toContain('Underwater: empty tile');
    expect(el().textContent).toContain('An empty seabed');
    expect(action('stock')).not.toBeNull();
    expect(action('feed')).toBeNull();
    spyOn(view.stock, 'emit');
    action('stock')!.click();
    expect(view.stock.emit).toHaveBeenCalled();
  });

  it('shows the species, quantity, growth, health, hunger and the water against what it likes', () => {
    const index = stockShrimp(sea, 50);
    clock.now += 3 * MINUTE;
    sea.tick();
    show(index);
    const text = el().textContent!;
    expect(el().querySelector('h2')?.textContent).toContain('Underwater: Whiteleg shrimp');
    expect(el().querySelector('.rxf--underwater-count')?.textContent).toContain('50 of 50');
    const meters = Array.from(el().querySelectorAll('[role="progressbar"]')).map((bar) => bar.getAttribute('aria-label'));
    expect(meters).toEqual(['Growth', 'Health', 'Hunger']);
    expect(text).toMatch(/Salinity [\d.]+‰ \(ideal 15–30\)/);
    expect(text).toMatch(/Temperature [\d.]+ °C \(ideal 26–32\)/);
    expect(text).toContain('Oxygen');
    expect(text).toContain('Cleanliness');
    expect(text).toContain('Molts 0/3');
    expect(text).toMatch(/Size \d+/);
  });

  it('shows the crab meat, missing claws and the soft shell after a molt', () => {
    const index = sea.tiles().find((tile) => tile.status === 'empty')!.index;
    sea.buyJuveniles('mud_crab');
    sea.stock(index, 'mud_crab', 6);
    fixture = TestBed.createComponent(SeaUnderwaterComponent);
    view = fixture.componentInstance;
    const tile = sea.tile(index)!;
    fixture.componentRef.setInput('view', { ...tile, details: { ...tile.details, softShell: true, clawless: 2 } });
    fixture.componentRef.setInput('config', sea.config);
    fixture.detectChanges();
    expect(el().textContent).toContain('Meat 60%');
    expect(el().textContent).toContain('2 missing a claw');
    expect(el().textContent).toContain('Soft shell: vulnerable until it hardens');
  });

  it('allows feeding, care and harvest as the tile allows them', () => {
    const index = stockShrimp(sea, 50);
    show(index);
    expect(action('feed')!.disabled).toBeTrue();
    expect(action('harvest')!.disabled).toBeTrue();
    expect(action('treat')!.disabled).toBeTrue();
    clock.now += 4 * MINUTE;
    sea.tick();
    fixture.componentRef.setInput('view', sea.tile(index)!);
    fixture.detectChanges();
    expect(action('feed')!.disabled).toBeFalse();
    expect(action('feed')!.textContent).toContain('Feed (3 Shrimp pellets)');
    spyOn(view.feed, 'emit');
    action('feed')!.click();
    expect(view.feed.emit).toHaveBeenCalled();
  });

  it('goes back to the Sea Bay with its button and with Escape, focused when it opens', () => {
    show(7);
    const back = el().querySelector<HTMLButtonElement>('.rxf--underwater-back')!;
    expect(document.activeElement).toBe(back);
    expect(back.textContent).toContain('Back to Sea Bay');
    spyOn(view.closed, 'emit');
    back.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(view.closed.emit).toHaveBeenCalledTimes(2);
  });

  it('animates the scene while open and stops it when closed', () => {
    show(stockShrimp(sea));
    const scene = view.scene!;
    expect(scene.critters.length).toBeGreaterThan(0);
    fixture.destroy();
    expect(scene.running).toBeFalse();
  });
});
