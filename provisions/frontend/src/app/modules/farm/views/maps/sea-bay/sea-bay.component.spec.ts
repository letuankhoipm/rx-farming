import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ConfirmModalModule } from '@components/confirm-modal/confirm-modal.module';
import { AQUA_CLOCK, AQUA_SEED, FarmUiStore, GAME_STATE_PROVIDERS, PlayerStore, SeaFarmStore } from '@state/index';
import { provideOpenField } from '@state/testing/game-mode.testing';
import { AquaSharedModule } from '../aqua-shared/aqua-shared.module';
import { SeaBayComponent } from './sea-bay.component';
import { SeaBayPartsModule } from './sea-bay.module';
import { clearHotkeys, MINUTE, T0, TestClock } from './testing/sea-bay-test-kit';

describe('SeaBayComponent', () => {
  let clock: TestClock;
  let fixture: ComponentFixture<SeaBayComponent>;
  let page: SeaBayComponent;
  let sea: SeaFarmStore;
  let player: PlayerStore;

  const el = (): HTMLElement => fixture.nativeElement;
  const tile = (index: number): HTMLButtonElement => el().querySelector(`.rxf--sea-tile[data-tile="${index}"]`)!;
  const tool = (id: string): HTMLButtonElement => el().querySelector(`[data-tool="${id}"]`)!;
  const underwater = (): HTMLElement | null => el().querySelector('.rxf--underwater');
  const notice = (): string => el().querySelector('.rxf--notice')?.textContent ?? '';
  const click = (target: HTMLElement): void => {
    target.click();
    fixture.detectChanges();
  };
  const later = (ms: number): void => {
    clock.now += ms;
    sea.tick();
    fixture.detectChanges();
  };
  const EMPTY = 7;
  const LOCKED = 0;

  function pickStock(speciesId: string, count?: number): void {
    click(el().querySelector<HTMLButtonElement>(`[data-species="${speciesId}"]`)!);
    if (count !== undefined) page.ui.chooseStock(speciesId, count);
    const stock = Array.from(el().querySelectorAll<HTMLButtonElement>('.rxf--sea-stock .modal-footer .btn-primary'))[0];
    click(stock);
  }

  beforeEach(async () => {
    clearHotkeys();
    clock = { now: T0 };
    await TestBed.configureTestingModule({
      declarations: [SeaBayComponent],
      imports: [AquaSharedModule, ConfirmModalModule, SeaBayPartsModule],
      providers: [
        ...GAME_STATE_PROVIDERS,
        provideOpenField(),
        { provide: AQUA_CLOCK, useValue: () => clock.now },
        { provide: AQUA_SEED, useValue: () => 5 },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl']) },
      ],
    }).compileComponents();
    sea = TestBed.inject(SeaFarmStore);
    player = TestBed.inject(PlayerStore);
    player.update({ level: 5, xp: 0, xpToNext: 500, silver: 5000 });
    fixture = TestBed.createComponent(SeaBayComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    clearHotkeys();
  });

  it('shows the sea tiles on the water under the Sea bay title, with the sea toolbar and no catch button', () => {
    expect(el().querySelector('app-aqua-sea-scene app-sea-grid')).not.toBeNull();
    expect(el().querySelectorAll('.rxf--sea-tile').length).toBe(24);
    expect(el().querySelector('.rxf--aqua-title')?.textContent).toContain('Sea bay');
    expect(el().querySelector('.rxf--aqua-header .btn-warning')).toBeNull();
    expect(el().querySelectorAll('app-sea-toolbar .rxf--tool').length).toBe(8);
    expect(el().querySelector('.rxf--sea-hint')?.textContent).toContain('Pick a tile to look underwater.');
  });

  it('opens the Underwater View of a tile picked with no tool in hand, and comes back to the Sea Bay', () => {
    click(tile(EMPTY));
    expect(underwater()?.getAttribute('data-tile')).toBe(String(EMPTY));
    expect(TestBed.inject(FarmUiStore).dialog()).toBe('region');
    click(el().querySelector<HTMLButtonElement>('.rxf--underwater-back')!);
    expect(underwater()).toBeNull();
    expect(TestBed.inject(FarmUiStore).dialog()).toBeNull();
  });

  it('stocks an empty tile from its Underwater View, then shows the juveniles there', () => {
    click(tile(EMPTY));
    click(el().querySelector<HTMLButtonElement>('[data-action="stock"]')!);
    expect(underwater()).toBeNull();
    expect(el().querySelector('.rxf--sea-stock')).not.toBeNull();
    click(el().querySelector<HTMLButtonElement>('[data-species="whiteleg_shrimp"]')!);
    click(Array.from(el().querySelectorAll<HTMLButtonElement>('.rxf--sea-stock .modal-footer .btn-warning'))[0]);
    expect(notice()).toContain('Bought 50 Whiteleg shrimp.');
    click(Array.from(el().querySelectorAll<HTMLButtonElement>('.rxf--sea-stock .modal-footer .btn-primary'))[0]);
    expect(notice()).toContain('Stocked 50 Whiteleg shrimp.');
    expect(underwater()?.getAttribute('data-tile')).toBe(String(EMPTY));
    expect(underwater()?.querySelector('.rxf--underwater-count')?.textContent).toContain('50 of 50');
  });

  it('shows a tile the same on the grid and in the Underwater View', () => {
    sea.buyJuveniles('whiteleg_shrimp');
    sea.stock(EMPTY, 'whiteleg_shrimp', 40);
    later(5 * MINUTE);
    click(tile(EMPTY));
    expect(tile(EMPTY).getAttribute('data-status')).toBe('hungry');
    expect(underwater()?.querySelector('[data-status]')?.getAttribute('data-status')).toBe('hungry');
    expect(tile(EMPTY).nextElementSibling?.querySelector('.rxf--sea-alert-hungry')).not.toBeNull();
    const growth = Math.floor(sea.tile(EMPTY)!.growth * 100);
    expect(tile(EMPTY).nextElementSibling?.querySelector<HTMLElement>('.rxf--sea-tile-fill')?.style.width).toBe(`${growth}%`);
    expect(underwater()?.querySelector('[aria-label="Growth"]')?.getAttribute('aria-valuenow')).toBe(String(growth));
    // Fed from the Underwater View: the grid follows.
    click(underwater()!.querySelector<HTMLButtonElement>('[data-action="feed"]')!);
    expect(notice()).toContain('Fed.');
    expect(tile(EMPTY).getAttribute('data-status')).toBe('growing');
    expect(underwater()?.querySelector('[data-status]')?.getAttribute('data-status')).toBe('growing');
  });

  it('puts the Seed Stock tool in hand after a species is chosen, and stocks each tile picked', () => {
    click(tool('stock'));
    sea.buyJuveniles('mud_crab', 2);
    pickStock('mud_crab', 6);
    expect(page.ui.tool()).toBe('stock');
    expect(tool('stock').classList).toContain('rxf--tool-active');
    expect(el().querySelector('.rxf--sea-hint')?.textContent).toContain('Pick tiles to stock 6 Mud crab in each.');
    click(tile(EMPTY));
    click(tile(EMPTY + 1));
    expect(sea.tile(EMPTY)?.species?.id).toBe('mud_crab');
    expect(sea.tile(EMPTY + 1)?.count).toBe(6);
    click(tile(EMPTY + 2));
    expect(notice()).toContain('Not enough juveniles: 6 more.');
    expect(underwater()).toBeNull();
  });

  it('feeds, harvests and cares for the tiles picked with those tools, and greys out what the tile picked cannot take', () => {
    sea.buyJuveniles('whiteleg_shrimp');
    sea.stock(EMPTY, 'whiteleg_shrimp', 50);
    click(tool('feed'));
    click(tile(EMPTY));
    expect(notice()).toContain('Not hungry yet.');
    expect(tool('feed').disabled).toBeTrue();
    expect(tool('harvest').disabled).toBeTrue();
    later(5 * MINUTE);
    expect(tool('feed').disabled).toBeFalse();
    click(tile(EMPTY));
    expect(page.ui.tool()).toBe('feed');
    expect(notice()).toContain('Fed.');
    sea.buySupply('gear:shelter');
    click(tool('care'));
    click(el().querySelector<HTMLButtonElement>('.rxf--subtool[aria-label="Install shelter pipes"]')!);
    click(tile(EMPTY));
    expect(notice()).toContain('Shelter pipes installed.');
    expect(sea.tile(EMPTY)?.sheltered).toBeTrue();
  });

  it('runs the shrimp from stock to sale through the screen: grow, molt, harvest into the tank, sell', () => {
    sea.buyJuveniles('whiteleg_shrimp');
    sea.stock(EMPTY, 'whiteleg_shrimp', 50);
    for (let minute = 0; minute < 60 && !sea.tile(EMPTY)!.ready; minute++) {
      later(MINUTE);
      const view = sea.tile(EMPTY)!;
      if (view.allows.feed) {
        if (view.feedOwned < view.feedUnits) sea.buySupply('feed:shrimp_pellet', 2);
        sea.feed(EMPTY);
      }
      if (view.allows.treat) {
        sea.buySupply('med:probiotic');
        sea.treat(EMPTY);
      }
      if (view.water.cleanliness < 80) sea.clean(EMPTY);
    }
    fixture.detectChanges();
    expect(sea.tile(EMPTY)!.details.molts).toBe(3);
    expect(tile(EMPTY).getAttribute('data-status')).toBe('ready');
    click(tool('harvest'));
    click(tile(EMPTY));
    expect(notice()).toMatch(/\d+ Whiteleg shrimp went into the holding tank\./);
    expect(tool('tank').querySelector('.rxf--tool-count')).not.toBeNull();
    click(tool('tank'));
    expect(el().querySelector('.rxf--sea-tank [data-lot]')).not.toBeNull();
    const silver = player.state().silver;
    click(el().querySelector<HTMLButtonElement>('.rxf--sea-tank-sell-all')!);
    expect(player.state().silver).toBeGreaterThan(silver);
    expect(notice()).toMatch(/Sold for \d+ coins\./);
  });

  it('asks before building a locked tile, then builds it for its price', () => {
    click(tile(LOCKED));
    expect(el().querySelector('.rxf--confirm')?.textContent).toContain('Build net pens on this tile for 200 coins?');
    click(Array.from(el().querySelectorAll<HTMLButtonElement>('.rxf--confirm button')).find((b) => b.textContent?.trim() === 'Build')!);
    expect(sea.tile(LOCKED)?.built).toBeTrue();
    expect(player.state().silver).toBe(4800);
    expect(notice()).toContain('Tile built.');
    click(tile(1));
    click(Array.from(el().querySelectorAll<HTMLButtonElement>('.rxf--confirm button')).find((b) => b.textContent?.trim() === 'Cancel')!);
    expect(sea.tile(1)?.built).toBeFalse();
  });

  it('opens and closes the inventory and the holding tank from the toolbar, and the cursor puts everything away', () => {
    click(tool('inventory'));
    expect(el().querySelector('.rxf--sea-inventory')).not.toBeNull();
    click(tool('inventory'));
    expect(el().querySelector('.rxf--sea-inventory')).toBeNull();
    click(tool('feed'));
    click(tool('cursor'));
    expect(page.ui.tool()).toBeNull();
    expect(tool('cursor').classList).toContain('rxf--tool-active');
  });

  it('tells the player what happened underwater', () => {
    sea.buyJuveniles('whiteleg_shrimp');
    sea.stock(EMPTY, 'whiteleg_shrimp', 50);
    // Shrimp molt for the first time a quarter of the way through their growth.
    for (let i = 0; i < 12 && !notice().includes('molted'); i++) {
      if (sea.tile(EMPTY)!.allows.feed) sea.feed(EMPTY);
      later(MINUTE);
    }
    expect(notice()).toContain('Whiteleg shrimp molted: their shells are soft.');
  });

  it('opens the Aqua Store on the Sea bay juveniles from the toolbar, and lays the toolbar over it', () => {
    click(tool('store'));
    expect(page.ui.dialog()).toBe('store');
    expect(el().querySelector('.rxf--astore [data-region="sea-bay"]')?.classList).toContain('active');
    expect(el().querySelector('.rxf--astore [data-view="juveniles"]')?.getAttribute('aria-selected')).toBe('true');
    expect(el().querySelector('.rxf--toolbar-over-shop')).not.toBeNull();
    expect(tool('feed').disabled).toBeTrue();
    click(tool('store'));
    expect(page.ui.dialog()).toBeNull();
    expect(el().querySelector('.rxf--astore')?.classList).toContain('rxf--shop-out');
  });

  it('sends the player from the inventory to the Aqua Store tab that sells what they look at', () => {
    click(tool('inventory'));
    click(el().querySelector<HTMLButtonElement>('.rxf--sea-inv-store')!);
    expect(page.ui.dialog()).toBe('store');
    expect(page.storeView()).toBe('juveniles');
    expect(el().querySelector('.rxf--sea-inventory')).toBeNull();
  });

  it('buys juveniles in the Aqua Store and stocks a tile with them', () => {
    click(tool('store'));
    click(el().querySelector<HTMLButtonElement>('[data-good="sea:whiteleg_shrimp"] .rxf--shop-add')!);
    click(el().querySelector<HTMLButtonElement>('.rxf--astore-checkout')!);
    expect(player.state().silver).toBe(5000 - 50);
    expect(sea.stock(EMPTY, 'whiteleg_shrimp', 50).ok).toBeTrue();
  });
});
