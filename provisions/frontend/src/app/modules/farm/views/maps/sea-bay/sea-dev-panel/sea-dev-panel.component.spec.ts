import { ComponentFixture, TestBed } from '@angular/core/testing';
import { juvenileKey } from '@aquaculture/index';
import { PlayerStore, SeaFarmStore, SeaUiStore } from '@state/index';
import { MINUTE, richPlayer, seaProviders, stockShrimp, T0, TestClock } from '../testing/sea-bay-test-kit';
import { SEA_DEV_GIFTS, SeaDevPanelComponent } from './sea-dev-panel.component';

describe('SeaDevPanelComponent', () => {
  let clock: TestClock;
  let fixture: ComponentFixture<SeaDevPanelComponent>;
  let panel: SeaDevPanelComponent;
  let sea: SeaFarmStore;
  let ui: SeaUiStore;
  let player: PlayerStore;
  let notices: string[];

  const el = (): HTMLElement => fixture.nativeElement;
  const button = (id: string): HTMLButtonElement => el().querySelector(`[data-dev="${id}"]`)!;
  const click = (id: string): void => {
    button(id).click();
    fixture.detectChanges();
  };
  const lastNotice = (): string => notices[notices.length - 1] ?? '';

  beforeEach(async () => {
    clock = { now: T0 };
    await TestBed.configureTestingModule({
      declarations: [SeaDevPanelComponent],
      providers: [...seaProviders(clock), SeaUiStore],
    }).compileComponents();
    sea = TestBed.inject(SeaFarmStore);
    ui = TestBed.inject(SeaUiStore);
    player = richPlayer();
    fixture = TestBed.createComponent(SeaDevPanelComponent);
    panel = fixture.componentInstance;
    notices = [];
    panel.notice.subscribe((text) => notices.push(text));
    fixture.detectChanges();
  });

  it('shows the farm clock and the player level, and asks for a tile while none is picked', () => {
    expect(el().textContent).toContain('Farm time:');
    expect(el().textContent).toContain('Level 10, 0/');
    expect(el().textContent).toContain('Pick a tile on the grid.');
    expect(button('batch-ready')).toBeNull();
  });

  it('runs the farm ahead without moving the clock, and saves', () => {
    const tile = stockShrimp(sea);
    const growth = sea.tile(tile)!.growth;
    const revision = sea.revision();
    click(`skip-${10 * MINUTE}`);
    expect(sea.tile(tile)!.growth).toBeGreaterThan(growth + 0.1);
    expect(sea.state().updatedAt).toBe(T0);
    expect(sea.revision()).toBe(revision + 1);
    expect(lastNotice()).toBe('The farm ran +10 min.');
  });

  it('gives coins, a level, the level of every species and packs of every item', () => {
    click('coins');
    expect(player.state().silver).toBe(5000 + SEA_DEV_GIFTS.silver);
    click('level');
    expect(player.progress()).toEqual({ level: 11, xp: 0 });
    expect(lastNotice()).toBe('Now level 11.');

    player.update({ level: 1, xp: 30 });
    fixture.detectChanges();
    expect(button('unlock-all').disabled).toBeFalse();
    click('unlock-all');
    expect(player.progress()).toEqual({ level: panel.allSpeciesLevel, xp: 0 });
    expect(button('unlock-all').disabled).toBeTrue();

    const crab = sea.factory.catalog.get('mud_crab')!;
    const before = sea.state().inventory[juvenileKey('mud_crab')] ?? 0;
    click('items');
    expect(sea.state().inventory[juvenileKey('mud_crab')]).toBe(before + crab.packSize * SEA_DEV_GIFTS.packs);
  });

  it('shows the tile picked and changes its batch: ready, sick, healed, hungry, fed, molt', () => {
    const tile = stockShrimp(sea);
    ui.select(tile);
    fixture.detectChanges();
    expect(el().textContent).toContain('Growing');
    expect(el().textContent).toContain('Growth 0%');

    click('batch-sick');
    expect(sea.tile(tile)!.sick).toBeTrue();
    click('batch-healed');
    expect(sea.tile(tile)!.sick).toBeFalse();
    expect(sea.tile(tile)!.health).toBe(100);
    click('batch-hungry');
    expect(sea.tile(tile)!.hungry).toBeTrue();
    click('batch-fed');
    expect(sea.tile(tile)!.hungry).toBeFalse();
    click('batch-molt');
    expect(lastNotice()).toBe('The batch molts on the next tick it grows.');
    clock.now += 5000;
    sea.tick();
    expect(sea.tile(tile)!.details.molts).toBe(1);
    click('batch-ready');
    expect(sea.tile(tile)!.status).toBe('ready');
    expect(el().textContent).toContain('Ready');
  });

  it('cleans the water of the tile picked and empties it; batch buttons wait on an empty tile', () => {
    const tile = stockShrimp(sea);
    ui.select(tile);
    fixture.detectChanges();
    click('clear');
    expect(sea.tile(tile)!.batch).toBeNull();
    expect(button('batch-ready').disabled).toBeTrue();
    expect(button('clear').disabled).toBeTrue();
    expect(button('clean').disabled).toBeFalse();
    click('clean');
    expect(sea.tile(tile)!.water.cleanliness).toBe(100);
  });

  it('builds, grows up, cleans and empties every tile', () => {
    click('build-all');
    expect(sea.tiles().every((tile) => tile.built)).toBeTrue();
    const tile = stockShrimp(sea);
    click('ready-all');
    expect(sea.tile(tile)!.ready).toBeTrue();
    sea.devApply((state) => ({ ...state, tiles: state.tiles.map((view) => ({ ...view, cleanliness: 40 })) }));
    click('clean-all');
    expect(lastNotice()).toBe('The water of every tile is clean.');
    expect(sea.tiles().every((view) => view.water.cleanliness === 100)).toBeTrue();
    click('clear-all');
    expect(sea.tiles().every((view) => view.batch === null)).toBeTrue();
  });

  it('says when there is nothing to change', () => {
    click('clear-all');
    expect(lastNotice()).toBe('Nothing to change.');
  });

  it('copies the state as JSON, and says when the clipboard cannot be used', async () => {
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    await panel.copyState();
    expect(JSON.parse(write.calls.mostRecent().args[0])).toEqual(JSON.parse(JSON.stringify(sea.toSave())));
    expect(lastNotice()).toBe('The state of the sea farm is in the clipboard.');
    write.and.rejectWith(new Error('denied'));
    await panel.copyState();
    expect(lastNotice()).toBe('The clipboard cannot be used here.');
  });

  it('resets the sea farm and lets go of the tile picked', () => {
    click('build-all');
    ui.select(3);
    click('reset');
    expect(sea.tiles().every((tile) => tile.built)).toBeFalse();
    expect(ui.selected()).toBeNull();
    expect(lastNotice()).toBe('A new sea farm.');
  });

  it('closes from its button', () => {
    const closed = jasmine.createSpy('closed');
    panel.closed.subscribe(closed);
    click('close');
    expect(closed).toHaveBeenCalled();
  });

  it('holds each weather of the bay to test it, and lets the forecast run again', () => {
    expect(el().textContent).toContain('Now Clear, next');
    expect(button('weather-auto').getAttribute('aria-pressed')).toBe('true');
    click('weather-storm');
    expect(sea.weather().now).toBe('storm');
    expect(sea.weather().forced).toBeTrue();
    expect(lastNotice()).toBe('The weather is held at Storm.');
    expect(button('weather-storm').getAttribute('aria-pressed')).toBe('true');
    click('weather-rain');
    expect(sea.weather().now).toBe('rain');
    click('weather-rain');
    expect(lastNotice()).toBe('Nothing to change.');
    click('weather-auto');
    expect(sea.weather().forced).toBeFalse();
    expect(sea.weather().now).toBe('clear');
    expect(lastNotice()).toBe('The weather follows the forecast again.');
  });
});
